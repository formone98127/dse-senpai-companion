import { useState, useEffect, useRef, useCallback } from 'react';
import MathText from './MathText';
import { activeSenpais, spritePath, galleryPath, getDialogue, type GalleryUnlock } from '../lib/gameData';
import type { SenpaiMood, EngineResult } from '../lib/engine';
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
  answered: string[];
  qIdx: number;
  combo: number;
}

function defaultProfile(): DemoProfile {
  return { selectedSenpaiId: 'senpai_gentle_yumi', affection: {}, unlocked: {}, answered: [], qIdx: 0, combo: 0 };
}
function loadProfile(): DemoProfile {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as DemoProfile;
  } catch { /* ignore */ }
  return defaultProfile();
}

interface Toast { id: number; text: string }
let toastSeq = 0;

export default function DemoApp() {
  const [profile, setProfile] = useState<DemoProfile>(() => loadProfile());
  const [screen, setScreen] = useState<'study' | 'gallery'>('study');
  const [feedback, setFeedback] = useState<{ mood: SenpaiMood; line: string; isCorrect: boolean; selectedId: string } | null>(null);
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
  const affection = profile.affection[senpai.id] ?? 0;
  const unlockedForSenpai = profile.unlocked[senpai.id] ?? [];
  const currentMood: SenpaiMood | 'DEFAULT' = feedback?.mood ?? 'DEFAULT';

  useEffect(() => { qStartRef.current = performance.now(); setShowHint(false); }, [currentQ.id]);
  useEffect(() => {
    for (const m of ['DEFAULT', 'HAPPY_SMILE', 'AMAZED_COMBO', 'TEASING_TRAP', 'WORRIED_BREAK', 'ANNOYED_SPAM'] as const) {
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
    const idx = UNLOCK_AT.findIndex(th => aff >= th);
    if (idx === -1 || !s?.unlockables?.[idx]) return null;
    const u = s.unlockables[idx];
    return already.includes(u.gallery.id) ? null : u.gallery;
  }, []);

  const advance = useCallback(() => {
    setFeedback(null);
    setProfile(p => ({ ...p, qIdx: (p.qIdx + 1) % QUESTIONS.length }));
  }, []);

  const onAnswer = useCallback((optionId: string) => {
    if (feedback || spamLock) return;
    const timeSpent = (performance.now() - qStartRef.current) / 1000;
    const opt = currentQ.options.find(o => o.id === optionId);
    if (!opt) return;
    const spam = !opt.isCorrect && timeSpent < SPAM_THRESHOLD_SEC;

    let mood: SenpaiMood;
    let line: string;
    let delta = 0;
    let newProfile: DemoProfile = { ...profile };

    if (spam) {
      mood = 'ANNOYED_SPAM';
      delta = -SPAM_PENALTY;
      setSpamLock(true);
      window.setTimeout(() => setSpamLock(false), 1500);
    } else if (opt.isCorrect) {
      mood = 'HAPPY_SMILE';
      delta = ANSWER_AFFECTION;
    } else {
      mood = 'TEASING_TRAP';
    }

    if (opt.isCorrect) {
      mood = timeSpent <= 5 ? 'AMAZED_COMBO' : 'HAPPY_SMILE';
      delta = ANSWER_AFFECTION;
      const senpaiDialogue = dialoguesMood(senpai.id, mood);
      line = senpaiDialogue;
      const aff = Math.max(0, (profile.affection[senpai.id] ?? 0) + delta);
      const already = profile.unlocked[senpai.id] ?? [];
      newProfile = {
        ...profile,
        affection: { ...profile.affection, [senpai.id]: aff },
        unlocked: { ...profile.unlocked, [senpai.id]: already },
        combo: profile.combo + 1,
        qIdx: (profile.qIdx + 1) % QUESTIONS.length,
      };
      const newly = checkUnlock(senpai.id, aff, already);
      if (newly) {
        newProfile.unlocked[senpai.id] = [...already, newly.id];
        pushToast(`📸 解鎖「${newly.title}」！`);
        window.setTimeout(() => setReveal(newly), 1200);
      }
      setProfile(newProfile);
      setFeedback({ mood, line, isCorrect: true, selectedId: optionId });
      feedbackTimer.current = window.setTimeout(advance, 1600);
    } else {
      line = dialoguesMood(senpai.id, mood);
      const aff = Math.max(0, (profile.affection[senpai.id] ?? 0) + delta);
      newProfile = { ...profile, affection: { ...profile.affection, [senpai.id]: aff }, combo: 0 };
      setProfile(newProfile);
      setFeedback({ mood, line, isCorrect: false, selectedId: optionId });
      feedbackTimer.current = window.setTimeout(spam ? advance : advance, spam ? 1800 : 1600);
    }

    if (delta !== 0) {
      const id = ++floatSeq.current;
      setFloatText({ id, delta });
      window.setTimeout(() => setFloatText(f => (f?.id === id ? null : f)), 1500);
    }
  }, [feedback, spamLock, currentQ, profile, senpai, advance, pushToast, checkUnlock]);

  const skipFeedback = useCallback(() => {
    if (!feedback) return;
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    advance();
  }, [feedback, advance]);

  useEffect(() => () => { if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current); }, []);

  const onReset = () => {
    if (window.confirm('重設 demo 進度？')) {
      localStorage.removeItem(STORE_KEY);
      window.location.reload();
    }
  };

  const affPct = Math.min(100, (affection / UNLOCK_AT[1]) * 100);
  const options = currentQ.options;
  const longOptions = options.some(o => o.text.replace(/\$/g, '').length > 10);
  const nextUnlock = UNLOCK_AT.find(th => affection < th);

  return (
    <div className={`relative mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-[#fdf8f3] ${feedback ? 'cursor-pointer' : ''}`}
      onClick={feedback ? skipFeedback : undefined}>
      {/* Toasts */}
      <div className="pointer-events-none absolute inset-x-0 top-16 z-40 flex flex-col items-center gap-1.5 px-4">
        {toasts.map(t => (
          <div key={t.id} className="toast-enter rounded-full bg-gray-900/85 px-4 py-2 text-center text-xs font-bold text-white shadow-lg">{t.text}</div>
        ))}
      </div>

      {screen === 'study' ? (
        <>
          {/* 頂部狀態列 */}
          <header className="flex h-[8%] min-h-14 items-center gap-1 px-3">
            <button type="button" onClick={() => setScreen('gallery')} className="rounded-full bg-white px-2.5 py-1.5 text-xs font-bold text-gray-700 shadow-sm">📸 圖鑑 {unlockedForSenpai.length}/2</button>
            <button type="button" onClick={onReset} className="rounded-full bg-white px-2.5 py-1.5 text-xs font-bold text-gray-500 shadow-sm">↺</button>
            <div className="mx-1 flex min-w-0 flex-1 flex-col items-center leading-tight">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-700">{qIdx + 1} / {QUESTIONS.length}</span>
                {profile.combo >= 2 && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-600">🔥 Combo {profile.combo}</span>}
              </div>
              {nextUnlock && <span className="truncate text-[10px] font-bold text-amber-600">再 {nextUnlock - affection} ♥ 解鎖生活照 📸</span>}
            </div>
            <div className="flex w-24 flex-col items-end leading-tight">
              <span className="text-[10px] font-bold text-rose-500">{affection} ♥</span>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-rose-100">
                <div className="h-full rounded-full bg-rose-400 transition-all" style={{ width: `${affPct}%` }} />
              </div>
            </div>
          </header>

          {/* 學姐舞台 */}
          <section className="relative h-[32%] overflow-hidden rounded-t-3xl" style={{ background: `linear-gradient(180deg, ${senpai.badgeBg ?? '#FEF3C7'} 0%, #fdf8f3 100%)` }}>
            <img key={currentMood} src={spritePath(senpai, currentMood)} alt={senpai.name} className="sprite-img absolute inset-0 mx-auto h-full py-1" />
            <div className={`absolute inset-x-3 bottom-2 rounded-2xl bg-white/92 px-3.5 py-2 shadow ${feedback?.mood === 'ANNOYED_SPAM' ? 'shake' : ''}`}>
              <p className="text-[13px] leading-snug text-gray-800">
                <MathText text={feedback?.line ?? defaultLine(senpai.id)} />
              </p>
            </div>
            {floatText && (
              <span key={floatText.id} className={`affection-float absolute right-5 top-4 text-lg font-black ${floatText.delta > 0 ? 'text-rose-500' : 'text-gray-500'}`}>
                {floatText.delta > 0 ? `+${floatText.delta} ♥` : `${floatText.delta} ♥`}
              </span>
            )}
          </section>

          {/* 題目卡 */}
          <section className="h-[26%] px-3 py-2">
            <div className="flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-3 shadow">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-bold text-gray-400">輕鬆問答</span>
                <button type="button" onClick={e => { e.stopPropagation(); setShowHint(v => !v); }} className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-700">💡 提示</button>
              </div>
              <div className="flex-1 overflow-x-auto text-[15px] leading-snug text-gray-900">
                <MathText text={currentQ.stem} />
              </div>
              {showHint && <div className="mt-1.5 rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">💡 {currentQ.hint}</div>}
            </div>
          </section>

          {/* 選項 */}
          <section className="h-[26%] px-3">
            <div className={`grid h-full gap-2 ${longOptions ? 'grid-cols-1' : 'grid-cols-3'}`}>
              {options.map(o => {
                const isSel = feedback?.selectedId === o.id;
                const revealCorrect = feedback && (o.isCorrect || isSel);
                return (
                  <button key={o.id} type="button" disabled={!!feedback || spamLock}
                    onClick={e => { e.stopPropagation(); onAnswer(o.id); }}
                    className={`flex min-h-[52px] items-center justify-center overflow-x-auto rounded-xl border-2 px-2 text-center text-[15px] font-bold transition active:scale-97 ${
                      revealCorrect
                        ? o.isCorrect ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-rose-400 bg-rose-50 text-rose-600'
                        : 'border-gray-200 bg-white text-gray-700'
                    } ${spamLock ? 'opacity-50' : ''}`}>
                    <MathText text={o.text} />
                  </button>
                );
              })}
            </div>
            {spamLock && <p className="mt-1 text-center text-[11px] font-bold text-rose-500">⏳ 亂撳鎖定 1.5 秒…學姐睇緊你</p>}
          </section>
        </>
      ) : (
        /* 圖鑑頁 */
        <section className="h-[92%] overflow-y-auto px-4 pb-6 pt-2">
          <h2 className="mb-3 text-lg font-bold text-gray-800">📸 學姐生活照圖鑑</h2>
          {activeSenpais.map(s => {
            const aff = profile.affection[s.id] ?? 0;
            const unlocked = profile.unlocked[s.id] ?? [];
            const items = (s.unlockables ?? []).map(u => u.gallery);
            return (
              <div key={s.id} className="mb-4">
                <h3 className="mb-2 text-sm font-bold text-gray-700">{s.name} <span className="text-xs font-normal text-gray-400">{aff} ♥</span></h3>
                <div className="grid grid-cols-2 gap-3">
                  {items.map((g, i) => {
                    const isOpen = unlocked.includes(g.id);
                    return (
                      <button key={g.id} type="button" disabled={!isOpen} onClick={() => setLightbox(g)}
                        className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white" style={{ aspectRatio: '3 / 4' }}>
                        <img src={galleryPath(g.image)} alt={g.title} className={`h-full w-full object-cover ${isOpen ? '' : 'blur-md brightness-50'}`} />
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
        </section>
      )}

      {/* 底部導覽 */}
      <nav className="flex h-[8%] min-h-14 items-stretch border-t border-gray-200 bg-white">
        {([['study', '📖 溫習'], ['gallery', '📸 圖鑑']] as const).map(([key, label]) => (
          <button key={key} type="button" onClick={() => setScreen(key)}
            className={`flex flex-1 flex-col items-center justify-center text-xs font-bold ${screen === key ? 'text-amber-600' : 'text-gray-400'}`}>
            {label}
          </button>
        ))}
      </nav>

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

/** mood 台詞（demo 用返正式版 dialogue 字典） */
function dialoguesMood(senpaiId: string, mood: SenpaiMood): string {
  const fake = { senpaiMood: mood, triggeredTrapTag: undefined, isCorrect: true, nextAction: 'NEXT_QUESTION' } as unknown as EngineResult;
  const set = getDialogue(senpaiId, fake);
  return set;
}
function defaultLine(senpaiId: string): string {
  const fake = { senpaiMood: 'DEFAULT', triggeredTrapTag: undefined, isCorrect: true, nextAction: 'NEXT_QUESTION' } as unknown as EngineResult;
  return getDialogue(senpaiId, fake);
}
