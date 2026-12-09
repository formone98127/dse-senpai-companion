import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import MathText from './MathText';
import RemedialModal from './RemedialModal';
import {
  activeSenpais,
  spritePath,
  spriteObjectPosition,
  isCloseupSprite,
  galleryPath,
  getDialogue,
  pack,
  type GalleryUnlock,
} from '../lib/gameData';
import { deterministicShuffle } from '../lib/shuffle';
import type { SenpaiMood, EngineResult, Tier } from '../lib/engine';
import demoJson from '../../data/demo_questions.json';

interface DemoQ {
  id: string;
  stem: string;
  hint: string;
  options: { id: string; text: string; isCorrect: boolean }[];
}
const QUESTIONS = (demoJson as { questions: DemoQ[] }).questions;

const STORE_KEY = 'dse_senpai_demo_v1';
const ANSWER_AFFECTION = 20;
const SPAM_PENALTY = 2;
const SPAM_THRESHOLD_SEC = 2.5;
const UNLOCK_AT = [30, 60]; // 每位學姐兩張生活照嘅好感度門檻（demo 特快）

interface DemoProfile {
  selectedSenpaiId: string;
  affection: Record<string, number>;
  unlocked: Record<string, string[]>;
  starredCheatSheets: string[];
  answered: string[];
  qIdx: number;
  combo: number;
}

function defaultProfile(): DemoProfile {
  return {
    selectedSenpaiId: 'senpai_gentle_yumi',
    affection: {},
    unlocked: {},
    starredCheatSheets: [],
    answered: [],
    qIdx: 0,
    combo: 0,
  };
}

function loadProfile(): DemoProfile {
  if (typeof window === 'undefined') return defaultProfile();
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DemoProfile>;
      return {
        ...defaultProfile(),
        ...parsed,
        starredCheatSheets: Array.isArray(parsed.starredCheatSheets) ? parsed.starredCheatSheets : [],
      };
    }
  } catch { /* ignore */ }
  return defaultProfile();
}

type PendingAction =
  | { type: 'NEXT_QUESTION' }
  | { type: 'SET_TIER'; qId: string; tier: Tier }
  | { type: 'OPEN_REMEDIAL' }
  | { type: 'STAY' };

interface DemoFeedback {
  mood: SenpaiMood;
  line: string;
  isCorrect: boolean;
  selectedId: string;
  isSpam: boolean;
  pending: PendingAction;
}

interface Toast { id: number; text: string }
let toastSeq = 0;

