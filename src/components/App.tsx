import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MathText from './MathText';
import DailyHomeScreen from './DailyHomeScreen';
import MysteryRevealModal from './MysteryRevealModal';
import SenpaisTab from './SenpaisTab';
import CollectionTab from './CollectionTab';
import KnowledgeMapTab from './KnowledgeMapTab';
import {
  SenpaiCanteenSheet,
  CanteenEmojiPop,
  ExamEveLetterModal,
  EXAM_EVE_LETTER_THRESHOLD,
  getCanteenDialogue,
  getUnlockedTitle,
  type CanteenItem,
} from './SenpaiCanteenSheet';
import {
  processAnswer,
  loadUserProfile,
  saveUserProfile,
  createDefaultProfile,
  createInitialKnowledgeState,
  calculateSenpaiLevel,
  LEVEL_THRESHOLDS,
  type UserProfile,
  type EngineResult,
  type SenpaiMood,
} from '../lib/engine';
import {
  roster,
  isCloseupSprite,
  spriteObjectPosition,
  spritePath,
  type Senpai,
} from '../lib/gameData';
import {
  DEFAULT_POINT_ID,
  findSenpaiById,
  getAnySenpaiDialogue,
  getQuestionsForPoint,
  loadCompletedPoints,
  saveCompletedPoints,
  type KnowledgePoint,
} from '../lib/packsData';
import {
  buildDailyQuizSession,
  calcSessionTickets,
  createDefaultSeriousMeta,
  getCompanionSenpai,
  getConceptNoteForQuestion,
  getConceptNoteLead,
  getPersonaComfortLine,
  loadSeriousMeta,
  rollMysteryReveal,
  saveSeriousMeta,
  type DailyQuizItem,
  type MysterySenpaiMeta,
  type SeriousMetaState,
} from '../lib/seriousGame';

type Screen = 'home' | 'study' | 'map' | 'senpais' | 'collection';

interface ActiveSession {
  kind: 'daily' | 'point';
  items: DailyQuizItem[];
  newPoint: KnowledgePoint | null;
}

interface Feedback {
  mood: SenpaiMood;
  line: string;
  isCorrect: boolean;
  result: EngineResult;
  selectedId: string;
  conceptNote?: string;
  conceptLead?: string;
  correctOptionText?: string;
  correctOptionId?: string;
}

interface SessionSummary {
  kind: 'daily' | 'point';
  clearedPoint: KnowledgePoint | null;
  passedNewPoint: boolean;
  reviewCount: number;
  correctCount: number;
  totalCount: number;
  accuracyPct: number;
  affectionEarned: number;
  ticketsEarned: 1 | 2;
}

interface CanteenReaction {
  seq: number;
  emoji: string;
  itemName: string;
  line: string;
  showEmoji: boolean;
}

interface Toast {
  id: number;
  text: string;
}

let toastSeq = 0;

