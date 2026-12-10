import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MathText from './MathText';
import RemedialModal from './RemedialModal';
import SenpaisTab from './SenpaisTab';
import CollectionTab from './CollectionTab';
import KnowledgeMapTab from './KnowledgeMapTab';
import {
  processAnswer,
  loadUserProfile,
  saveUserProfile,
  createDefaultProfile,
  createInitialKnowledgeState,
  calculateSenpaiLevel,
  LEVEL_THRESHOLDS,
  type Question,
  type UserProfile,
  type EngineResult,
  type SenpaiMood,
} from '../lib/engine';
import {
  activeSenpais,
  isCloseupSprite,
  spriteObjectPosition,
  spritePath,
} from '../lib/gameData';
import {
  DEFAULT_POINT_ID,
  findSenpaiById,
  getAnySenpaiDialogue,
  getFallbackTierQuestion,
  getQuestionsForPoint,
  loadCompletedPoints,
  playablePoints,
  pointById,
  saveCompletedPoints,
  type KnowledgePoint,
  type PointQuestion,
} from '../lib/packsData';

type Screen = 'map' | 'study' | 'senpais' | 'collection';
type Mode = 'NORMAL' | 'T2_REMEDIAL' | 'T1_REMEDIAL';

interface Feedback {
  mood: SenpaiMood;
  line: string;
  isCorrect: boolean;
  result: EngineResult;
  selectedId: string;
}

interface Toast { id: number; text: string }

interface PointSummary {
  correctCount: number;
  totalCount: number;
  passed: boolean;
}

let toastSeq = 0;

