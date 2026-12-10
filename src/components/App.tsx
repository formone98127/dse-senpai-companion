import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MathText from './MathText';
import RemedialModal from './RemedialModal';
import SenpaisTab from './SenpaisTab';
import CollectionTab from './CollectionTab';
import {
  processAnswer,
  loadUserProfile,
  saveUserProfile,
  createDefaultProfile,
  calculateSenpaiLevel,
  LEVEL_THRESHOLDS,
  type Question,
  type UserProfile,
  type EngineResult,
  type SenpaiMood,
} from '../lib/engine';
import {
  activeSenpais,
  getDialogue,
  isCloseupSprite,
  pack,
  questionsByNode,
  spriteObjectPosition,
  spritePath,
} from '../lib/gameData';
import { deterministicShuffle } from '../lib/shuffle';

type Screen = 'study' | 'senpais' | 'collection';
type Mode = 'T3' | 'T2_S1' | 'T2_S2' | 'T1';
type Reason = 'SRS_DUE' | 'WEAK_DRILL' | 'CONFIDENCE_BOOST';

const NODE_ID = 'MATH_QUAD_03';
const SESSION_SIZE = 10;
const T3_QS = questionsByNode.filter(q => q.tier === 3);
const T1_Q = questionsByNode.find(q => q.tier === 1) as Question;
const T2_QS = questionsByNode.filter(q => q.tier === 2);
// 6 : 3 : 1 黃金組卷
const SLOT_REASONS: Reason[] = [
  'SRS_DUE', 'SRS_DUE', 'SRS_DUE', 'SRS_DUE', 'SRS_DUE', 'SRS_DUE',
  'WEAK_DRILL', 'WEAK_DRILL', 'WEAK_DRILL',
  'CONFIDENCE_BOOST',
];
const REASON_LABEL: Record<Reason, string> = {
  SRS_DUE: 'SRS 突擊檢查',
  WEAK_DRILL: '弱點攻堅',
  CONFIDENCE_BOOST: '送分連擊',
};

interface Feedback {
  mood: SenpaiMood;
  line: string;
  isCorrect: boolean;
  result: EngineResult;
  selectedId: string;
}

interface Toast { id: number; text: string }

let toastSeq = 0;