export default function App() {
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile([DEFAULT_POINT_ID]));
  const [completedPoints, setCompletedPoints] = useState<string[]>(() => loadCompletedPoints());
  const [seriousMeta, setSeriousMeta] = useState<SeriousMetaState>(() => loadSeriousMeta());
  const [screen, setScreen] = useState<Screen>('home');

  const [session, setSession] = useState<ActiveSession | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [correctQIds, setCorrectQIds] = useState<string[]>([]);
  const [sessionAffection, setSessionAffection] = useState(0);
  const [sessionSummary, setSessionSummary] = useState<SessionSummary | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [usedHint, setUsedHint] = useState(false);
  const [spamLock, setSpamLock] = useState(false);

  const [canteenOpen, setCanteenOpen] = useState(false);
  const [canteenReaction, setCanteenReaction] = useState<CanteenReaction | null>(null);
  const [examEveLetterOpen, setExamEveLetterOpen] = useState(false);
  const [mysteryReveal, setMysteryReveal] = useState<{ senpai: Senpai; meta: MysterySenpaiMeta } | null>(null);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const [floatText, setFloatText] = useState<{ id: number; delta: number } | null>(null);

  const qStartRef = useRef<number>(performance.now());
  const feedbackTimer = useRef<number | null>(null);
  const canteenEmojiTimer = useRef<number | null>(null);
  const canteenLineTimer = useRef<number | null>(null);
  const floatSeq = useRef(0);
  const canteenSeq = useRef(0);

  // 伴讀學姐（支援已偶遇解鎖嘅神秘學姐）
  const companionSenpai = useMemo(
    () => getCompanionSenpai(profile.selectedSenpaiId, seriousMeta.revealedSenpais),
    [profile.selectedSenpaiId, seriousMeta.revealedSenpais]
  );

  // 首頁「今日抽問」預覽計畫（由 SM-2 狀態＋pointIds/prereq 依賴計算）
  const todayPlan = useMemo(
    () => buildDailyQuizSession(profile, completedPoints),
    [profile, completedPoints]
  );

  const currentItem: DailyQuizItem | null = session?.items[qIdx] ?? null;
  const currentQ = currentItem?.question ?? null;
  const activePoint = currentItem?.point ?? session?.newPoint ?? todayPlan.newPoint ?? null;
  const activePointId = activePoint?.id ?? DEFAULT_POINT_ID;

  // 學姐題自動切換舞台為出題學姐（支援全部 8 位學姐真圖與口吻），一般題顯示伴讀學姐
  const featuredSenpai = findSenpaiById(currentQ?.senpaiId);
  const stageSenpai = featuredSenpai ?? companionSenpai;

  const progress = profile.senpaiProgress[companionSenpai.id] ?? {
    affection: 0,
    level: 1,
    unlockedGalleryIds: [],
    unlockedCheatSheetIds: [],
  };
  const level = calculateSenpaiLevel(progress.affection);
  const nextTh = LEVEL_THRESHOLDS.find(t => t.minAffection > progress.affection);
  const currentMood: SenpaiMood | 'DEFAULT' = feedback?.mood ?? 'DEFAULT';

  // 題目切換：重置計時與提示
  useEffect(() => {
    qStartRef.current = performance.now();
    setShowHint(false);
    setUsedHint(false);
  }, [currentQ?.qId, qIdx]);

  // Preload 當前舞台學姐表情圖
  useEffect(() => {
    const moods: (SenpaiMood | 'DEFAULT')[] = [
      'DEFAULT',
      'HAPPY_SMILE',
      'AMAZED_COMBO',
      'TEASING_TRAP',
      'WORRIED_BREAK',
    ];
    for (const m of moods) {
      const img = new Image();
      img.src = spritePath(stageSenpai, m);
    }
  }, [stageSenpai]);

  useEffect(
    () => () => {
      if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
      if (canteenEmojiTimer.current) window.clearTimeout(canteenEmojiTimer.current);
      if (canteenLineTimer.current) window.clearTimeout(canteenLineTimer.current);
    },
    []
  );

  const pushToast = useCallback((text: string) => {
    const id = ++toastSeq;
    setToasts(ts => [...ts.slice(-1), { id, text }]);
    window.setTimeout(() => setToasts(ts => ts.filter(t => t.id !== id)), 3800);
  }, []);

  const commitProfile = useCallback((p: UserProfile) => {
    setProfile(p);
    saveUserProfile(p);
  }, []);

  const commitSeriousMeta = useCallback((next: SeriousMetaState) => {
    setSeriousMeta(next);
    saveSeriousMeta(next);
  }, []);

  const markPointCompleted = useCallback((pointId: string) => {
    setCompletedPoints(prev => {
      if (prev.includes(pointId)) return prev;
      const next = [...prev, pointId];
      saveCompletedPoints(next);
      return next;
    });
  }, []);

  /** 開始「📚 今日抽問」 */
  const startDailyQuiz = useCallback(() => {
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    const plan = buildDailyQuizSession(profile, completedPoints);
    if (plan.items.length === 0) {
      pushToast('暫時未搵到抽問題目，請到知識圖揀選基礎知識點！');
      return;
    }
    setSession({
      kind: 'daily',
      items: plan.items,
      newPoint: plan.newPoint,
    });
    setQIdx(0);
    setCorrectQIds([]);
    setSessionAffection(0);
    setSessionSummary(null);
    setFeedback(null);
    setSpamLock(false);
    setScreen('study');
  }, [profile, completedPoints, pushToast]);

  /** 從知識地圖指定某點練習 */
  const startPointPractice = useCallback(
    (point: KnowledgePoint) => {
      const qs = getQuestionsForPoint(point.id);
      if (qs.length === 0) {
        pushToast(`🔒「${point.name}」屬非基礎（NF）題目，稍後推出，先試住 70 個基礎點啦！`);
        return;
      }
      if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
      setSession({
        kind: 'point',
        items: qs.map(question => ({ question, point, role: 'new' as const })),
        newPoint: point,
      });
      setQIdx(0);
      setCorrectQIds([]);
      setSessionAffection(0);
      setSessionSummary(null);
      setFeedback(null);
      setSpamLock(false);
      setScreen('study');
    },
    [pushToast]
  );

  /** 好感度結算 + 解鎖判定 */
  const applyAffection = useCallback(
    (base: UserProfile, senpaiId: string, delta: number): UserProfile => {
      if (delta === 0) return base;
      const p = base.senpaiProgress[senpaiId] ?? {
        affection: 0,
        level: 1,
        unlockedGalleryIds: [],
        unlockedCheatSheetIds: [],
      };
      const affection = Math.max(0, p.affection + delta);
      const newLevel = calculateSenpaiLevel(affection);
      const s = roster.find(x => x.id === senpaiId);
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

  /** 完局結算：紀錄打勾 + 派獎券（1–2 張）+ 10% 偶發神秘學姐現身 */
  const finalizeSession = useCallback(
    (activeSess: ActiveSession, finalCorrectIds: string[], finalAffection: number) => {
      const totalCount = activeSess.items.length;
      const correctCount = finalCorrectIds.length;
      const accuracyPct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

      const newItems = activeSess.items.filter(i => i.role === 'new');
      const reviewCount = activeSess.items.filter(i => i.role !== 'new').length;
      const newCorrectCount = newItems.filter(i => finalCorrectIds.includes(i.question.qId)).length;
      const passedNewPoint =
        activeSess.newPoint !== null &&
        newItems.length > 0 &&
        newCorrectCount >= Math.max(1, newItems.length - 1);

      if (passedNewPoint && activeSess.newPoint) {
        markPointCompleted(activeSess.newPoint.id);
        pushToast(`✅ 今日已清概念「${activeSess.newPoint.name}」！SM-2 已同步`);
      }

      const ticketsEarned = calcSessionTickets(correctCount, totalCount);
      const todayStr = new Date().toISOString().slice(0, 10);

      // 偶發神秘現身：未出現過嘅學姐 10% 機會喺完局後現身（persona 卡＋toast）
      const revealed = rollMysteryReveal(seriousMeta.revealedSenpais);
      const nextRevealed = revealed
        ? { ...seriousMeta.revealedSenpais, [revealed.senpai.id]: true }
        : seriousMeta.revealedSenpais;

      const nextMeta: SeriousMetaState = {
        ...seriousMeta,
        raffleTickets: seriousMeta.raffleTickets + ticketsEarned,
        revealedSenpais: nextRevealed,
        dailySessionsCompleted: seriousMeta.dailySessionsCompleted + 1,
        lastSessionDate: todayStr,
      };
      commitSeriousMeta(nextMeta);

      if (revealed) {
        setMysteryReveal(revealed);
        pushToast(`✨ 神秘學姐 ${revealed.senpai.name} 偶遇現身！已加入伴讀名單`);
      }

      setSessionSummary({
        kind: activeSess.kind,
        clearedPoint: activeSess.newPoint,
        passedNewPoint,
        reviewCount,
        correctCount,
        totalCount,
        accuracyPct,
        affectionEarned: finalAffection,
        ticketsEarned,
      });
    },
    [markPointCompleted, pushToast, seriousMeta, commitSeriousMeta]
  );

  const advanceAfterFeedback = useCallback(
    (result: EngineResult, nextCorrectList: string[], nextAffectionTotal: number) => {
      setFeedback(null);
      if (result.grade === 'SPAM') {
        setSpamLock(true);
        window.setTimeout(() => setSpamLock(false), 1500);
        return;
      }
      if (!session) return;
      const nextIdx = qIdx + 1;
      if (nextIdx >= session.items.length) {
        finalizeSession(session, nextCorrectList, nextAffectionTotal);
      } else {
        setQIdx(nextIdx);
      }
    },
    [session, qIdx, finalizeSession]
  );

  const onAnswer = useCallback(
    (optionId: string) => {
      if (!currentItem || !currentQ || feedback || sessionSummary || spamLock) return;
      const timeSpentSec = (performance.now() - qStartRef.current) / 1000;
      const nodeId = currentItem.point.id;
      const nodeState = profile.knowledgeStates[nodeId] ?? createInitialKnowledgeState(nodeId);
      const isSrsSurprise =
        currentItem.role === 'due_review' ||
        (nodeState.srs.repetitions > 0 && nodeState.srs.nextReviewAt <= Date.now());

      // 原封不動經由 engine.ts processAnswer 結算 SM-2 與熟練度
      const result = processAnswer(nodeState, {
        question: currentQ,
        selectedOptionId: optionId,
        timeSpentSec,
        usedHint,
        isSrsSurpriseCheck: isSrsSurprise,
      });

      const nextCorrectList =
        result.isCorrect && !correctQIds.includes(currentQ.qId)
          ? [...correctQIds, currentQ.qId]
          : correctQIds;
      setCorrectQIds(nextCorrectList);

      const addedAffection = Math.max(0, result.affectionDelta);
      const nextSessionAffection = sessionAffection + addedAffection;
      setSessionAffection(nextSessionAffection);

      let nextProfile: UserProfile = {
        ...profile,
        comboCount: result.isCorrect ? profile.comboCount + 1 : 0,
        totalAnswered: profile.totalAnswered + 1,
        knowledgeStates: { ...profile.knowledgeStates, [nodeId]: result.updatedState },
      };
      nextProfile = applyAffection(nextProfile, companionSenpai.id, result.affectionDelta);
      commitProfile(nextProfile);

      if (result.affectionDelta !== 0) {
        const id = ++floatSeq.current;
        setFloatText({ id, delta: result.affectionDelta });
        window.setTimeout(() => setFloatText(f => (f?.id === id ? null : f)), 1400);
      }

      if (result.isCorrect) {
        const line = getAnySenpaiDialogue(stageSenpai.id, result);
        setFeedback({
          mood: result.senpaiMood,
          line,
          isCorrect: true,
          result,
          selectedId: optionId,
        });
        feedbackTimer.current = window.setTimeout(() => {
          advanceAfterFeedback(result, nextCorrectList, nextSessionAffection);
        }, 1150);
      } else if (result.grade === 'SPAM') {
        const line = getAnySenpaiDialogue(stageSenpai.id, result);
        setFeedback({
          mood: result.senpaiMood,
          line,
          isCorrect: false,
          result,
          selectedId: optionId,
        });
        feedbackTimer.current = window.setTimeout(() => {
          advanceAfterFeedback(result, nextCorrectList, nextSessionAffection);
        }, 1250);
      } else {
        // 答錯：觸發學姐 persona 安慰台詞 + 答完彈學姐解伏（conceptNote）
        const comfortLine = getPersonaComfortLine(stageSenpai.id, profile.totalAnswered + qIdx);
        const conceptNote = getConceptNoteForQuestion(currentQ, nodeId);
        const conceptLead = getConceptNoteLead(stageSenpai.id);
        const correctOpt = currentQ.options.find(o => o.isCorrect);
        setFeedback({
          mood: result.senpaiMood,
          line: comfortLine,
          isCorrect: false,
          result,
          selectedId: optionId,
          conceptNote,
          conceptLead,
          correctOptionId: correctOpt?.id,
          correctOptionText: correctOpt?.text,
        });
      }
    },
    [
      currentItem,
      currentQ,
      feedback,
      sessionSummary,
      spamLock,
      profile,
      usedHint,
      correctQIds,
      sessionAffection,
      companionSenpai.id,
      stageSenpai.id,
      qIdx,
      applyAffection,
      commitProfile,
      advanceAfterFeedback,
    ]
  );

  const continueAfterFeedback = useCallback(() => {
    if (!feedback) return;
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    advanceAfterFeedback(feedback.result, correctQIds, sessionAffection);
  }, [feedback, advanceAfterFeedback, correctQIds, sessionAffection]);

  // 🏪 學姐小賣部購買（照搬 DemoApp 機制：扣 1/2/3 券 + 搞笑台詞 + 印仔簿，零數值影響）
  const onBuyCanteenItem = useCallback(
    (item: CanteenItem) => {
      if (seriousMeta.raffleTickets < item.cost) {
        pushToast(`券唔夠喎（需要 ${item.cost} 張）～做多局「今日抽問」就儲到啦！`);
        return;
      }

      const prevSpent = seriousMeta.canteenSpent;
      const nextSpent = prevSpent + item.cost;
      const nextTickets = seriousMeta.raffleTickets - item.cost;

      commitSeriousMeta({
        ...seriousMeta,
        raffleTickets: nextTickets,
        canteenSpent: nextSpent,
      });

      const line = getCanteenDialogue(companionSenpai.id, item.id, false);
      const seq = ++canteenSeq.current;

      if (canteenEmojiTimer.current) window.clearTimeout(canteenEmojiTimer.current);
      if (canteenLineTimer.current) window.clearTimeout(canteenLineTimer.current);

      setCanteenOpen(false);
      setCanteenReaction({
        seq,
        emoji: item.emoji,
        itemName: item.name,
        line,
        showEmoji: true,
      });
      pushToast(`${item.emoji} ${companionSenpai.name}：${line}`);

      canteenEmojiTimer.current = window.setTimeout(() => {
        setCanteenReaction(r => (r && r.seq === seq ? { ...r, showEmoji: false } : r));
      }, 2200);

      canteenLineTimer.current = window.setTimeout(() => {
        setCanteenReaction(r => (r && r.seq === seq ? null : r));
      }, 7500);

      const prevTitle = getUnlockedTitle(prevSpent);
      const nextTitle = getUnlockedTitle(nextSpent);
      if (nextTitle && nextTitle.threshold !== prevTitle?.threshold) {
        pushToast(`🏅 印仔簿解鎖稱號「${nextTitle.title}」！`);
      }
      if (prevSpent < EXAM_EVE_LETTER_THRESHOLD && nextSpent >= EXAM_EVE_LETTER_THRESHOLD) {
        window.setTimeout(() => setExamEveLetterOpen(true), 400);
      }
    },
    [seriousMeta, commitSeriousMeta, companionSenpai.id, companionSenpai.name, pushToast]
  );

  const onReset = () => {
    if (window.confirm('確定重設所有學習進度、SM-2 狀態、好感度、獎券與打勾紀錄？')) {
      saveUserProfile(createDefaultProfile([DEFAULT_POINT_ID]));
      saveCompletedPoints([]);
      saveSeriousMeta(createDefaultSeriousMeta());
      window.location.reload();
    }
  };

  const onSelectSenpai = (id: string) => {
    const nextProgress = profile.senpaiProgress[id]
      ? profile.senpaiProgress
      : {
          ...profile.senpaiProgress,
          [id]: { affection: 0, level: 1, unlockedGalleryIds: [], unlockedCheatSheetIds: [] },
        };
    commitProfile({ ...profile, selectedSenpaiId: id, senpaiProgress: nextProgress });
    setScreen('home');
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

  const roleBadge = (() => {
    if (!currentItem) return { text: '概念題', cls: 'bg-gray-100 text-gray-600' };
    if (currentItem.role === 'due_review') {
      return { text: '🔄 到期重溫', cls: 'bg-sky-100 text-sky-700' };
    }
    if (currentItem.role === 'random_review') {
      return { text: '🔁 已學重溫', cls: 'bg-violet-100 text-violet-700' };
    }
    return { text: '✨ 今日新點', cls: 'bg-emerald-100 text-emerald-700' };
  })();

  const options = currentQ?.options ?? [];
  const longOptions = options.some(o => o.text.replace(/\$/g, '').length > 14);
  const affectionPct = nextTh ? Math.min(100, (progress.affection / nextTh.minAffection) * 100) : 100;
  const showWrongNotePanel = Boolean(feedback && !feedback.isCorrect && feedback.conceptNote);
  const isLastQuestion = Boolean(session && qIdx + 1 >= session.items.length);

  return (
    <div
      className={`relative mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-[#FDF8F3] ${
        feedback?.isCorrect && !canteenOpen ? 'cursor-pointer' : ''
      }`}
      onClick={feedback?.isCorrect && !canteenOpen ? continueAfterFeedback : undefined}
    >
      {/* Toasts */}
      <div className="pointer-events-none absolute inset-x-0 top-14 z-40 flex flex-col items-center gap-1.5 px-4">
        {toasts.map(t => (
          <div
            key={t.id}
            data-testid="app-toast"
            className="toast-enter rounded-2xl bg-gray-900/90 px-3.5 py-2 text-center text-xs font-bold leading-snug text-white shadow-lg"
          >
            {t.text}
          </div>
        ))}
      </div>

      {/* ============ 首頁：今日抽問（單一主掣） ============ */}
      {screen === 'home' && (
        <section className="min-h-0 flex-1 overflow-hidden">
          <DailyHomeScreen
            senpai={companionSenpai}
            level={level}
            affection={progress.affection}
            tickets={seriousMeta.raffleTickets}
            plan={todayPlan}
            canteenLine={canteenReaction ? `${canteenReaction.emoji} ${canteenReaction.line}` : null}
            onStartDailyQuiz={startDailyQuiz}
            onOpenCanteen={() => setCanteenOpen(true)}
          />
        </section>
      )}

      {/* ============ 知識地圖 ============ */}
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

      {/* ============ 抽問答題舞台 ============ */}
      {screen === 'study' && session && (
        <>
          {/* 頂部狀態列（精簡固定高度） */}
          <header className="flex h-12 shrink-0 items-center gap-1.5 px-3">
            <button
              type="button"
              data-testid="study-back-home"
              onClick={() => {
                if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
                setFeedback(null);
                setSessionSummary(null);
                setScreen(session.kind === 'daily' ? 'home' : 'map');
              }}
              className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-amber-700 shadow-xs"
            >
              ← {session.kind === 'daily' ? '首頁' : '知識圖'}
            </button>

            <div className="mx-0.5 flex min-w-0 flex-1 flex-col items-center leading-tight">
              <span className="max-w-full truncate text-[11px] font-extrabold text-gray-800">
                {activePoint?.cacg} {activePoint?.name}
              </span>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  data-testid="quiz-progress-pill"
                  className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                >
                  第 {Math.min(qIdx + 1, session.items.length)} / {session.items.length} 題
                </span>
                <span className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold ${roleBadge.cls}`}>
                  {roleBadge.text}
                </span>
                {profile.comboCount >= 2 && (
                  <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-[9px] font-bold text-orange-600">
                    🔥 {profile.comboCount}
                  </span>
                )}
              </div>
            </div>

            <div className="flex w-[72px] shrink-0 flex-col items-end leading-tight">
              <span className="text-[10px] font-bold text-rose-500">
                Lv.{level} · {progress.affection}♥
              </span>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-rose-100">
                <div
                  className="h-full rounded-full bg-rose-400 transition-all"
                  style={{ width: `${affectionPct}%` }}
                />
              </div>
            </div>
          </header>

          {/* 主答題區（剩餘 100dvh 空間，絕不超出視口） */}
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* 學姐舞台與回饋區 */}
            <section
              className="relative min-h-[124px] flex-[1.2_1_28dvh] max-h-[34dvh] overflow-hidden rounded-t-3xl"
              style={{
                background: `linear-gradient(180deg, ${stageSenpai.badgeBg ?? '#FEF3C7'} 0%, #fdf8f3 100%)`,
              }}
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
              <div className="absolute left-3 top-2 z-10 flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-extrabold text-gray-800 shadow-xs backdrop-blur-xs">
                <span>{featuredSenpai ? '💬 出題學姐' : '👩‍🏫 伴讀'}</span>
                <span style={{ color: stageSenpai.themeColor ?? '#D97706' }}>{stageSenpai.name}</span>
              </div>

              {/* 對話氣泡（答錯顯示 persona 安慰台詞） */}
              <div
                data-testid="senpai-dialogue-bubble"
                className={`absolute inset-x-3 bottom-1.5 z-10 rounded-2xl bg-white/93 px-3 py-1.5 shadow backdrop-blur-xs ${
                  feedback?.result.grade === 'SPAM' ? 'shake' : ''
                }`}
              >
                <p className="line-clamp-2 text-xs leading-snug text-gray-800">
                  <MathText text={feedback?.line ?? getAnySenpaiDialogue(stageSenpai.id)} />
                </p>
              </div>

              {/* 好感度飄字 */}
              {floatText && (
                <span
                  key={floatText.id}
                  className={`affection-float absolute right-4 top-3 text-base font-black ${
                    floatText.delta > 0 ? 'text-rose-500' : 'text-gray-500'
                  }`}
                >
                  {floatText.delta > 0 ? `+${floatText.delta} ♥` : `${floatText.delta} ♥`}
                </span>
              )}
            </section>

            {/* 題目卡片區 */}
            <section className="flex max-h-[34%] min-h-0 shrink-0 flex-col px-3 py-1.5">
              <div className="flex min-h-[78px] max-h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white p-2.5 shadow-xs">
                <div className="mb-1 flex shrink-0 items-center justify-between gap-2">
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
                    {!featuredSenpai && !currentQ?.funny && (
                      <span className="text-[10.5px] font-bold text-gray-500">概念快問</span>
                    )}
                  </div>
                  {currentQ?.hint && !showWrongNotePanel && (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        if (!showHint) setUsedHint(true);
                        setShowHint(v => !v);
                      }}
                      className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700"
                    >
                      💡 提示
                    </button>
                  )}
                </div>
                <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto text-[13.5px] leading-snug text-gray-900">
                  <MathText text={currentQ?.stem ?? ''} />
                </div>
                {showHint && currentQ?.hint && !showWrongNotePanel && (
                  <div className="mt-1 max-h-14 shrink-0 overflow-y-auto rounded-xl bg-amber-50 px-2.5 py-1 text-[11px] leading-snug text-amber-800">
                    💡 <MathText text={currentQ.hint} />
                  </div>
                )}
              </div>
            </section>

            {/* 拇指答題區 OR 答錯後「學姐解伏 conceptNote」卡片（原位替換，保證零捲動） */}
            <section className="flex min-h-0 flex-1 flex-col justify-center px-3 pb-2 pt-0.5">
              {showWrongNotePanel && feedback ? (
                <div
                  data-testid="concept-note-card"
                  className="flex min-h-0 flex-col justify-between gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50/90 p-3 shadow-sm"
                >
                  <div className="min-h-0 space-y-1.5 overflow-y-auto">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-black text-white">
                        💡 {feedback.conceptLead}
                      </span>
                      {feedback.correctOptionId && (
                        <span className="text-[11px] font-extrabold text-emerald-700">
                          ✅ 正解：{feedback.correctOptionId}
                        </span>
                      )}
                    </div>
                    {feedback.correctOptionText && (
                      <div className="rounded-xl bg-emerald-50 px-2.5 py-1.5 text-xs font-bold leading-snug text-emerald-800">
                        <MathText text={feedback.correctOptionText} />
                      </div>
                    )}
                    <p className="text-xs font-semibold leading-snug text-gray-800">
                      <MathText text={feedback.conceptNote ?? ''} />
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="next-question-btn"
                    onClick={e => {
                      e.stopPropagation();
                      continueAfterFeedback();
                    }}
                    className="w-full shrink-0 rounded-xl bg-amber-500 py-2.5 text-sm font-black text-white shadow-xs active:scale-[0.98]"
                  >
                    {isLastQuestion ? '明白，睇今日結算 →' : '明白，下一題 →'}
                  </button>
                </div>
              ) : (
                <>
                  <div className={`grid ${longOptions ? 'grid-cols-1 gap-1.5' : 'grid-cols-2 gap-2'}`}>
                    {options.map(o => {
                      const isSel = feedback?.selectedId === o.id;
                      const revealCorrect = feedback && (o.isCorrect || isSel);
                      return (
                        <button
                          key={o.id}
                          type="button"
                          data-option-id={o.id}
                          data-correct={o.isCorrect ? 'true' : 'false'}
                          disabled={!!feedback || spamLock || !!sessionSummary}
                          onClick={e => {
                            e.stopPropagation();
                            onAnswer(o.id);
                          }}
                          className={`flex min-h-[42px] max-h-[58px] items-center justify-start gap-2 overflow-auto rounded-xl border-2 px-2.5 py-1.5 text-left text-[13px] font-bold leading-tight transition active:scale-97 ${
                            revealCorrect
                              ? o.isCorrect
                                ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                                : 'border-rose-400 bg-rose-50 text-rose-600'
                              : 'border-gray-200 bg-white text-gray-800 shadow-2xs'
                          } ${spamLock ? 'opacity-50' : ''}`}
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gray-100 text-[10.5px] font-extrabold text-gray-500">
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
                    <p className="mt-1 shrink-0 text-center text-[11px] font-bold text-rose-500">
                      ⏳ 亂撳鎖定中…學姐監場 1.5 秒
                    </p>
                  )}
                </>
              )}
            </section>

            {/* ============ 完局結算卡（今日清咗邊個點 + 答對率 + 獎勵 + 小賣部） ============ */}
            {sessionSummary && (
              <div
                data-testid="session-summary-overlay"
                className="absolute inset-0 z-30 flex items-center justify-center bg-gray-950/55 p-3 backdrop-blur-xs"
              >
                <div
                  data-testid="session-summary-card"
                  className="w-full max-w-xs rounded-3xl bg-white p-4 text-center shadow-2xl"
                >
                  <div className="flex items-center justify-center gap-2">
                    <span className="text-2xl">{sessionSummary.passedNewPoint ? '🎉' : '📚'}</span>
                    <h2 className="text-base font-black text-gray-900">
                      {sessionSummary.kind === 'daily' ? '今日抽問完成！' : '知識點練習完成！'}
                    </h2>
                  </div>

                  {/* 今日清咗邊個點 */}
                  <div className="mt-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-left">
                    <div className="text-[10px] font-extrabold text-emerald-700">
                      {sessionSummary.clearedPoint
                        ? sessionSummary.passedNewPoint
                          ? '✅ 今日清咗概念點'
                          : '📌 今日練習概念點（下次再抽鞏固）'
                        : '🔄 全基礎點 SM-2 混抽重溫'}
                    </div>
                    <div className="mt-0.5 truncate text-xs font-black text-gray-900">
                      {sessionSummary.clearedPoint
                        ? `${sessionSummary.clearedPoint.cacg} ${sessionSummary.clearedPoint.name}`
                        : `完成 ${sessionSummary.totalCount} 題記憶重溫`}
                    </div>
                    {sessionSummary.reviewCount > 0 && sessionSummary.clearedPoint && (
                      <div className="mt-0.5 text-[10px] font-semibold text-emerald-700">
                        ＋ 同時重溫 {sessionSummary.reviewCount} 題舊點 · SM-2 已更新
                      </div>
                    )}
                  </div>

                  {/* 答對率 & 獎勵 */}
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    <div className="rounded-xl bg-amber-50 px-2 py-2">
                      <div className="text-[10px] font-bold text-amber-700">答對率</div>
                      <div
                        data-testid="summary-accuracy"
                        className="mt-0.5 text-sm font-black text-amber-900"
                      >
                        {sessionSummary.accuracyPct}%
                      </div>
                      <div className="text-[9.5px] font-semibold text-amber-700/80">
                        {sessionSummary.correctCount}/{sessionSummary.totalCount} 題
                      </div>
                    </div>
                    <div className="rounded-xl bg-rose-50 px-2 py-2">
                      <div className="text-[10px] font-bold text-rose-600">好感度</div>
                      <div className="mt-0.5 text-sm font-black text-rose-600">
                        +{sessionSummary.affectionEarned} ♥
                      </div>
                      <div className="text-[9.5px] font-semibold text-rose-500/80">
                        {companionSenpai.name}
                      </div>
                    </div>
                    <div className="rounded-xl bg-orange-50 px-2 py-2">
                      <div className="text-[10px] font-bold text-orange-700">獎券獎勵</div>
                      <div
                        data-testid="summary-tickets-earned"
                        className="mt-0.5 text-sm font-black text-orange-700"
                      >
                        +{sessionSummary.ticketsEarned} 🎫
                      </div>
                      <div className="text-[9.5px] font-semibold text-orange-700/80">
                        現有 {seriousMeta.raffleTickets} 張
                      </div>
                    </div>
                  </div>

                  {/* 小賣部剛買完貨嘅搞笑台詞預覽 */}
                  {canteenReaction && (
                    <div
                      data-testid="summary-canteen-reaction"
                      className="mt-2 rounded-xl border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-left text-[11px] font-semibold leading-snug text-gray-800"
                    >
                      {canteenReaction.emoji} <span className="font-black">{companionSenpai.name}：</span>
                      {canteenReaction.line}
                    </div>
                  )}

                  {/* 操作掣：小賣部 + 再抽 + 回首頁 */}
                  <div className="mt-3 flex flex-col gap-1.5">
                    <button
                      type="button"
                      data-testid="settlement-canteen-btn"
                      onClick={() => setCanteenOpen(true)}
                      className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 text-xs font-black text-white shadow-sm active:scale-[0.98]"
                    >
                      🏪 去學姐小賣部換港味（🎫×{seriousMeta.raffleTickets}）
                    </button>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        data-testid="settlement-again-btn"
                        onClick={startDailyQuiz}
                        className="rounded-xl bg-emerald-500 py-2 text-xs font-bold text-white shadow-2xs active:scale-[0.98]"
                      >
                        🔄 再抽一局
                      </button>
                      <button
                        type="button"
                        data-testid="settlement-home-btn"
                        onClick={() => {
                          setSessionSummary(null);
                          setScreen('home');
                        }}
                        className="rounded-xl border border-gray-200 bg-gray-50 py-2 text-xs font-bold text-gray-700 active:scale-[0.98]"
                      >
                        🏠 返回首頁
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ============ 學姐一覽 ============ */}
      {screen === 'senpais' && (
        <section className="min-h-0 flex-1 overflow-hidden">
          <SenpaisTab
            profile={profile}
            revealedSenpais={seriousMeta.revealedSenpais}
            onSelect={onSelectSenpai}
            onVote={onVote}
          />
        </section>
      )}

      {/* ============ 圖鑑 ============ */}
      {screen === 'collection' && (
        <section className="min-h-0 flex-1 overflow-hidden">
          <div className="flex h-full flex-col overflow-hidden">
            <div className="flex shrink-0 items-center justify-end px-3 pt-2">
              <button
                type="button"
                onClick={onReset}
                className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[10px] font-bold text-gray-500"
              >
                ↺ 重設進度
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              <CollectionTab profile={profile} onToggleStar={onToggleStar} />
            </div>
          </div>
        </section>
      )}

      {/* ============ 底部導覽列 ============ */}
      <nav className="flex h-14 shrink-0 items-stretch border-t border-gray-200 bg-white">
        {(
          [
            ['home', '📚 今日'],
            ['map', '🗺️ 知識圖'],
            ['senpais', '👩‍🏫 學姐'],
            ['collection', '🎁 圖鑑'],
          ] as const
        ).map(([key, label]) => {
          const isActive =
            screen === key ||
            (screen === 'study' &&
              ((key === 'home' && session?.kind === 'daily') ||
                (key === 'map' && session?.kind === 'point')));
          return (
            <button
              key={key}
              type="button"
              data-testid={`nav-${key}`}
              onClick={() => {
                if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
                setFeedback(null);
                setScreen(key);
              }}
              className={`flex flex-1 flex-col items-center justify-center text-xs font-bold ${
                isActive ? 'text-amber-600' : 'text-gray-400'
              }`}
            >
              {label}
            </button>
          );
        })}
      </nav>

      {/* 🏪 學姐小賣部 Sheet（照搬 DemoApp：12 件港味貨＋搞笑台詞＋印仔簿） */}
      <SenpaiCanteenSheet
        open={canteenOpen}
        senpai={companionSenpai}
        isUnrevealedMystery={false}
        tickets={seriousMeta.raffleTickets}
        spent={seriousMeta.canteenSpent}
        onBuy={onBuyCanteenItem}
        onOpenLetter={() => {
          setCanteenOpen(false);
          setExamEveLetterOpen(true);
        }}
        onClose={() => setCanteenOpen(false)}
      />

      {/* 小賣部購買彈出大圖 Emoji */}
      {canteenReaction?.showEmoji && (
        <CanteenEmojiPop
          emoji={canteenReaction.emoji}
          itemName={canteenReaction.itemName}
          popKey={canteenReaction.seq}
        />
      )}

      {/* 溫書印仔簿 45 張解鎖：考前一夜打氣信 */}
      <ExamEveLetterModal
        open={examEveLetterOpen}
        onClose={() => setExamEveLetterOpen(false)}
      />

      {/* ✨ 10% 偶發神秘學姐現身 Persona 卡 */}
      {mysteryReveal && (
        <MysteryRevealModal
          senpai={mysteryReveal.senpai}
          meta={mysteryReveal.meta}
          onClose={() => setMysteryReveal(null)}
        />
      )}
    </div>
  );
}