export default function DemoApp() {
  const [profile, setProfile] = useState<DemoProfile>(() => loadProfile());
  const [screen, setScreen] = useState<'study' | 'gallery'>('study');
  const [galleryTab, setGalleryTab] = useState<'photos' | 'notes'>('photos');
  const [starOnly, setStarOnly] = useState(false);
  const [tierByQ, setTierByQ] = useState<Record<string, Tier>>({});
  const [t3WrongStreak, setT3WrongStreak] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<DemoFeedback | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [spamLock, setSpamLock] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [floatText, setFloatText] = useState<{ id: number; delta: number } | null>(null);
  const [reveal, setReveal] = useState<GalleryUnlock | null>(null);
  const [lightbox, setLightbox] = useState<GalleryUnlock | null>(null);
  const [questionOrder] = useState<number[]>(() => {
    // 洗牌但 D01 永遠第一（熱身）
    const rest = [...QUESTIONS.keys()].slice(1);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return [0, ...rest];
  });
  const qStartRef = useRef(performance.now());
  const feedbackTimer = useRef<number | null>(null);
  const floatSeq = useRef(0);

  const senpai = activeSenpais.find(s => s.id === profile.selectedSenpaiId) ?? activeSenpais[0];
  const qIdx = profile.qIdx % QUESTIONS.length;
  const currentQ = QUESTIONS[questionOrder[qIdx]];
  const currentTier: Tier = tierByQ[currentQ.id] ?? 3;
  const affection = profile.affection[senpai.id] ?? 0;
  const unlockedForSenpai = profile.unlocked[senpai.id] ?? [];
  const currentMood: SenpaiMood | 'DEFAULT' = feedback?.mood ?? 'DEFAULT';

  // 持久化進度與考前必睇收藏至 localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(profile));
    } catch { /* ignore */ }
  }, [profile]);

  // 題目或 Tier 切換：重置計時；Tier 1 自動展開提示
  useEffect(() => {
    qStartRef.current = performance.now();
    setShowHint(currentTier === 1);
  }, [currentQ.id, currentTier]);

  // Preload 當前學姐所有表情圖（0 延遲切換）
  useEffect(() => {
    const moods = [
      'DEFAULT',
      'HAPPY_SMILE',
      'AMAZED_COMBO',
      'TEASING_TRAP',
      'WORRIED_BREAK',
      'ANNOYED_SPAM',
      'ENCOURAGING_VID',
      'RELIEVED_SMILE',
    ] as const;
    for (const m of moods) {
      const img = new Image();
      img.src = spritePath(senpai, m);
    }
  }, [senpai]);

  const pushToast = useCallback((text: string) => {
    const id = ++toastSeq;
    setToasts(ts => [...ts, { id, text }]);
    window.setTimeout(() => setToasts(ts => ts.filter(t => t.id !== id)), 4000);
  }, []);

  const checkUnlock = useCallback((senpaiId: string, aff: number, already: string[]): GalleryUnlock | null => {
    const s = activeSenpais.find(x => x.id === senpaiId);
    if (!s?.unlockables) return null;
    for (let i = 0; i < UNLOCK_AT.length; i++) {
      const u = s.unlockables[i];
      if (aff >= UNLOCK_AT[i] && u && !already.includes(u.gallery.id)) {
        return u.gallery;
      }
    }
    return null;
  }, []);

  const applyPendingAction = useCallback((pending: PendingAction) => {
    setFeedback(null);
    qStartRef.current = performance.now();
    if (pending.type === 'NEXT_QUESTION') {
      setProfile(p => ({ ...p, qIdx: (p.qIdx + 1) % QUESTIONS.length }));
    } else if (pending.type === 'SET_TIER') {
      setTierByQ(prev => ({ ...prev, [pending.qId]: pending.tier }));
    } else if (pending.type === 'OPEN_REMEDIAL') {
      setModalOpen(true);
    }
  }, []);

  const onAnswer = useCallback((optionId: string) => {
    if (feedback || spamLock || modalOpen) return;
    const timeSpent = (performance.now() - qStartRef.current) / 1000;
    const opt = currentQ.options.find(o => o.id === optionId);
    if (!opt) return;
    const spam = !opt.isCorrect && timeSpent < SPAM_THRESHOLD_SEC;

    let mood: SenpaiMood;
    let line: string;
    let delta = 0;
    let pending: PendingAction;

    if (opt.isCorrect) {
      setT3WrongStreak(0);
      if (currentTier === 1) {
        mood = 'RELIEVED_SMILE';
        delta = 5;
        line = dialogueFor(senpai.id, mood, 'NEXT_QUESTION');
        pending = { type: 'SET_TIER', qId: currentQ.id, tier: 2 };
      } else if (currentTier === 2) {
        mood = 'HAPPY_SMILE';
        delta = 10;
        line = dialogueFor(senpai.id, mood, 'RETRY_TIER_3');
        pending = { type: 'SET_TIER', qId: currentQ.id, tier: 3 };
      } else {
        mood = timeSpent <= 5 ? 'AMAZED_COMBO' : 'HAPPY_SMILE';
        delta = ANSWER_AFFECTION;
        line = dialogueFor(senpai.id, mood, 'NEXT_QUESTION');
        pending = { type: 'NEXT_QUESTION' };
      }

      const aff = Math.max(0, (profile.affection[senpai.id] ?? 0) + delta);
      const already = profile.unlocked[senpai.id] ?? [];
      const newly = checkUnlock(senpai.id, aff, already);
      const nextUnlocked = newly ? [...already, newly.id] : already;
      const newProfile: DemoProfile = {
        ...profile,
        affection: { ...profile.affection, [senpai.id]: aff },
        unlocked: { ...profile.unlocked, [senpai.id]: nextUnlocked },
        combo: profile.combo + 1,
      };
      if (newly) {
        pushToast(`📸 解鎖「${newly.title}」！`);
        window.setTimeout(() => setReveal(newly), 1200);
      }
      setProfile(newProfile);
    } else {
      if (spam) {
        delta = -SPAM_PENALTY;
        setSpamLock(true);
        window.setTimeout(() => setSpamLock(false), 1500);
      }

      if (currentTier === 3) {
        const nextStreak = t3WrongStreak + 1;
        if (nextStreak >= 2) {
          setT3WrongStreak(0);
          mood = spam ? 'ANNOYED_SPAM' : 'WORRIED_BREAK';
          line = spam
            ? dialogueFor(senpai.id, 'ANNOYED_SPAM')
            : dialogueFor(senpai.id, 'WORRIED_BREAK', 'ENTER_TIER_2_BREAKDOWN');
          pending = { type: 'SET_TIER', qId: currentQ.id, tier: 2 };
        } else {
          setT3WrongStreak(nextStreak);
          mood = spam ? 'ANNOYED_SPAM' : 'TEASING_TRAP';
          line = spam
            ? dialogueFor(senpai.id, 'ANNOYED_SPAM')
            : dialogueFor(senpai.id, 'WORRIED_BREAK');
          pending = { type: 'NEXT_QUESTION' };
        }
      } else if (currentTier === 2) {
        mood = spam ? 'ANNOYED_SPAM' : 'ENCOURAGING_VID';
        line = spam
          ? dialogueFor(senpai.id, 'ANNOYED_SPAM')
          : dialogueFor(senpai.id, 'ENCOURAGING_VID', 'WATCH_REMEDIAL_VIDEO');
        pending = { type: 'OPEN_REMEDIAL' };
      } else {
        mood = spam ? 'ANNOYED_SPAM' : 'WORRIED_BREAK';
        line = spam
          ? dialogueFor(senpai.id, 'ANNOYED_SPAM')
          : dialogueFor(senpai.id, 'WORRIED_BREAK');
        pending = { type: 'STAY' };
      }

      const aff = Math.max(0, (profile.affection[senpai.id] ?? 0) + delta);
      setProfile({ ...profile, affection: { ...profile.affection, [senpai.id]: aff }, combo: 0 });
    }

    if (delta !== 0) {
      const id = ++floatSeq.current;
      setFloatText({ id, delta });
      window.setTimeout(() => setFloatText(f => (f?.id === id ? null : f)), 1500);
    }

    setFeedback({ mood, line, isCorrect: opt.isCorrect, selectedId: optionId, isSpam: spam, pending });
    const delay = spam ? 1800 : 1400;
    feedbackTimer.current = window.setTimeout(() => applyPendingAction(pending), delay);
  }, [feedback, spamLock, modalOpen, currentQ, currentTier, t3WrongStreak, profile, senpai, applyPendingAction, pushToast, checkUnlock]);

  const skipFeedback = useCallback(() => {
    if (!feedback || modalOpen) return;
    if (feedbackTimer.current) {
      window.clearTimeout(feedbackTimer.current);
      feedbackTimer.current = null;
    }
    applyPendingAction(feedback.pending);
  }, [feedback, modalOpen, applyPendingAction]);

  const onSelectSenpai = useCallback((senpaiId: string) => {
    if (feedbackTimer.current) {
      window.clearTimeout(feedbackTimer.current);
      feedbackTimer.current = null;
    }
    setFeedback(null);
    setProfile(p => ({ ...p, selectedSenpaiId: senpaiId }));
  }, []);

  const onToggleStar = useCallback((sheetId: string) => {
    setProfile(p => {
      const exists = p.starredCheatSheets.includes(sheetId);
      const starredCheatSheets = exists
        ? p.starredCheatSheets.filter(id => id !== sheetId)
        : [...p.starredCheatSheets, sheetId];
      return { ...p, starredCheatSheets };
    });
  }, []);

  useEffect(() => () => { if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current); }, []);

  const onReset = () => {
    if (window.confirm('重設 demo 進度？')) {
      localStorage.removeItem(STORE_KEY);
      window.location.reload();
    }
  };

  const affPct = Math.min(100, (affection / UNLOCK_AT[1]) * 100);
  const options = useMemo(
    () => deterministicShuffle(currentQ.options, currentQ.id),
    [currentQ]
  );
  const longOptions = options.some(o => o.text.replace(/\$/g, '').length > 10);
  const nextUnlock = UNLOCK_AT.find(th => affection < th);

  const cardBorderCls =
    currentTier === 2
      ? 'border-2 border-dashed border-emerald-400'
      : currentTier === 1
        ? 'border-2 border-sky-300'
        : 'border border-gray-200';

  const filteredNotes = pack.cheatSheets.filter(n =>
    starOnly ? profile.starredCheatSheets.includes(n.id) : true
  );

  return (
    <div
      className={`relative mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-[#fdf8f3] ${feedback && !modalOpen ? 'cursor-pointer' : ''}`}
      onClick={feedback && !modalOpen ? skipFeedback : undefined}
    >
      {/* Toasts */}
      <div className="pointer-events-none absolute inset-x-0 top-16 z-40 flex flex-col items-center gap-1.5 px-4">
        {toasts.map(t => (
          <div key={t.id} className="toast-enter rounded-full bg-gray-900/85 px-4 py-2 text-center text-xs font-bold text-white shadow-lg">
            {t.text}
          </div>
        ))}
      </div>

      {screen === 'study' ? (
        <>
          {/* 頂部狀態列：學姐切換 chips + 進度 + 好感度 */}
          <header className="flex h-14 shrink-0 items-center gap-1.5 px-2.5">
            <div
              className="flex shrink-0 items-center gap-0.5 rounded-full bg-white p-0.5 shadow-sm"
              onClick={e => e.stopPropagation()}
            >
              {activeSenpais.map(s => {
                const selected = s.id === senpai.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectSenpai(s.id)}
                    aria-pressed={selected}
                    style={selected ? { backgroundColor: s.themeColor ?? '#F59E0B', color: '#ffffff' } : undefined}
                    className={`rounded-full px-2 py-1 text-[11px] font-bold transition ${
                      selected ? 'shadow-xs' : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={e => { e.stopPropagation(); onReset(); }}
              title="重設進度"
              className="shrink-0 rounded-full bg-white px-2 py-1 text-xs font-bold text-gray-500 shadow-sm"
            >
              ↺
            </button>

            <div className="flex min-w-0 flex-1 flex-col items-center leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-gray-700">{qIdx + 1}/{QUESTIONS.length}</span>
                {profile.combo >= 2 && (
                  <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-600">
                    🔥{profile.combo}
                  </span>
                )}
              </div>
              {nextUnlock !== undefined && (
                <span className="max-w-full truncate text-[10px] font-bold text-amber-600">
                  再 {nextUnlock - affection}♥ 解鎖📸
                </span>
              )}
            </div>

            <div className="flex w-16 shrink-0 flex-col items-end leading-tight">
              <span className="text-[10px] font-bold text-rose-500">{affection} ♥</span>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-rose-100">
                <div className="h-full rounded-full bg-rose-400 transition-all" style={{ width: `${affPct}%` }} />
              </div>
            </div>
          </header>

          {/* 主答題區（剩餘 100dvh 空間，絕不超出視口） */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* 學姐舞台（約 44-46% 視口高，成為視覺主角） */}
            <section
              className="relative min-h-0 flex-[2_1_45dvh] max-h-[46dvh] overflow-hidden rounded-t-3xl"
              style={{ background: `linear-gradient(180deg, ${senpai.badgeBg ?? '#FEF3C7'} 0%, #fdf8f3 100%)` }}
            >
              {(() => {
                const src = spritePath(senpai, currentMood);
                const pos = spriteObjectPosition(senpai.id, currentMood);
                const closeup = isCloseupSprite(senpai.id, currentMood);
                return closeup ? (
                  <>
                    <img
                      key={`${senpai.id}-${currentMood}-bg`}
                      src={src}
                      alt=""
                      aria-hidden="true"
                      className="sprite-closeup-bg"
                      style={{ objectPosition: pos }}
                    />
                    <img
                      key={`${senpai.id}-${currentMood}`}
                      src={src}
                      alt={senpai.name}
                      className="sprite-closeup-fg"
                      style={{ objectPosition: pos }}
                    />
                  </>
                ) : (
                  <img
                    key={`${senpai.id}-${currentMood}`}
                    src={src}
                    alt={senpai.name}
                    className="sprite-img absolute inset-0 h-full w-full"
                    style={{ objectPosition: pos }}
                  />
                );
              })()}
              <div className={`absolute inset-x-3 bottom-1.5 z-10 rounded-2xl bg-white/92 px-3 py-1.5 shadow backdrop-blur-xs ${feedback?.isSpam ? 'shake' : ''}`}>
                <p className="text-xs leading-snug text-gray-800">
                  <MathText text={feedback?.line ?? defaultLine(senpai.id)} />
                </p>
              </div>
              {floatText && (
                <span
                  key={floatText.id}
                  className={`affection-float absolute right-5 top-4 text-lg font-black ${floatText.delta > 0 ? 'text-rose-500' : 'text-gray-500'}`}
                >
                  {floatText.delta > 0 ? `+${floatText.delta} ♥` : `${floatText.delta} ♥`}
                </span>
              )}
            </section>

            {/* 題目卡（內容自適應高度：min-h-[96px]、最多 40% 高、內部可滾動） */}
            <section className="flex max-h-[40%] min-h-0 shrink-0 flex-col px-3 py-2">
              <div className={`flex min-h-[96px] max-h-full flex-col overflow-hidden rounded-2xl bg-white p-3 shadow ${cardBorderCls}`}>
                <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {currentTier === 2 ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-600">
                        【起手式拆解】
                      </span>
                    ) : currentTier === 1 ? (
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-600">
                        【概念確認】
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-gray-500">Tier 3 · 標準題</span>
                    )}
                    {currentTier === 3 && t3WrongStreak === 1 && (
                      <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                        再錯 1 次啟動拆解
                      </span>
                    )}
                  </div>
                  {currentTier !== 2 && (
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); setShowHint(v => !v); }}
                      className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-700"
                    >
                      💡 提示
                    </button>
                  )}
                </div>

                <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto text-[15px] leading-relaxed text-gray-900">
                  <MathText text={currentQ.stem} />
                </div>

                {currentTier === 2 && (
                  <div className="mt-1.5 max-h-16 shrink-0 overflow-y-auto rounded-xl border border-dashed border-emerald-300 bg-emerald-50/80 px-2.5 py-1.5 text-xs leading-snug text-emerald-800">
                    🪜 <span className="font-bold">起手提示：</span>
                    <MathText text={currentQ.hint} />
                  </div>
                )}

                {currentTier !== 2 && showHint && (
                  <div className="mt-1.5 max-h-16 shrink-0 overflow-y-auto rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs leading-snug text-amber-800">
                    💡 <MathText text={currentQ.hint} />
                  </div>
                )}
              </div>
            </section>

            {/* 選項區（固定舒適高度 52-72px，下方留白由 flex 吸收） */}
            <section className="flex min-h-0 flex-[1_0_auto] flex-col justify-center px-3 pb-2.5 pt-0.5">
              <div className={`grid ${longOptions ? 'grid-cols-1 gap-2' : 'grid-cols-1 gap-2.5'}`}>
                {options.map(o => {
                  const isSel = feedback?.selectedId === o.id;
                  const revealCorrect = feedback && (o.isCorrect || isSel);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      disabled={!!feedback || spamLock || modalOpen}
                      onClick={e => { e.stopPropagation(); onAnswer(o.id); }}
                      className={`flex min-h-[52px] max-h-[72px] items-center justify-center overflow-auto rounded-xl border-2 px-3 py-3.5 text-center text-base font-bold leading-tight transition active:scale-97 ${
                        revealCorrect
                          ? o.isCorrect
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                            : 'border-rose-400 bg-rose-50 text-rose-600'
                          : 'border-gray-200 bg-white text-gray-800 shadow-xs'
                      } ${spamLock ? 'opacity-50' : ''}`}
                    >
                      <MathText text={o.text} />
                    </button>
                  );
                })}
              </div>
              {spamLock && (
                <p className="mt-1.5 shrink-0 text-center text-[11px] font-bold text-rose-500">
                  ⏳ 亂撳鎖定 1.5 秒…學姐睇緊你
                </p>
              )}
            </section>
          </div>
        </>
      ) : (
        /* 圖鑑頁：生活照 + 手寫秘笈 sub-tabs */
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 items-center gap-2 px-4 pb-2 pt-3">
            <button
              type="button"
              onClick={() => setGalleryTab('photos')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                galleryTab === 'photos' ? 'bg-amber-500 text-white shadow-sm' : 'border border-gray-200 bg-white text-gray-600'
              }`}
            >
              📸 生活照
            </button>
            <button
              type="button"
              onClick={() => setGalleryTab('notes')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                galleryTab === 'notes' ? 'bg-amber-500 text-white shadow-sm' : 'border border-gray-200 bg-white text-gray-600'
              }`}
            >
              📝 手寫秘笈
            </button>
            {galleryTab === 'notes' && (
              <button
                type="button"
                onClick={() => setStarOnly(v => !v)}
                className={`ml-auto rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  starOnly ? 'bg-rose-500 text-white shadow-sm' : 'border border-rose-300 bg-white text-rose-500'
                }`}
              >
                ⭐ 考前必睇 ({profile.starredCheatSheets.length})
              </button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-1">
            {galleryTab === 'photos' ? (
              <>
                {activeSenpais.map(s => {
                  const aff = profile.affection[s.id] ?? 0;
                  const unlocked = profile.unlocked[s.id] ?? [];
                  const items = (s.unlockables ?? []).map(u => u.gallery);
                  return (
                    <div key={s.id} className="mb-4">
                      <h3 className="mb-2 text-sm font-bold text-gray-700">
                        {s.name} <span className="text-xs font-normal text-gray-400">{aff} ♥</span>
                      </h3>
                      <div className="grid grid-cols-2 gap-3">
                        {items.map((g, i) => {
                          const isOpen = unlocked.includes(g.id);
                          return (
                            <button
                              key={g.id}
                              type="button"
                              disabled={!isOpen}
                              onClick={() => setLightbox(g)}
                              className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white"
                              style={{ aspectRatio: '3 / 4' }}
                            >
                              <img
                                src={galleryPath(g.image)}
                                alt={g.title}
                                className={`h-full w-full object-cover ${isOpen ? '' : 'blur-md brightness-50'}`}
                              />
                              <div className="absolute inset-x-0 bottom-0 bg-black/45 px-2 py-1.5 text-left">
                                <p className="truncate text-xs font-bold text-white">{g.title}</p>
                                {!isOpen && <p className="text-[10px] text-amber-300">🔒 {UNLOCK_AT[i]} ♥ 解鎖</p>}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </>
            ) : (
              <div className="space-y-3">
                {filteredNotes.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-amber-300 bg-white/80 p-6 text-center text-xs text-gray-500">
                    仲未標記「⭐ 考前必睇」秘笈，取消篩選並撳卡片右上角收藏啦～
                  </div>
                ) : (
                  filteredNotes.map(sheet => {
                    const starred = profile.starredCheatSheets.includes(sheet.id);
                    return (
                      <article
                        key={sheet.id}
                        className="grid-paper relative rounded-xl border-2 border-amber-300 p-3 shadow"
                      >
                        <div className="mb-2 flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <h3 className="text-sm font-bold text-gray-800">
                              <MathText text={sheet.title} />
                            </h3>
                            <p className="text-[10px] text-gray-500">{sheet.subtitle}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleStar(sheet.id)}
                            aria-pressed={starred}
                            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                              starred
                                ? 'bg-amber-400 text-white shadow-xs'
                                : 'border border-amber-300 bg-white/90 text-amber-700'
                            }`}
                          >
                            {starred ? '⭐ 考前必睇' : '☆ 考前必睇'}
                          </button>
                        </div>

                        <ul className="space-y-1.5">
                          {sheet.formulas.map(f => (
                            <li
                              key={f.label}
                              className="flex items-baseline gap-2 rounded bg-white/70 px-2 py-1"
                            >
                              <span className="w-[46%] shrink-0 text-[11px] leading-tight text-gray-700">
                                <MathText text={f.label} />
                              </span>
                              <span className="overflow-x-auto text-sm">
                                <MathText text={`$${f.latex}$`} className="hl-marker" />
                              </span>
                            </li>
                          ))}
                        </ul>

                        <ul className="mt-2 space-y-1.5">
                          {sheet.trapNotes.map((t, i) => (
                            <li
                              key={i}
                              className="trap-sticky rounded-md px-2 py-1.5 text-[11px] leading-snug text-red-700"
                            >
                              <MathText text={t} />
                            </li>
                          ))}
                        </ul>
                      </article>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 底部導覽 */}
      <nav className="flex h-14 shrink-0 items-stretch border-t border-gray-200 bg-white">
        {([['study', '📖 溫習'], ['gallery', `📸 圖鑑 (${unlockedForSenpai.length}/2)`]] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={e => { e.stopPropagation(); setScreen(key); }}
            className={`flex flex-1 flex-col items-center justify-center text-xs font-bold ${screen === key ? 'text-amber-600' : 'text-gray-400'}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* 急救動畫 Bottom Sheet Modal */}
      {modalOpen && (
        <RemedialModal
          title="急救：拆解呢條伏位"
          onDone={() => {
            setModalOpen(false);
            setSpamLock(false);
            setTierByQ(prev => ({ ...prev, [currentQ.id]: 1 }));
            setShowHint(true);
            qStartRef.current = performance.now();
          }}
        />
      )}

      {/* 解鎖大圖 reveal */}
      {reveal && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-6" onClick={() => setReveal(null)}>
          <p className="mb-3 text-sm font-bold text-amber-300">🎉 解鎖新生活照！</p>
          <img src={galleryPath(reveal.image)} alt={reveal.title} className="max-h-[55%] w-auto rounded-2xl shadow-2xl" />
          <h3 className="mt-4 text-base font-bold text-white">{reveal.title}</h3>
          <p className="mt-2 max-w-xs text-center text-sm leading-relaxed text-amber-100">📖 {reveal.diary}</p>
          <button type="button" className="mt-5 rounded-full bg-white/20 px-6 py-2 text-sm text-white" onClick={() => setReveal(null)}>收埋</button>
        </div>
      )}

      {/* 燈箱 */}
      {lightbox && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-6" onClick={() => setLightbox(null)}>
          <img src={galleryPath(lightbox.image)} alt={lightbox.title} className="max-h-[55%] w-auto rounded-2xl" />
          <h3 className="mt-4 text-base font-bold text-white">{lightbox.title}</h3>
          <p className="mt-2 max-w-xs text-center text-sm leading-relaxed text-amber-100">📖 {lightbox.diary}</p>
          <button type="button" className="mt-5 rounded-full bg-white/20 px-6 py-2 text-sm text-white" onClick={() => setLightbox(null)}>關閉</button>
        </div>
      )}
    </div>
  );
}

/** 取得對應學姐嘅情緒／動作台詞（沿用正式版 dialogue 字典） */
function dialogueFor(
  senpaiId: string,
  mood: SenpaiMood,
  nextAction: EngineResult['nextAction'] = 'NEXT_QUESTION'
): string {
  const fake = {
    senpaiMood: mood,
    triggeredTrapTag: undefined,
    isCorrect: mood === 'HAPPY_SMILE' || mood === 'AMAZED_COMBO' || mood === 'RELIEVED_SMILE',
    nextAction,
  } as unknown as EngineResult;
  return getDialogue(senpaiId, fake);
}

function defaultLine(senpaiId: string): string {
  const fake = {
    senpaiMood: 'DEFAULT',
    triggeredTrapTag: undefined,
    isCorrect: true,
    nextAction: 'NEXT_QUESTION',
  } as unknown as EngineResult;
  return getDialogue(senpaiId, fake);
}