export default function App() {
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile([NODE_ID]));
  const [screen, setScreen] = useState<Screen>('study');
  const [slotIdx, setSlotIdx] = useState(0);
  const [t3Idx, setT3Idx] = useState(0);
  const [mode, setMode] = useState<Mode>('T3');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [usedHint, setUsedHint] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [floatText, setFloatText] = useState<{ id: number; delta: number } | null>(null);
  const [spamLock, setSpamLock] = useState(false);
  const qStartRef = useRef<number>(performance.now());
  const feedbackTimer = useRef<number | null>(null);
  const floatSeq = useRef(0);

  const senpai = activeSenpais.find(s => s.id === profile.selectedSenpaiId) ?? activeSenpais[0];
  const nodeState = profile.knowledgeStates[NODE_ID];
  const progress = profile.senpaiProgress[senpai.id] ?? { affection: 0, level: 1, unlockedGalleryIds: [], unlockedCheatSheetIds: [] };
  const level = calculateSenpaiLevel(progress.affection);
  const nextTh = LEVEL_THRESHOLDS.find(t => t.minAffection > progress.affection);
  const currentMood: SenpaiMood | 'DEFAULT' = feedback?.mood ?? 'DEFAULT';

  // 當前題目（由 UI 模式決定，引擎狀態同步 mode）
  const currentQ: Question | null =
    mode === 'T3' ? T3_QS[t3Idx % T3_QS.length]
    : mode === 'T2_S1' ? (T2_QS[0] ?? null)
    : mode === 'T2_S2' ? (T2_QS[1] ?? null)
    : T1_Q;

  // 題目切換：重置計時與提示
  useEffect(() => {
    qStartRef.current = performance.now();
    setShowHint(false);
    setUsedHint(false);
  }, [currentQ?.qId]);

  // Preload 所有表情圖（0 延遲切換）
  useEffect(() => {
    const moods: (SenpaiMood | 'DEFAULT')[] = ['DEFAULT', 'HAPPY_SMILE', 'AMAZED_COMBO', 'TEASING_TRAP', 'WORRIED_BREAK'];
    for (const m of moods) {
      const img = new Image();
      img.src = spritePath(senpai, m);
    }
  }, [senpai]);

  const pushToast = useCallback((text: string) => {
    const id = ++toastSeq;
    setToasts(ts => [...ts, { id, text }]);
    window.setTimeout(() => setToasts(ts => ts.filter(t => t.id !== id)), 4200);
  }, []);

  const commitProfile = useCallback((p: UserProfile) => {
    setProfile(p);
    saveUserProfile(p);
  }, []);

  /** 好感度結算 + 解鎖判定 */
  const applyAffection = useCallback(
    (base: UserProfile, senpaiId: string, delta: number): UserProfile => {
      const p = base.senpaiProgress[senpaiId];
      if (!p || delta === 0) return base;
      const affection = Math.max(0, p.affection + delta);
      const newLevel = calculateSenpaiLevel(affection);
      const s = activeSenpais.find(x => x.id === senpaiId);
      const unlockedGalleryIds = [...p.unlockedGalleryIds];
      const unlockedCheatSheetIds = [...p.unlockedCheatSheetIds];
      if (s) {
        const newlyUnlocked: { title: string; hasNote: boolean }[] = [];
        for (const u of s.unlockables ?? []) {
          if (affection >= u.requiredAffection && !unlockedGalleryIds.includes(u.gallery.id)) {
            unlockedGalleryIds.push(u.gallery.id);
            const hasNote = Boolean(u.cheatSheetId);
            if (u.cheatSheetId && !unlockedCheatSheetIds.includes(u.cheatSheetId)) {
              unlockedCheatSheetIds.push(u.cheatSheetId);
            }
            newlyUnlocked.push({ title: u.gallery.title, hasNote });
          }
        }
        if (newlyUnlocked.length > 0) {
          const first = newlyUnlocked[0];
          const extra = newlyUnlocked.length > 1 ? ` 等 ${newlyUnlocked.length} 張` : '';
          const noteSuffix = newlyUnlocked.some(x => x.hasNote) ? ' + 📝 手寫秘笈' : '';
          pushToast(
            newLevel > p.level
              ? `🎉 ${s.name} 升 Lv.${newLevel}！解鎖 📸「${first.title}」${extra}${noteSuffix}`
              : `📸 解鎖 ${s.name}「${first.title}」${extra}${noteSuffix}`
          );
        }
      }
      return {
        ...base,
        senpaiProgress: {
          ...base.senpaiProgress,
          [senpaiId]: { affection, level: newLevel, unlockedGalleryIds, unlockedCheatSheetIds },
        },
      };
    },
    [pushToast]
  );

  const advanceAfterFeedback = useCallback(
    (result: EngineResult, answeredQ: Question, baseProfile: UserProfile) => {
      setFeedback(null);
      const spam = result.grade === 'SPAM';

      // 起手式 1/2 過關 → 進入 2/2（引擎已升 tier 3，手動同步返 tier 2 保持拆解語義）
      if (result.isCorrect && answeredQ.qId === T2_QS[0]?.qId) {
        const ks = { ...baseProfile.knowledgeStates };
        ks[NODE_ID] = { ...ks[NODE_ID], currentTier: 2 };
        commitProfile({ ...baseProfile, knowledgeStates: ks });
        setMode('T2_S2');
        return;
      }

      if (result.nextAction === 'ENTER_TIER_2_BREAKDOWN') {
        // Tier3 連錯 2 次降維 / Tier1 答啱回升：進入起手式拆解
        setMode('T2_S1');
        return;
      }
      if (result.nextAction === 'WATCH_REMEDIAL_VIDEO') {
        setModalOpen(true);
        return;
      }
      if (result.nextAction === 'RETRY_TIER_3') {
        setMode('T3'); // 返去挑戰返啱啱嗰條完整題（同一 t3Idx、同一 slot）
        return;
      }

      // NEXT_QUESTION
      if (spam) {
        // 亂撳：鎖 1.5 秒後照常去下一題（不破壞 SM-2 —— 引擎未改動 srs）
        setSpamLock(true);
        window.setTimeout(() => setSpamLock(false), 1500);
      }
      const nextSlot = (slotIdx + 1) % SESSION_SIZE;
      setSlotIdx(nextSlot);
      if (nextSlot === 0) pushToast('🎊 本局 10 題完成！學姐幫你排好新一輪 6:3:1 卷');
      else setT3Idx(i => i + 1);
      setMode('T3');
    },
    [slotIdx, commitProfile, pushToast]
  );

  const onAnswer = useCallback(
    (optionId: string) => {
      if (!currentQ || feedback || modalOpen) return;
      const timeSpentSec = (performance.now() - qStartRef.current) / 1000;
      const isSrsSurprise = SLOT_REASONS[slotIdx] === 'SRS_DUE' && profile.totalAnswered > 0;

      const result = processAnswer(nodeState, {
        question: currentQ,
        selectedOptionId: optionId,
        timeSpentSec,
        usedHint,
        isSrsSurpriseCheck: isSrsSurprise,
      });

      // 結算好感度 / 進度
      let next: UserProfile = {
        ...profile,
        comboCount: result.isCorrect && result.grade === 5 ? profile.comboCount + 1 : result.isCorrect ? profile.comboCount + 1 : 0,
        totalAnswered: profile.totalAnswered + 1,
        knowledgeStates: { ...profile.knowledgeStates, [NODE_ID]: result.updatedState },
      };
      next = applyAffection(next, senpai.id, result.affectionDelta);
      commitProfile(next);

      if (result.affectionDelta !== 0) {
        const id = ++floatSeq.current;
        setFloatText({ id, delta: result.affectionDelta });
        window.setTimeout(() => setFloatText(f => (f?.id === id ? null : f)), 1500);
      }

      const line = getDialogue(senpai.id, result);
      setFeedback({ mood: result.senpaiMood, line, isCorrect: result.isCorrect, result, selectedId: optionId });

      // 1.4 秒回饋停留（可點擊任意處加速跳過）
      feedbackTimer.current = window.setTimeout(() => {
        advanceAfterFeedback(result, currentQ, next);
      }, 1400);
    },
    [currentQ, feedback, modalOpen, slotIdx, profile, nodeState, usedHint, senpai, applyAffection, commitProfile, advanceAfterFeedback]
  );

  const skipFeedback = useCallback(() => {
    if (!feedback) return;
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    const base = profile; // 已於 onAnswer commit
    advanceAfterFeedback(feedback.result, currentQ as Question, base);
  }, [feedback, profile, currentQ, advanceAfterFeedback]);

  useEffect(() => () => { if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current); }, []);

  const onReset = () => {
    if (window.confirm('確定重設所有測試進度？')) {
      saveUserProfile(createDefaultProfile([NODE_ID]));
      window.location.reload();
    }
  };

  const onSelectSenpai = (id: string) => {
    commitProfile({ ...profile, selectedSenpaiId: id });
    setScreen('study');
  };
  const onVote = (id: string) => {
    const voted = profile.votedUpcomingSenpais.includes(id)
      ? profile.votedUpcomingSenpais.filter(v => v !== id)
      : [...profile.votedUpcomingSenpais, id];
    commitProfile({ ...profile, votedUpcomingSenpais: voted });
  };
  const onToggleStar = (id: string) => {
    const starred = profile.starredCheatSheets.includes(id)
      ? profile.starredCheatSheets.filter(s => s !== id)
      : [...profile.starredCheatSheets, id];
    commitProfile({ ...profile, starredCheatSheets: starred });
  };

  const tierTag = mode === 'T2_S1' || mode === 'T2_S2'
    ? { text: '【起手式拆解】', cls: 'text-emerald-600' }
    : mode === 'T1'
      ? { text: '【概念確認】', cls: 'text-sky-600' }
      : { text: 'DSE 標準題', cls: 'text-gray-500' };
  const options = useMemo(
    () => (currentQ ? deterministicShuffle(currentQ.options, currentQ.qId) : []),
    [currentQ]
  );
  const longOptions = options.some(o => o.text.replace(/\$/g, '').length > 14);
  const affectionPct = nextTh ? Math.min(100, (progress.affection / nextTh.minAffection) * 100) : 100;

  return (
    <div
      className={`relative mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden ${feedback && !modalOpen ? 'cursor-pointer' : ''}`}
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

      {screen === 'study' && (
        <>
          {/* ============ 頂部狀態列 ============ */}
          <header className="flex h-14 shrink-0 items-center gap-1 px-3">
            <button type="button" onClick={() => setScreen('senpais')} className="rounded-full bg-white px-2.5 py-1.5 text-xs font-bold text-gray-700 shadow-sm">
              👩‍🏫 學姐
            </button>
            <button type="button" onClick={onReset} className="rounded-full bg-white px-2.5 py-1.5 text-xs font-bold text-gray-500 shadow-sm">
              ↺ 重設
            </button>
            <div className="mx-1 flex min-w-0 flex-1 flex-col items-center leading-tight">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-700">{slotIdx + 1} / {SESSION_SIZE}</span>
                {profile.comboCount >= 2 && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-600">🔥 Combo {profile.comboCount}</span>}
              </div>
              <span className="truncate rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-600">
                {REASON_LABEL[SLOT_REASONS[slotIdx]]}
              </span>
            </div>
            <div className="flex w-24 flex-col items-end leading-tight">
              <span className="text-[10px] font-bold text-rose-500">Lv.{level} ({progress.affection}/{nextTh?.minAffection ?? 'MAX'} ♥)</span>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-rose-100">
                <div className="h-full rounded-full bg-rose-400 transition-all" style={{ width: `${affectionPct}%` }} />
              </div>
            </div>
          </header>

          {/* 主答題區（剩餘 100dvh 空間，絕不超出視口） */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* ============ 學姐舞台與回饋區（約 44-46% 視口高） ============ */}
            <section className="relative min-h-0 flex-[2_1_45dvh] max-h-[46dvh] overflow-hidden rounded-t-3xl" style={{ background: `linear-gradient(180deg, ${senpai.badgeBg ?? '#FEF3C7'} 0%, #fdf8f3 100%)` }}>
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
              {/* 對話氣泡（不遮擋臉部：置底） */}
              <div className={`absolute inset-x-3 bottom-1.5 z-10 rounded-2xl bg-white/92 px-3 py-1.5 shadow backdrop-blur-xs ${feedback?.result.grade === 'SPAM' ? 'shake' : ''}`}>
                <p className="text-xs leading-snug text-gray-800">
                  <MathText text={feedback?.line ?? getDialogue(senpai.id, { senpaiMood: 'DEFAULT' } as EngineResult)} />
                </p>
              </div>
              {/* 好感度飄字 */}
              {floatText && (
                <span key={floatText.id} className={`affection-float absolute right-5 top-4 text-lg font-black ${floatText.delta > 0 ? 'text-rose-500' : 'text-gray-500'}`}>
                  {floatText.delta > 0 ? `+${floatText.delta} ♥` : `${floatText.delta} ♥`}
                </span>
              )}
            </section>

            {/* ============ 題目卡片區（內容自適應高度：min-h-[96px]、最多 40% 高） ============ */}
            <section className="flex max-h-[40%] min-h-0 shrink-0 flex-col px-3 py-2">
              <div className={`flex min-h-[96px] max-h-full flex-col overflow-hidden rounded-2xl bg-white p-3 shadow ${mode === 'T2_S1' || mode === 'T2_S2' ? 'border-2 border-dashed border-emerald-400' : mode === 'T1' ? 'border-2 border-sky-300' : 'border border-gray-200'}`}>
                <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2">
                  <span className={`text-[11px] font-bold ${tierTag.cls}`}>{tierTag.text}</span>
                  <div className="flex items-center gap-1.5">
                    {currentQ?.funny && (
                      <span className="rounded-full bg-pink-100 px-2 py-0.5 text-[10px] font-bold text-pink-600">
                        😆 搞笑題
                      </span>
                    )}
                    {currentQ?.hint && (
                      <button
                        type="button"
                        onClick={e => { e.stopPropagation(); if (!showHint) setUsedHint(true); setShowHint(v => !v); }}
                        className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-700"
                      >
                        💡 提示
                      </button>
                    )}
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto text-[15px] leading-relaxed text-gray-900">
                  <MathText text={currentQ?.stem ?? ''} />
                </div>
                {showHint && currentQ?.hint && (
                  <div className="mt-1.5 max-h-16 shrink-0 overflow-y-auto rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs leading-snug text-amber-800">
                    💡 <MathText text={currentQ.hint} />
                  </div>
                )}
              </div>
            </section>

            {/* ============ 拇指答題區（固定舒適高度 52-72px，下方留白由 flex 吸收） ============ */}
            <section className="flex min-h-0 flex-[1_0_auto] flex-col justify-center px-3 pb-2.5 pt-0.5">
              <div className={`grid ${longOptions ? 'grid-cols-1 gap-2' : 'grid-cols-2 gap-3'}`}>
                {options.map(o => {
                  const isSel = feedback?.selectedId === o.id;
                  const revealCorrect = feedback && (o.isCorrect || isSel);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      disabled={!!feedback || spamLock}
                      onClick={e => { e.stopPropagation(); onAnswer(o.id); }}
                      className={`flex min-h-[52px] max-h-[72px] items-center justify-center overflow-auto rounded-xl border-2 px-3 py-4 text-center text-base font-bold leading-tight transition active:scale-97 ${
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
                <p className="mt-1.5 shrink-0 text-center text-[11px] font-bold text-rose-500">⏳ 亂撳鎖定中…學姐監場 1.5 秒</p>
              )}
            </section>
          </div>
        </>
      )}

      {screen === 'senpais' && (
        <section className="min-h-0 flex-1 overflow-hidden">
          <SenpaisTab profile={profile} onSelect={onSelectSenpai} onVote={onVote} />
        </section>
      )}
      {screen === 'collection' && (
        <section className="min-h-0 flex-1 overflow-hidden">
          <CollectionTab profile={profile} onToggleStar={onToggleStar} />
        </section>
      )}

      {/* ============ 底部導覽列 ============ */}
      <nav className="flex h-14 shrink-0 items-stretch border-t border-gray-200 bg-white">
        {([['study', '📖 溫習'], ['senpais', '👩‍🏫 學姐'], ['collection', '🎁 圖鑑']] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setScreen(key)}
            className={`flex flex-1 flex-col items-center justify-center text-xs font-bold ${screen === key ? 'text-amber-600' : 'text-gray-400'}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* 急救動畫 Bottom Sheet Modal */}
      {modalOpen && (
        <RemedialModal
          title={pack.knowledgeNode.remedialMedia.videoTitle}
          onDone={() => {
            setModalOpen(false);
            setMode('T1'); // 進入 Tier 1 確認題
          }}
        />
      )}
    </div>
  );
}