export default function App() {
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile([DEFAULT_POINT_ID]));
  const [completedPoints, setCompletedPoints] = useState<string[]>(() => loadCompletedPoints());
  const [screen, setScreen] = useState<Screen>('map');
  const [activePointId, setActivePointId] = useState<string>(DEFAULT_POINT_ID);
  const [qIdx, setQIdx] = useState(0);
  const [mode, setMode] = useState<Mode>('NORMAL');
  const [correctQIds, setCorrectQIds] = useState<string[]>([]);
  const [pointSummary, setPointSummary] = useState<PointSummary | null>(null);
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

  const activePoint: KnowledgePoint | undefined = pointById[activePointId];
  const pointQuestions: PointQuestion[] = useMemo(
    () => getQuestionsForPoint(activePointId),
    [activePointId]
  );

  // 當前題目：正常依序操完該點全部題目；若 engine 降維則切去該點/同單位 Tier 2 或 Tier 1 補底題
  const currentQ: PointQuestion | null = useMemo(() => {
    if (pointQuestions.length === 0) return null;
    if (mode === 'T2_REMEDIAL') return getFallbackTierQuestion(activePointId, 2) ?? pointQuestions[0];
    if (mode === 'T1_REMEDIAL') return getFallbackTierQuestion(activePointId, 1) ?? pointQuestions[0];
    return pointQuestions[qIdx % pointQuestions.length] ?? null;
  }, [pointQuestions, mode, activePointId, qIdx]);

  const companionSenpai = activeSenpais.find(s => s.id === profile.selectedSenpaiId) ?? activeSenpais[0];
  // 學姐題自動切換舞台為出題學姐（支援全部 8 位學姐真圖與口吻），一般題顯示伴讀學姐
  const featuredSenpai = findSenpaiById(currentQ?.senpaiId);
  const stageSenpai = featuredSenpai ?? companionSenpai;

  const nodeState = profile.knowledgeStates[activePointId] ?? createInitialKnowledgeState(activePointId);
  const progress = profile.senpaiProgress[companionSenpai.id] ?? {
    affection: 0,
    level: 1,
    unlockedGalleryIds: [],
    unlockedCheatSheetIds: [],
  };
  const level = calculateSenpaiLevel(progress.affection);
  const nextTh = LEVEL_THRESHOLDS.find(t => t.minAffection > progress.affection);
  const currentMood: SenpaiMood | 'DEFAULT' = feedback?.mood ?? 'DEFAULT';
  const isPointDone = completedPoints.includes(activePointId);

  // 題目切換：重置計時與提示
  useEffect(() => {
    qStartRef.current = performance.now();
    setShowHint(false);
    setUsedHint(false);
  }, [currentQ?.qId, mode, qIdx]);

  // Preload 當前舞台學姐所有表情圖（0 延遲切換）
  useEffect(() => {
    const moods: (SenpaiMood | 'DEFAULT')[] = ['DEFAULT', 'HAPPY_SMILE', 'AMAZED_COMBO', 'TEASING_TRAP', 'WORRIED_BREAK'];
    for (const m of moods) {
      const img = new Image();
      img.src = spritePath(stageSenpai, m);
    }
  }, [stageSenpai]);

  const pushToast = useCallback((text: string) => {
    const id = ++toastSeq;
    setToasts(ts => [...ts, { id, text }]);
    window.setTimeout(() => setToasts(ts => ts.filter(t => t.id !== id)), 4200);
  }, []);

  const commitProfile = useCallback((p: UserProfile) => {
    setProfile(p);
    saveUserProfile(p);
  }, []);

  const markPointCompleted = useCallback(
    (pointId: string) => {
      setCompletedPoints(prev => {
        if (prev.includes(pointId)) return prev;
        const next = [...prev, pointId];
        saveCompletedPoints(next);
        return next;
      });
    },
    []
  );

  const startPointPractice = useCallback(
    (point: KnowledgePoint) => {
      const qs = getQuestionsForPoint(point.id);
      if (qs.length === 0) {
        pushToast(`🔒「${point.name}」屬非基礎（NF）題目，Phase 2 製作中，先試住 70 個基礎點啦！`);
        return;
      }
      if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
      setActivePointId(point.id);
      setQIdx(0);
      setMode('NORMAL');
      setCorrectQIds([]);
      setPointSummary(null);
      setFeedback(null);
      setModalOpen(false);
      setSpamLock(false);
      setScreen('study');
    },
    [pushToast]
  );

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
    (result: EngineResult, answeredQ: Question, nextCorrectList: string[]) => {
      setFeedback(null);
      const spam = result.grade === 'SPAM';

      if (result.nextAction === 'ENTER_TIER_2_BREAKDOWN') {
        setMode('T2_REMEDIAL');
        return;
      }
      if (result.nextAction === 'WATCH_REMEDIAL_VIDEO') {
        setModalOpen(true);
        return;
      }
      if (result.nextAction === 'RETRY_TIER_3') {
        setMode('NORMAL');
        return;
      }

      if (spam) {
        setSpamLock(true);
        window.setTimeout(() => setSpamLock(false), 1500);
        return;
      }

      // 正常模式：推進該知識點的題目進度
      if (mode === 'NORMAL') {
        const nextIdx = qIdx + 1;
        if (nextIdx >= pointQuestions.length) {
          const totalCount = pointQuestions.length;
          const correctCount = nextCorrectList.length;
          const passed = correctCount >= Math.max(1, totalCount - 1);
          setPointSummary({ correctCount, totalCount, passed });
          if (passed) {
            markPointCompleted(activePointId);
            pushToast(`✅ 完成知識點「${activePoint?.name ?? activePointId}」！已打勾記錄`);
          }
        } else {
          setQIdx(nextIdx);
        }
      } else {
        setMode('NORMAL');
      }
      void answeredQ;
    },
    [mode, qIdx, pointQuestions.length, markPointCompleted, activePointId, activePoint?.name, pushToast]
  );

  const onAnswer = useCallback(
    (optionId: string) => {
      if (!currentQ || feedback || modalOpen || pointSummary) return;
      const timeSpentSec = (performance.now() - qStartRef.current) / 1000;
      const isSrsSurprise = nodeState.srs.repetitions > 0 && nodeState.srs.nextReviewAt <= Date.now();

      // 原封不動經由 engine.ts processAnswer 結算 SM-2 與 Tier 狀態機
      const result = processAnswer(nodeState, {
        question: currentQ,
        selectedOptionId: optionId,
        timeSpentSec,
        usedHint,
        isSrsSurpriseCheck: isSrsSurprise,
      });

      const nextCorrectList =
        mode === 'NORMAL' && result.isCorrect && !correctQIds.includes(currentQ.qId)
          ? [...correctQIds, currentQ.qId]
          : correctQIds;
      setCorrectQIds(nextCorrectList);

      let next: UserProfile = {
        ...profile,
        comboCount: result.isCorrect ? profile.comboCount + 1 : 0,
        totalAnswered: profile.totalAnswered + 1,
        knowledgeStates: { ...profile.knowledgeStates, [activePointId]: result.updatedState },
      };
      next = applyAffection(next, companionSenpai.id, result.affectionDelta);
      commitProfile(next);

      if (result.affectionDelta !== 0) {
        const id = ++floatSeq.current;
        setFloatText({ id, delta: result.affectionDelta });
        window.setTimeout(() => setFloatText(f => (f?.id === id ? null : f)), 1500);
      }

      const line = getAnySenpaiDialogue(stageSenpai.id, result);
      setFeedback({ mood: result.senpaiMood, line, isCorrect: result.isCorrect, result, selectedId: optionId });

      feedbackTimer.current = window.setTimeout(() => {
        advanceAfterFeedback(result, currentQ, nextCorrectList);
      }, 1400);
    },
    [
      currentQ,
      feedback,
      modalOpen,
      pointSummary,
      nodeState,
      usedHint,
      mode,
      correctQIds,
      profile,
      activePointId,
      companionSenpai.id,
      stageSenpai.id,
      applyAffection,
      commitProfile,
      advanceAfterFeedback,
    ]
  );

  const skipFeedback = useCallback(() => {
    if (!feedback || !currentQ) return;
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    advanceAfterFeedback(feedback.result, currentQ, correctQIds);
  }, [feedback, currentQ, advanceAfterFeedback, correctQIds]);

  useEffect(() => () => { if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current); }, []);

  const onReset = () => {
    if (window.confirm('確定重設所有學習進度、好感度與知識點打勾紀錄？')) {
      saveUserProfile(createDefaultProfile([DEFAULT_POINT_ID]));
      saveCompletedPoints([]);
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

  const goNextPoint = () => {
    const idx = playablePoints.findIndex(p => p.id === activePointId);
    const nextPt = playablePoints[(idx + 1) % playablePoints.length];
    if (nextPt) startPointPractice(nextPt);
  };

  const retryCurrentPoint = () => {
    if (activePoint) startPointPractice(activePoint);
  };

  const tierTag =
    mode === 'T2_REMEDIAL' || currentQ?.tier === 2
      ? { text: '【起手式拆解 · T2】', cls: 'text-emerald-600' }
      : mode === 'T1_REMEDIAL' || currentQ?.tier === 1
        ? { text: '【概念確認 · T1】', cls: 'text-sky-600' }
        : { text: 'DSE 標準題 · T3', cls: 'text-gray-500' };

  const options = currentQ?.options ?? [];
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

      {screen === 'map' && (
        <section className="min-h-0 flex-1 overflow-hidden">
          <KnowledgeMapTab
            completedPoints={completedPoints}
            activePointId={activePointId}
            knowledgeStates={profile.knowledgeStates}
            onSelectPoint={startPointPractice}
          />
        </section>
      )}

      {screen === 'study' && (
        <>
          {/* ============ 頂部狀態列 ============ */}
          <header className="flex h-14 shrink-0 items-center gap-1.5 px-3">
            <button
              type="button"
              onClick={() => setScreen('map')}
              className="shrink-0 rounded-full bg-white px-2.5 py-1.5 text-xs font-bold text-amber-700 shadow-sm"
            >
              🗺️ 知識圖
            </button>
            <button
              type="button"
              onClick={onReset}
              className="shrink-0 rounded-full bg-white px-2 py-1.5 text-xs font-bold text-gray-500 shadow-sm"
              title="重設進度"
            >
              ↺
            </button>
            <div className="mx-0.5 flex min-w-0 flex-1 flex-col items-center leading-tight">
              <div className="flex max-w-full items-center gap-1">
                {isPointDone && <span className="text-[11px]">✅</span>}
                <span className="truncate text-[11px] font-extrabold text-gray-800">
                  {activePoint?.cacg} {activePoint?.name}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  第 {Math.min(qIdx + 1, pointQuestions.length)} / {pointQuestions.length} 題
                </span>
                {activePoint && !activePoint.nf && (
                  <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-700">
                    F
                  </span>
                )}
                {activePoint?.enrichment && (
                  <span className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800">
                    增潤
                  </span>
                )}
                {profile.comboCount >= 2 && (
                  <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-[9px] font-bold text-orange-600">
                    🔥 {profile.comboCount}
                  </span>
                )}
              </div>
            </div>
            <div className="flex w-20 shrink-0 flex-col items-end leading-tight">
              <span className="text-[10px] font-bold text-rose-500">
                Lv.{level} ({progress.affection}/{nextTh?.minAffection ?? 'MAX'})
              </span>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-rose-100">
                <div className="h-full rounded-full bg-rose-400 transition-all" style={{ width: `${affectionPct}%` }} />
              </div>
            </div>
          </header>

          {/* 主答題區（剩餘 100dvh 空間，絕不超出視口） */}
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* ============ 學姐舞台與回饋區 ============ */}
            <section
              className="relative min-h-0 flex-[2_1_40dvh] max-h-[42dvh] overflow-hidden rounded-t-3xl"
              style={{ background: `linear-gradient(180deg, ${stageSenpai.badgeBg ?? '#FEF3C7'} 0%, #fdf8f3 100%)` }}
            >
              {(() => {
                const src = spritePath(stageSenpai, currentMood);
                const pos = spriteObjectPosition(stageSenpai.id, currentMood);
                const closeup = isCloseupSprite(stageSenpai.id, currentMood);
                return closeup ? (
                  <>
                    <img
                      key={`${stageSenpai.id}-${currentMood}-bg`}
                      src={src}
                      alt=""
                      aria-hidden="true"
                      className="sprite-closeup-bg"
                      style={{ objectPosition: pos }}
                    />
                    <img
                      key={`${stageSenpai.id}-${currentMood}`}
                      src={src}
                      alt={stageSenpai.name}
                      className="sprite-closeup-fg"
                      style={{ objectPosition: pos }}
                    />
                  </>
                ) : (
                  <img
                    key={`${stageSenpai.id}-${currentMood}`}
                    src={src}
                    alt={stageSenpai.name}
                    className="sprite-img absolute inset-0 h-full w-full"
                    style={{ objectPosition: pos }}
                  />
                );
              })()}

              {/* 舞台學姐名牌 */}
              <div className="absolute left-3 top-2.5 z-10 flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-extrabold text-gray-800 shadow-xs backdrop-blur-xs">
                <span>{featuredSenpai ? '💬 出題學姐' : '👩‍🏫 伴讀'}</span>
                <span style={{ color: stageSenpai.themeColor ?? '#D97706' }}>{stageSenpai.name}</span>
              </div>

              {/* 對話氣泡（置底不遮臉） */}
              <div className={`absolute inset-x-3 bottom-1.5 z-10 rounded-2xl bg-white/92 px-3 py-1.5 shadow backdrop-blur-xs ${feedback?.result.grade === 'SPAM' ? 'shake' : ''}`}>
                <p className="text-xs leading-snug text-gray-800">
                  <MathText text={feedback?.line ?? getAnySenpaiDialogue(stageSenpai.id)} />
                </p>
              </div>

              {/* 好感度飄字 */}
              {floatText && (
                <span key={floatText.id} className={`affection-float absolute right-5 top-4 text-lg font-black ${floatText.delta > 0 ? 'text-rose-500' : 'text-gray-500'}`}>
                  {floatText.delta > 0 ? `+${floatText.delta} ♥` : `${floatText.delta} ♥`}
                </span>
              )}
            </section>

            {/* ============ 題目卡片區 ============ */}
            <section className="flex max-h-[40%] min-h-0 shrink-0 flex-col px-3 py-2">
              <div
                className={`flex min-h-[96px] max-h-full flex-col overflow-hidden rounded-2xl bg-white p-3 shadow ${
                  mode === 'T2_REMEDIAL' || currentQ?.tier === 2
                    ? 'border-2 border-dashed border-emerald-400'
                    : mode === 'T1_REMEDIAL' || currentQ?.tier === 1
                      ? 'border-2 border-sky-300'
                      : 'border border-gray-200'
                }`}
              >
                <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2">
                  <span className={`text-[11px] font-bold ${tierTag.cls}`}>{tierTag.text}</span>
                  <div className="flex items-center gap-1.5">
                    {featuredSenpai && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                        style={{
                          background: featuredSenpai.badgeBg ?? '#FEF3C7',
                          color: featuredSenpai.themeColor ?? '#B45309',
                        }}
                      >
                        ✨ {featuredSenpai.name} 題
                      </span>
                    )}
                    {currentQ?.funny && (
                      <span className="rounded-full bg-pink-100 px-2 py-0.5 text-[10px] font-bold text-pink-600">
                        😆 搞笑題
                      </span>
                    )}
                    {currentQ?.hint && (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          if (!showHint) setUsedHint(true);
                          setShowHint(v => !v);
                        }}
                        className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-700"
                      >
                        💡 提示
                      </button>
                    )}
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto text-[14px] leading-relaxed text-gray-900">
                  <MathText text={currentQ?.stem ?? ''} />
                </div>
                {showHint && currentQ?.hint && (
                  <div className="mt-1.5 max-h-16 shrink-0 overflow-y-auto rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs leading-snug text-amber-800">
                    💡 <MathText text={currentQ.hint} />
                  </div>
                )}
              </div>
            </section>

            {/* ============ 拇指答題區 ============ */}
            <section className="flex min-h-0 flex-[1_0_auto] flex-col justify-center px-3 pb-2.5 pt-0.5">
              <div className={`grid ${longOptions ? 'grid-cols-1 gap-1.5' : 'grid-cols-2 gap-2.5'}`}>
                {options.map(o => {
                  const isSel = feedback?.selectedId === o.id;
                  const revealCorrect = feedback && (o.isCorrect || isSel);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      data-option-id={o.id}
                      data-correct={o.isCorrect ? 'true' : 'false'}
                      disabled={!!feedback || spamLock || !!pointSummary}
                      onClick={e => {
                        e.stopPropagation();
                        onAnswer(o.id);
                      }}
                      className={`flex min-h-[48px] max-h-[68px] items-center justify-start gap-2 overflow-auto rounded-xl border-2 px-3 py-2 text-left text-sm font-bold leading-tight transition active:scale-97 ${
                        revealCorrect
                          ? o.isCorrect
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                            : 'border-rose-400 bg-rose-50 text-rose-600'
                          : 'border-gray-200 bg-white text-gray-800 shadow-xs'
                      } ${spamLock ? 'opacity-50' : ''}`}
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gray-100 text-[11px] font-extrabold text-gray-500">
                        {o.id}
                      </span>
                      <span className="min-w-0 flex-1">
                        <MathText text={o.text} />
                      </span>
                    </button>
                  );
                })}
              </div>
              {spamLock && (
                <p className="mt-1.5 shrink-0 text-center text-[11px] font-bold text-rose-500">
                  ⏳ 亂撳鎖定中…學姐監場 1.5 秒
                </p>
              )}
            </section>

            {/* 知識點完成結算卡片覆蓋層 */}
            {pointSummary && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
                <div className="w-full max-w-xs rounded-3xl bg-white p-5 text-center shadow-2xl">
                  <div className="text-4xl">{pointSummary.passed ? '✅' : '💪'}</div>
                  <h2 className="mt-2 text-base font-extrabold text-gray-900">
                    {pointSummary.passed ? '知識點練習完成！已打勾' : '差少少就過關啦！'}
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-gray-600">
                    {activePoint?.cacg} {activePoint?.name}
                  </p>
                  <div className="mt-3 rounded-2xl bg-amber-50 px-3 py-2 text-sm font-extrabold text-amber-800">
                    答對 {pointSummary.correctCount} / {pointSummary.totalCount} 題
                    {pointSummary.passed && ' · 熟練度已寫入 SM-2'}
                  </div>
                  <div className="mt-4 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPointSummary(null);
                        setScreen('map');
                      }}
                      className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-white shadow-xs active:scale-98"
                    >
                      🗺️ 返回知識地圖查看打勾
                    </button>
                    <button
                      type="button"
                      onClick={goNextPoint}
                      className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-white shadow-xs active:scale-98"
                    >
                      ➡️ 繼續下一個知識點
                    </button>
                    <button
                      type="button"
                      onClick={retryCurrentPoint}
                      className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2 text-xs font-bold text-gray-600"
                    >
                      🔄 再練一次本知識點
                    </button>
                  </div>
                </div>
              </div>
            )}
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
        {(
          [
            ['map', '🗺️ 知識圖'],
            ['study', '📖 練習'],
            ['senpais', '👩‍🏫 學姐'],
            ['collection', '🎁 圖鑑'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setScreen(key)}
            className={`flex flex-1 flex-col items-center justify-center text-xs font-bold ${
              screen === key ? 'text-amber-600' : 'text-gray-400'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* 急救動畫 Bottom Sheet Modal */}
      {modalOpen && (
        <RemedialModal
          title={`${activePoint?.name ?? '核心概念'} — 視覺拆解急救`}
          onDone={() => {
            setModalOpen(false);
            setMode('T1_REMEDIAL');
          }}
        />
      )}
    </div>
  );
}
