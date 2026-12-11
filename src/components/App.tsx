import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MathText from './MathText';
import DailyHomeScreen from './DailyHomeScreen';
import MysteryRevealModal from './MysteryRevealModal';
import FirstPhotoToast, { type FirstPhotoToastData } from './FirstPhotoToast';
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
  type GalleryUnlock,
  type Senpai,
} from '../lib/gameData';
import { EARLY_BOOST_BONUS, EARLY_BOOST_CORRECT_LIMIT, applyEarlyAffectionBoost } from '../lib/earlyBoost';
import {
  DEFAULT_POINT_ID,
  findSenpaiById,
  getAnySenpaiDialogue,
  getQuestionsForPointUpToTier,
  loadCompletedPoints,
  saveCompletedPoints,
  type KnowledgePoint,
} from '../lib/packsData';
import {
  calcSessionTickets,
  createDefaultSeriousMeta,
  DEBATE_BONUS_AFFECTION,
  FIRST_PACK_MIN_PHOTOS,
  FLASH_BONUS_AFFECTION,
  FLASH_DURATION_SEC,
  getCompanionSenpai,
  getConceptNoteForQuestion,
  getConceptNoteLead,
  getNextPhotoHook,
  getTrapRoastLine,
  loadSeriousMeta,
  rollMysteryReveal,
  saveSeriousMeta,
  WARMUP_TARGET_SEC,
  type DailyQuizItem,
  type MysterySenpaiMeta,
  type SeriousMetaState,
} from '../lib/seriousGame';
import {
  advanceVariantRound,
  BOSS_CLEAR_BONUS_AFFECTION,
  BOSS_CLEAR_BONUS_TICKETS,
  buildTierQuizSession,
  createDefaultTierLadderState,
  evaluateBossAndUnlock,
  getMilestoneReactionLine,
  getTierProgressInfo,
  loadTierLadderState,
  MILESTONE_BONUS_AFFECTION,
  MILESTONE_BONUS_TICKETS,
  recordTierAnswer,
  saveTierLadderState,
  selectUnlockedTier,
  TIER_CONFIGS,
  type DifficultyTier,
  type TierLadderState,
} from '../lib/tierLadder';

type Screen = 'home' | 'study' | 'map' | 'senpais' | 'collection';

interface ActiveSession {
  kind: 'daily' | 'point';
  tier: DifficultyTier;
  isBossRound: boolean;
  isVariantDrill: boolean;
  items: DailyQuizItem[];
  newPoint: KnowledgePoint | null;
  isFirstRun?: boolean;
}

interface DebateReactionPair {
  nameA: string;
  lineA: string;
  moodA: SenpaiMood;
  nameB: string;
  lineB: string;
  moodB: SenpaiMood;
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
  debateReactions?: DebateReactionPair;
  bonusLabel?: string;
}

interface SessionSummary {
  kind: 'daily' | 'point';
  tier: DifficultyTier;
  isBossRound: boolean;
  isVariantDrill: boolean;
  bossPassed?: boolean;
  unlockedTier?: DifficultyTier | null;
  bossReason?: string;
  milestonesHit: number;
  clearedPoint: KnowledgePoint | null;
  passedNewPoint: boolean;
  reviewCount: number;
  correctCount: number;
  totalCount: number;
  accuracyPct: number;
  affectionEarned: number;
  ticketsEarned: number;
  photosEarned: number;
  isFirstPack: boolean;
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

function renderSenpaiSprite(senpai: Senpai, mood: SenpaiMood | 'DEFAULT', nightMode: boolean) {
  const src = spritePath(senpai, mood);
  const pos = spriteObjectPosition(senpai.id, mood);
  const closeup = isCloseupSprite(senpai.id, mood);
  if (closeup) {
    return (
      <>
        <div
          aria-hidden="true"
          className={nightMode ? 'sprite-closeup-night-bg' : 'sprite-closeup-bg'}
        />
        <img
          key={`${senpai.id}-${mood}`}
          src={src}
          alt={senpai.name}
          className="sprite-closeup-fg"
          style={{ objectPosition: pos }}
        />
      </>
    );
  }
  return (
    <img
      key={`${senpai.id}-${mood}`}
      src={src}
      alt={senpai.name}
      className="sprite-img absolute inset-0 h-full w-full"
      style={{ objectPosition: pos }}
    />
  );
}

export default function App() {
  const [initialBoot] = useState(() => {
    const initProfile = loadUserProfile([DEFAULT_POINT_ID]);
    const initCompleted = loadCompletedPoints();
    const initMeta = loadSeriousMeta();
    const initTierLadder = loadTierLadderState();
    return {
      initProfile,
      initCompleted,
      initMeta,
      initTierLadder,
    };
  });

  const [profile, setProfile] = useState<UserProfile>(initialBoot.initProfile);
  const [completedPoints, setCompletedPoints] = useState<string[]>(initialBoot.initCompleted);
  const [seriousMeta, setSeriousMeta] = useState<SeriousMetaState>(initialBoot.initMeta);
  const [tierLadder, setTierLadder] = useState<TierLadderState>(initialBoot.initTierLadder);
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

  // 8 秒快閃 2 選倒計時
  const [flashLeftMs, setFlashLeftMs] = useState<number>(FLASH_DURATION_SEC * 1000);

  const [canteenOpen, setCanteenOpen] = useState(false);
  const [canteenReaction, setCanteenReaction] = useState<CanteenReaction | null>(null);
  const [examEveLetterOpen, setExamEveLetterOpen] = useState(false);
  const [mysteryReveal, setMysteryReveal] = useState<{ senpai: Senpai; meta: MysterySenpaiMeta } | null>(null);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const [floatText, setFloatText] = useState<{
    id: number;
    delta: number;
    boosted: boolean;
    tag?: string;
  } | null>(null);
  const [firstPhotoToast, setFirstPhotoToast] = useState<FirstPhotoToastData | null>(null);

  const qStartRef = useRef<number>(performance.now());
  const feedbackTimer = useRef<number | null>(null);
  const canteenEmojiTimer = useRef<number | null>(null);
  const canteenLineTimer = useRef<number | null>(null);
  const floatSeq = useRef(0);
  const canteenSeq = useRef(0);
  const profileRef = useRef<UserProfile>(profile);
  profileRef.current = profile;
  const seriousMetaRef = useRef<SeriousMetaState>(seriousMeta);
  seriousMetaRef.current = seriousMeta;
  const tierLadderRef = useRef<TierLadderState>(tierLadder);
  tierLadderRef.current = tierLadder;
  const photosEarnedInSessionRef = useRef<number>(0);
  const milestonesInSessionRef = useRef<number>(0);
  const questionsSinceBeatRef = useRef<number>(0);
  const flashTimedOutRef = useRef<boolean>(false);
  const pendingAfterFirstPhotoRef = useRef<{
    result: EngineResult;
    nextCorrectList: string[];
    nextSessionAffection: number;
  } | null>(null);

  // 伴讀學姐（支援已偶遇解鎖嘅神秘學姐）
  const companionSenpai = useMemo(
    () => getCompanionSenpai(profile.selectedSenpaiId, seriousMeta.revealedSenpais),
    [profile.selectedSenpaiId, seriousMeta.revealedSenpais]
  );

  const activeTierInfo = useMemo(
    () => getTierProgressInfo(tierLadder, session?.tier ?? tierLadder.currentTier),
    [tierLadder, session?.tier]
  );

  const currentItem: DailyQuizItem | null = session?.items[qIdx] ?? null;
  const currentQ = currentItem?.question ?? null;
  const activePoint = currentItem?.point ?? session?.newPoint ?? null;
  const activePointId = activePoint?.id ?? DEFAULT_POINT_ID;

  // 學姐題自動切換舞台為出題學姐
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

  // 根據當前題目節奏設定預設表情（Q3 挑釁／Combo 自動變臉）
  const idleMood: SenpaiMood | 'DEFAULT' = useMemo(() => {
    if (currentItem?.slotKind === 'new_spark' && currentItem.q3Spark) {
      return currentItem.q3Spark.kind === 'taunt' ? 'TEASING_TRAP' : 'AMAZED_COMBO';
    }
    if (currentItem?.variant === 'flash') return 'AMAZED_COMBO';
    if (currentItem?.variant === 'spot_error') return 'TEASING_TRAP';
    return 'DEFAULT';
  }, [currentItem]);

  const currentMood: SenpaiMood | 'DEFAULT' = feedback?.mood ?? idleMood;

  const pushToast = useCallback((text: string) => {
    const id = ++toastSeq;
    setToasts([{ id, text }]);
    window.setTimeout(() => setToasts(ts => ts.filter(t => t.id !== id)), 2600);
  }, []);

  // 題目切換：重置計時、提示（L1 基礎題自動顯示明確提示）、倒計時與 Boss 提示
  useEffect(() => {
    qStartRef.current = performance.now();
    // L1 基礎題自動展開明確提示（且不計入 usedHint 扣分）
    setShowHint(Boolean(currentQ?.tier === 1 && currentQ?.hint));
    setUsedHint(false);
    flashTimedOutRef.current = false;
    setFlashLeftMs((currentItem?.flashSec ?? FLASH_DURATION_SEC) * 1000);

    if (screen === 'study' && currentItem) {
      if (currentItem.slotKind === 'boss' && qIdx === 0 && session) {
        questionsSinceBeatRef.current = 0;
        pushToast(`👑 ${TIER_CONFIGS[session.tier].code} 小 Boss 戰開始！答啱達標即解鎖下一級`);
      } else if (currentItem.slotKind === 'new_spark' && currentItem.q3Spark) {
        questionsSinceBeatRef.current = 0;
        pushToast(`${currentItem.q3Spark.badge} · ${stageSenpai.name} 表情切換！`);
      } else if (currentItem.slotKind === 'finale') {
        questionsSinceBeatRef.current = 0;
        pushToast(`🌙 尾題爆點！答完派獎券＋有機會偶遇神秘學姐`);
      }
    }
  }, [currentQ?.qId, currentQ?.tier, currentQ?.hint, qIdx, screen, currentItem, session, stageSenpai.name, pushToast]);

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

  const commitProfile = useCallback((p: UserProfile) => {
    profileRef.current = p;
    setProfile(p);
    saveUserProfile(p);
  }, []);

  const commitSeriousMeta = useCallback((next: SeriousMetaState) => {
    seriousMetaRef.current = next;
    setSeriousMeta(next);
    saveSeriousMeta(next);
  }, []);

  const commitTierLadder = useCallback((next: TierLadderState) => {
    tierLadderRef.current = next;
    setTierLadder(next);
    saveTierLadderState(next);
  }, []);

  const onSelectTier = useCallback(
    (targetTier: DifficultyTier) => {
      const cur = tierLadderRef.current;
      if (targetTier > cur.highestUnlockedTier) {
        const reqCfg = TIER_CONFIGS[(targetTier - 1) as DifficultyTier];
        pushToast(`🔒 先通過 ${reqCfg.shortName} 小 Boss 先會解鎖 ${TIER_CONFIGS[targetTier].shortName}！`);
        return;
      }
      commitTierLadder(selectUnlockedTier(cur, targetTier));
    },
    [commitTierLadder, pushToast]
  );

  const markPointCompleted = useCallback((pointId: string) => {
    setCompletedPoints(prev => {
      if (prev.includes(pointId)) return prev;
      const next = [...prev, pointId];
      saveCompletedPoints(next);
      return next;
    });
  }, []);

  /** 開始五級漸進回合（3 題普通／變式 OR 4 題小 Boss） */
  const startTierRound = useCallback(
    (targetTier?: DifficultyTier) => {
      if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
      const plan = buildTierQuizSession(tierLadderRef.current, targetTier);
      if (plan.items.length === 0) {
        pushToast('暫時未搵到題目，請切換其他已解鎖級別！');
        return;
      }
      photosEarnedInSessionRef.current = 0;
      milestonesInSessionRef.current = 0;
      questionsSinceBeatRef.current = 0;
      setSession({
        kind: 'daily',
        tier: plan.tier,
        isBossRound: plan.isBossRound,
        isVariantDrill: plan.isVariantDrill,
        items: plan.items,
        newPoint: plan.items[0]?.point ?? null,
        isFirstRun: false,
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

  /** 從知識地圖指定某點練習（僅出已解鎖難度內嘅題目，最多 3 題不造成壓力） */
  const startPointPractice = useCallback(
    (point: KnowledgePoint) => {
      const maxTier = tierLadderRef.current.highestUnlockedTier;
      const qs = getQuestionsForPointUpToTier(point.id, maxTier).slice(0, 3);
      if (qs.length === 0) {
        pushToast(`🔒「${point.name}」呢個知識點題目稍後推出，先跟住主畫面 L0–L4 衝關啦！`);
        return;
      }
      if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
      photosEarnedInSessionRef.current = 0;
      milestonesInSessionRef.current = 0;
      questionsSinceBeatRef.current = 0;
      setSession({
        kind: 'point',
        tier: qs[0].tier,
        isBossRound: false,
        isVariantDrill: false,
        items: qs.map((question, idx) => ({
          question,
          point,
          role: 'new' as const,
          slotKind: idx === 0 ? 'warmup' : 'new',
          slotNumber: idx + 1,
          variant: 'normal' as const,
        })),
        newPoint: point,
        isFirstRun: false,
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
    (
      base: UserProfile,
      senpaiId: string,
      delta: number,
      opts?: { forceUnlockFirst?: boolean; suppressToast?: boolean }
    ): { profile: UserProfile; newlyUnlocked: GalleryUnlock[] } => {
      if (delta === 0 && !opts?.forceUnlockFirst) {
        return { profile: base, newlyUnlocked: [] };
      }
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
      const newlyUnlockedGalleries: GalleryUnlock[] = [];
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
            newlyUnlockedGalleries.push(u.gallery);
          }
        }
        // 開局見相保底：全新玩家第一次答啱必解鎖第一張相
        if (
          opts?.forceUnlockFirst &&
          newlyUnlockedGalleries.length === 0 &&
          s.unlockables &&
          s.unlockables.length > 0
        ) {
          const firstUnlock = s.unlockables[0];
          if (!unlockedGalleryIds.includes(firstUnlock.gallery.id)) {
            unlockedGalleryIds.push(firstUnlock.gallery.id);
            const hasNote = Boolean(firstUnlock.cheatSheetId);
            if (firstUnlock.cheatSheetId && !unlockedCheatSheetIds.includes(firstUnlock.cheatSheetId)) {
              unlockedCheatSheetIds.push(firstUnlock.cheatSheetId);
            }
            newlyUnlocked.push({ title: firstUnlock.gallery.title, hasNote });
            newlyUnlockedGalleries.push(firstUnlock.gallery);
          }
        }
        if (newlyUnlocked.length > 0 && !opts?.suppressToast) {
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
        profile: {
          ...base,
          senpaiProgress: {
            ...base.senpaiProgress,
            [senpaiId]: { affection, level: newLevel, unlockedGalleryIds, unlockedCheatSheetIds },
          },
        },
        newlyUnlocked: newlyUnlockedGalleries,
      };
    },
    [pushToast]
  );

  /** 完局結算：小 Boss 解鎖下一級／普通回合進度更新＋首局 2 相 2 券＋10% 神秘學姐 */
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
      }

      // 五級階梯結算：小 Boss 檢核解鎖下一級；普通／變式回合遞增洗牌輪數
      let bossPassed: boolean | undefined;
      let unlockedTier: DifficultyTier | null | undefined;
      let bossReason: string | undefined;
      let bonusAffectionFromBoss = 0;
      let bonusTicketsFromBoss = 0;

      if (activeSess.isBossRound) {
        const evalRes = evaluateBossAndUnlock(
          tierLadderRef.current,
          activeSess.tier,
          correctCount,
          totalCount
        );
        commitTierLadder(evalRes.nextState);
        bossPassed = evalRes.bossPassed;
        unlockedTier = evalRes.unlockedTier;
        bossReason = evalRes.reason;
        if (evalRes.bossPassed) {
          bonusAffectionFromBoss = BOSS_CLEAR_BONUS_AFFECTION;
          bonusTicketsFromBoss = BOSS_CLEAR_BONUS_TICKETS;
          const bossApplied = applyAffection(
            profileRef.current,
            companionSenpai.id,
            bonusAffectionFromBoss,
            { suppressToast: true }
          );
          commitProfile(bossApplied.profile);
          photosEarnedInSessionRef.current += bossApplied.newlyUnlocked.length;
          pushToast(evalRes.reason);
        }
      } else {
        commitTierLadder(advanceVariantRound(tierLadderRef.current, activeSess.tier));
      }

      const curMeta = seriousMetaRef.current;
      const isFirstPack = !curMeta.firstPackGranted && curMeta.dailySessionsCompleted === 0;

      // 首局禮包保底：確保本局至少解鎖 2 張最新生活照，即刻入相冊
      let photosEarned = photosEarnedInSessionRef.current;
      if (isFirstPack) {
        const latestProf = profileRef.current;
        const curComp = getCompanionSenpai(latestProf.selectedSenpaiId, curMeta.revealedSenpais);
        const curProg = latestProf.senpaiProgress[curComp.id] ?? {
          affection: 0,
          level: 1,
          unlockedGalleryIds: [],
          unlockedCheatSheetIds: [],
        };
        const unlockedGalleryIds = [...curProg.unlockedGalleryIds];
        const unlockedCheatSheetIds = [...curProg.unlockedCheatSheetIds];
        let bonusAdded = 0;

        for (const u of curComp.unlockables ?? []) {
          if (photosEarned >= FIRST_PACK_MIN_PHOTOS && unlockedGalleryIds.length >= FIRST_PACK_MIN_PHOTOS) {
            break;
          }
          if (!unlockedGalleryIds.includes(u.gallery.id)) {
            unlockedGalleryIds.push(u.gallery.id);
            if (u.cheatSheetId && !unlockedCheatSheetIds.includes(u.cheatSheetId)) {
              unlockedCheatSheetIds.push(u.cheatSheetId);
            }
            photosEarned += 1;
            bonusAdded += 1;
          }
        }

        if (bonusAdded > 0) {
          commitProfile({
            ...latestProf,
            senpaiProgress: {
              ...latestProf.senpaiProgress,
              [curComp.id]: {
                ...curProg,
                unlockedGalleryIds,
                unlockedCheatSheetIds,
              },
            },
          });
        }
        photosEarned = Math.max(FIRST_PACK_MIN_PHOTOS, photosEarned);
      }

      const baseTickets = calcSessionTickets(correctCount, totalCount, isFirstPack);
      const ticketsEarned = baseTickets + bonusTicketsFromBoss;
      const todayStr = new Date().toISOString().slice(0, 10);

      // 偶發神秘現身：未出現過嘅學姐 10% 機會喺完局後現身（persona 卡＋toast）
      const revealed = rollMysteryReveal(curMeta.revealedSenpais);
      const nextRevealed = revealed
        ? { ...curMeta.revealedSenpais, [revealed.senpai.id]: true }
        : curMeta.revealedSenpais;

      const nextMeta: SeriousMetaState = {
        ...curMeta,
        raffleTickets: curMeta.raffleTickets + ticketsEarned,
        revealedSenpais: nextRevealed,
        dailySessionsCompleted: curMeta.dailySessionsCompleted + 1,
        lastSessionDate: todayStr,
        firstPackGranted: curMeta.firstPackGranted || isFirstPack,
      };
      commitSeriousMeta(nextMeta);

      if (revealed) {
        setMysteryReveal(revealed);
        pushToast(`✨ 神秘學姐 ${revealed.senpai.name} 偶遇現身！已加入伴讀名單`);
      } else if (isFirstPack && !bossPassed) {
        pushToast(`🎁 首局禮包已送出：📸 ${photosEarned} 張最新相 ＋ 🎫 ${ticketsEarned} 張獎券！`);
      }

      setSessionSummary({
        kind: activeSess.kind,
        tier: activeSess.tier,
        isBossRound: activeSess.isBossRound,
        isVariantDrill: activeSess.isVariantDrill,
        bossPassed,
        unlockedTier,
        bossReason,
        milestonesHit: milestonesInSessionRef.current,
        clearedPoint: activeSess.newPoint,
        passedNewPoint,
        reviewCount,
        correctCount,
        totalCount,
        accuracyPct,
        affectionEarned: finalAffection + bonusAffectionFromBoss,
        ticketsEarned,
        photosEarned,
        isFirstPack,
      });
    },
    [markPointCompleted, pushToast, commitProfile, commitSeriousMeta, commitTierLadder, applyAffection, companionSenpai.id]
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
    (optionId: string, opts?: { forcedTimeout?: boolean }) => {
      if (!currentItem || !currentQ || feedback || sessionSummary || spamLock || firstPhotoToast) return;
      const rawTimeSec = (performance.now() - qStartRef.current) / 1000;
      const timeSpentSec = opts?.forcedTimeout ? FLASH_DURATION_SEC + 0.5 : rawTimeSec;
      const nodeId = currentItem.point.id;
      const latestProfile = profileRef.current;
      const nodeState = latestProfile.knowledgeStates[nodeId] ?? createInitialKnowledgeState(nodeId);
      const isDoubleReview =
        Boolean(currentItem.doubleAffection) ||
        currentItem.role === 'due_review' ||
        (nodeState.srs.repetitions > 0 && nodeState.srs.nextReviewAt <= Date.now());

      // 原封不動經由 engine.ts processAnswer 結算 SM-2 與熟練度
      const result = processAnswer(nodeState, {
        question: currentQ,
        selectedOptionId: optionId,
        timeSpentSec,
        usedHint,
        isSrsSurpriseCheck: isDoubleReview,
      });

      // 五級階梯作答紀錄 ＋ 每完成 3 題正回饋節奏（學姐反應／進度推進／小獎勵）
      let milestoneTriggered = false;
      let milestoneCount = 0;
      if (result.grade !== 'SPAM') {
        const tierRes = recordTierAnswer(
          tierLadderRef.current,
          currentQ.tier,
          currentQ.qId,
          result.isCorrect,
          Boolean(session?.isBossRound || currentQ.isBoss)
        );
        commitTierLadder(tierRes.nextState);
        milestoneTriggered = tierRes.milestoneTriggered;
        milestoneCount = tierRes.milestoneCount;
        if (milestoneTriggered) {
          milestonesInSessionRef.current += 1;
        }
      }

      // UI 層前期好感加倍 + 節奏／3 題正回饋里程碑額外獎勵
      const curMeta = seriousMetaRef.current;
      const boost = applyEarlyAffectionBoost(
        result.affectionDelta,
        result.isCorrect,
        curMeta.earlyCorrectCount
      );

      let extraBonus = 0;
      let bonusLabel: string | undefined;
      if (milestoneTriggered) {
        extraBonus += MILESTONE_BONUS_AFFECTION;
        bonusLabel = `🎉 3題里程碑 +${MILESTONE_BONUS_AFFECTION}♥ +${MILESTONE_BONUS_TICKETS}🎫`;
      }
      if (result.isCorrect) {
        if (currentItem.variant === 'flash') {
          extraBonus += FLASH_BONUS_AFFECTION;
          bonusLabel = bonusLabel ?? `⚡ 快閃 +${FLASH_BONUS_AFFECTION}♥`;
        } else if (currentItem.variant === 'debate') {
          extraBonus += DEBATE_BONUS_AFFECTION;
          bonusLabel = bonusLabel ?? `⚔️ 站隊 +${DEBATE_BONUS_AFFECTION}♥`;
        } else if (currentItem.slotKind === 'boss') {
          bonusLabel = bonusLabel ?? '👑 Boss 雙倍♥';
        } else if (currentItem.slotKind === 'new_spark' && currentItem.q3Spark?.bonusAffection) {
          extraBonus += currentItem.q3Spark.bonusAffection;
          bonusLabel = bonusLabel ?? `🔥 Combo +${currentItem.q3Spark.bonusAffection}♥`;
        } else if (currentItem.doubleAffection) {
          bonusLabel = bonusLabel ?? '💕 重溫雙倍♥';
        }
      }

      const effectiveDelta = boost.effectiveDelta + extraBonus;

      const nextCorrectList =
        result.isCorrect && !correctQIds.includes(currentQ.qId)
          ? [...correctQIds, currentQ.qId]
          : correctQIds;
      setCorrectQIds(nextCorrectList);

      const addedAffection = Math.max(0, effectiveDelta);
      const nextSessionAffection = sessionAffection + addedAffection;
      setSessionAffection(nextSessionAffection);

      const hadAnyUnlockedBefore = Object.values(latestProfile.senpaiProgress).some(
        p => p.unlockedGalleryIds.length > 0
      );
      const shouldCelebrateFirstPhoto =
        result.isCorrect && !hadAnyUnlockedBefore && !curMeta.firstPhotoCelebrated;

      let nextProfile: UserProfile = {
        ...latestProfile,
        comboCount: result.isCorrect ? latestProfile.comboCount + 1 : 0,
        totalAnswered: latestProfile.totalAnswered + 1,
        knowledgeStates: { ...latestProfile.knowledgeStates, [nodeId]: result.updatedState },
      };
      const applied = applyAffection(nextProfile, companionSenpai.id, effectiveDelta, {
        forceUnlockFirst: shouldCelebrateFirstPhoto,
        suppressToast: shouldCelebrateFirstPhoto,
      });
      nextProfile = applied.profile;
      commitProfile(nextProfile);

      if (milestoneTriggered) {
        questionsSinceBeatRef.current = 0;
        pushToast(
          `🎉 完成第 ${milestoneCount * 3} 題里程碑！+${MILESTONE_BONUS_AFFECTION}♥ ＋ 🎫×${MILESTONE_BONUS_TICKETS}`
        );
      } else if (applied.newlyUnlocked.length > 0) {
        photosEarnedInSessionRef.current += applied.newlyUnlocked.length;
        questionsSinceBeatRef.current = 0;
      } else {
        questionsSinceBeatRef.current += 1;
        // 確保每 2–3 題觸發一次學姐變臉或解相 toast
        if (questionsSinceBeatRef.current >= 2 && result.grade !== 'SPAM') {
          questionsSinceBeatRef.current = 0;
          if (result.isCorrect) {
            pushToast(`😄 ${stageSenpai.name} 表情變化：對你刮目相看！`);
          } else {
            pushToast(`😤 ${stageSenpai.name} 皺眉提點：記實呢個伏位呀！`);
          }
        }
      }
      if (milestoneTriggered && applied.newlyUnlocked.length > 0) {
        photosEarnedInSessionRef.current += applied.newlyUnlocked.length;
      }

      if (result.isCorrect || milestoneTriggered) {
        const triggeredFirstCelebration = shouldCelebrateFirstPhoto && applied.newlyUnlocked.length > 0;
        commitSeriousMeta({
          ...curMeta,
          raffleTickets: curMeta.raffleTickets + (milestoneTriggered ? MILESTONE_BONUS_TICKETS : 0),
          earlyCorrectCount: result.isCorrect ? boost.nextCorrectCount : curMeta.earlyCorrectCount,
          firstPhotoCelebrated: curMeta.firstPhotoCelebrated || triggeredFirstCelebration,
        });
      }

      if (effectiveDelta !== 0) {
        const id = ++floatSeq.current;
        setFloatText({ id, delta: effectiveDelta, boosted: boost.boosted, tag: bonusLabel });
        window.setTimeout(() => setFloatText(f => (f?.id === id ? null : f)), 1400);
      }

      const selectedOpt = currentQ.options.find(o => o.id === optionId);

      if (result.isCorrect) {
        // 雙學姐爭拗撐啱：兩邊都有台詞反應（+3♥）
        let debateReactions: DebateReactionPair | undefined;
        let line = getAnySenpaiDialogue(stageSenpai.id, result);
        let mood: SenpaiMood = result.senpaiMood;

        if (currentItem.variant === 'debate' && currentItem.debate) {
          const d = currentItem.debate;
          const sA = findSenpaiById(d.senpaiA.senpaiId);
          const sB = findSenpaiById(d.senpaiB.senpaiId);
          debateReactions = {
            nameA: sA?.name ?? '學姐 A',
            lineA: d.senpaiA.supportCorrectLine,
            moodA: d.winner === 'A' ? 'AMAZED_COMBO' : 'TEASING_TRAP',
            nameB: sB?.name ?? '學姐 B',
            lineB: d.senpaiB.supportCorrectLine,
            moodB: d.winner === 'B' ? 'AMAZED_COMBO' : 'TEASING_TRAP',
          };
          line = d.winner === 'A' ? d.senpaiA.supportCorrectLine : d.senpaiB.supportCorrectLine;
          mood = 'AMAZED_COMBO';
        } else if (currentItem.variant === 'spot_error' && currentItem.spotError) {
          line = currentItem.spotError.correctReaction;
          mood = 'AMAZED_COMBO';
        } else if (currentItem.variant === 'flash') {
          mood = 'AMAZED_COMBO';
          line = `⚡ 8 秒內秒穿！額外 +${FLASH_BONUS_AFFECTION}♥！`;
        } else if (milestoneTriggered) {
          mood = 'AMAZED_COMBO';
          line = getMilestoneReactionLine(stageSenpai.id, milestoneCount);
        } else if (currentItem.slotKind === 'warmup' && timeSpentSec <= WARMUP_TARGET_SEC) {
          mood = 'AMAZED_COMBO';
        }

        setFeedback({
          mood,
          line,
          isCorrect: true,
          result,
          selectedId: optionId,
          debateReactions,
          bonusLabel,
        });

        // 開局見相：全新玩家第一次答啱 → 立即彈出全屏儀式感 toast「📸 解鎖第一張相！」
        if (shouldCelebrateFirstPhoto && applied.newlyUnlocked.length > 0) {
          pendingAfterFirstPhotoRef.current = {
            result,
            nextCorrectList,
            nextSessionAffection,
          };
          setFirstPhotoToast({
            senpaiName: companionSenpai.name,
            accentColor: companionSenpai.themeColor ?? '#F59E0B',
            photo: applied.newlyUnlocked[0],
            affectionDelta: effectiveDelta,
            boosted: boost.boosted,
            extraUnlockedCount: Math.max(0, applied.newlyUnlocked.length - 1),
          });
        } else {
          const delayMs = debateReactions ? 2200 : 1100;
          feedbackTimer.current = window.setTimeout(() => {
            advanceAfterFeedback(result, nextCorrectList, nextSessionAffection);
          }, delayMs);
        }
      } else if (result.grade === 'SPAM') {
        const line = '太快亂撳啦，睇真題目先出手！';
        setFeedback({
          mood: result.senpaiMood,
          line,
          isCorrect: false,
          result,
          selectedId: optionId,
        });
        feedbackTimer.current = window.setTimeout(() => {
          advanceAfterFeedback(result, nextCorrectList, nextSessionAffection);
        }, 1200);
      } else {
        // 答錯：照 trapTag 出吐槽一句（嚴格 ≤18 字）+ 學姐解伏 conceptNote
        const roastLine = opts?.forcedTimeout
          ? '快閃超時！一眼捉實伏位呀！'
          : getTrapRoastLine(
              result.triggeredTrapTag ?? selectedOpt?.trapTag,
              stageSenpai.id,
              selectedOpt?.roast,
              latestProfile.totalAnswered + qIdx
            );
        const conceptNote = getConceptNoteForQuestion(currentQ, nodeId);
        const conceptLead = getConceptNoteLead(stageSenpai.id);
        const correctOpt = currentQ.options.find(o => o.isCorrect);
        setFeedback({
          mood: result.senpaiMood,
          line: roastLine,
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
      firstPhotoToast,
      usedHint,
      correctQIds,
      sessionAffection,
      companionSenpai.id,
      companionSenpai.name,
      companionSenpai.themeColor,
      stageSenpai.id,
      stageSenpai.name,
      qIdx,
      applyAffection,
      commitProfile,
      commitSeriousMeta,
      commitTierLadder,
      advanceAfterFeedback,
      pushToast,
      session?.isBossRound,
    ]
  );

  // 8 秒快閃倒計時器（歸零自動結算超時）
  useEffect(() => {
    if (
      screen !== 'study' ||
      currentItem?.variant !== 'flash' ||
      !currentQ ||
      feedback ||
      sessionSummary ||
      firstPhotoToast ||
      canteenOpen
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setFlashLeftMs(prev => {
        const next = Math.max(0, prev - 100);
        if (next === 0 && !flashTimedOutRef.current) {
          flashTimedOutRef.current = true;
          const wrongOpt = currentQ.options.find(o => !o.isCorrect);
          if (wrongOpt) {
            window.setTimeout(() => onAnswer(wrongOpt.id, { forcedTimeout: true }), 0);
          }
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [screen, currentItem?.variant, currentQ, feedback, sessionSummary, firstPhotoToast, canteenOpen, onAnswer]);

  const dismissFirstPhotoToast = useCallback(() => {
    setFirstPhotoToast(null);
    const pending = pendingAfterFirstPhotoRef.current;
    pendingAfterFirstPhotoRef.current = null;
    if (pending) {
      qStartRef.current = performance.now();
      advanceAfterFeedback(pending.result, pending.nextCorrectList, pending.nextSessionAffection);
    }
  }, [advanceAfterFeedback]);

  const continueAfterFeedback = useCallback(() => {
    if (!feedback) return;
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    advanceAfterFeedback(feedback.result, correctQIds, sessionAffection);
  }, [feedback, advanceAfterFeedback, correctQIds, sessionAffection]);

  // 🏪 學姐小賣部購買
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
    if (window.confirm('確定重設所有學習進度、五級解鎖紀錄、好感度、獎券與打勾紀錄？')) {
      saveUserProfile(createDefaultProfile([DEFAULT_POINT_ID]));
      saveCompletedPoints([]);
      saveSeriousMeta(createDefaultSeriousMeta());
      saveTierLadderState(createDefaultTierLadderState());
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

  const slotBadge = (() => {
    if (!currentItem) return { text: '概念題', cls: 'bg-white/15 text-[#FAF4E8]' };
    const tCfg = TIER_CONFIGS[currentItem.question.tier];
    if (currentItem.slotKind === 'boss') {
      return { text: `👑 ${tCfg.code} 小 Boss`, cls: 'bg-rose-500 text-white double-heart-pulse' };
    }
    if (currentItem.variant === 'flash') {
      return { text: '⚡ 8秒快閃', cls: 'bg-amber-400 text-[#18161F]' };
    }
    if (currentItem.variant === 'debate') {
      return { text: '⚔️ 雙姐爭拗', cls: 'bg-fuchsia-500 text-white' };
    }
    if (currentItem.variant === 'spot_error') {
      return { text: '🔍 反轉捉錯', cls: 'bg-cyan-400 text-[#14121A]' };
    }
    if (session?.isVariantDrill) {
      return { text: `🔄 ${tCfg.code} 變式鞏固`, cls: 'bg-sky-400 text-[#0B172A]' };
    }
    if (currentItem.slotKind === 'warmup') {
      return { text: `${tCfg.badge} ${tCfg.shortName}`, cls: 'bg-emerald-400/90 text-[#052E16]' };
    }
    if (currentItem.slotKind === 'new_spark') {
      return { text: `🎉 ${tCfg.code} 第3題獎勵`, cls: 'bg-amber-400 text-[#18161F]' };
    }
    return { text: `${tCfg.badge} ${tCfg.shortName}`, cls: 'bg-amber-400/90 text-[#18161F]' };
  })();

  const stageDialogueLine = useMemo(() => {
    if (feedback?.line) return feedback.line;
    if (currentItem?.slotKind === 'boss') {
      const tCfg = TIER_CONFIGS[currentItem.question.tier];
      return `👑 ${tCfg.code} 小 Boss 綜合關卡！穩陣答啱即刻解鎖下一級～`;
    }
    if (currentItem?.slotKind === 'new_spark' && currentItem.q3Spark) {
      return currentItem.q3Spark.line;
    }
    if (currentItem?.slotKind === 'finale' && currentItem.finaleWhisper) {
      return currentItem.finaleWhisper;
    }
    if (currentItem?.variant === 'flash') {
      return `⚡ 8 秒快閃 2 選！答啱額外 +${FLASH_BONUS_AFFECTION}♥！`;
    }
    if (currentItem?.variant === 'spot_error') {
      return `我示範緊呢題，你睇唔睇到邊步悄悄寫錯？`;
    }
    if (currentItem?.question.tier === 0) {
      return `熱身輕鬆答！呢題超直接，答啱即刻推進進度條～`;
    }
    if (currentItem?.question.tier === 1) {
      return `基礎級每題都幫你開定提示，穩穩拿下佢！`;
    }
    return getAnySenpaiDialogue(stageSenpai.id);
  }, [feedback?.line, currentItem, stageSenpai.id]);

  const options = currentQ?.options ?? [];
  // 長選項（語譯／篇章理解 >12 字）自動轉 1x4 單欄，避免撐爆 2x2
  const hasLongOption = options.some(o => (o.text?.length ?? 0) > 12);
  const optionsGridCls = hasLongOption
    ? 'grid-cols-1 gap-1.5'
    : options.length === 2
      ? 'grid-cols-2 gap-2'
      : options.length === 3
        ? 'grid-cols-1 gap-1.5'
        : 'grid-cols-2 gap-1.5';
  const affectionPct = nextTh ? Math.min(100, (progress.affection / nextTh.minAffection) * 100) : 100;
  const showWrongNotePanel = Boolean(feedback && !feedback.isCorrect && feedback.conceptNote);
  const isLastQuestion = Boolean(session && qIdx + 1 >= session.items.length);
  const isNightStudy = screen === 'study';
  const hideNavForFirstRun = Boolean(isNightStudy && session?.isFirstRun && !sessionSummary);
  const nextPhotoHook = useMemo(
    () => getNextPhotoHook(companionSenpai, progress),
    [companionSenpai, progress]
  );

  // 雙學姐爭拗雙方資料
  const debateInfo = useMemo(() => {
    if (currentItem?.variant !== 'debate' || !currentItem.debate) return null;
    const d = currentItem.debate;
    const senpaiA = findSenpaiById(d.senpaiA.senpaiId) ?? companionSenpai;
    const senpaiB = findSenpaiById(d.senpaiB.senpaiId) ?? roster[1] ?? companionSenpai;
    return { d, senpaiA, senpaiB };
  }, [currentItem, companionSenpai]);

  const flashPct = Math.max(0, Math.min(100, (flashLeftMs / (FLASH_DURATION_SEC * 1000)) * 100));
  const flashDanger = flashLeftMs <= 3000;

  return (
    <div
      data-testid={isNightStudy ? 'night-study-stage' : 'app-root'}
      className={`relative mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden ${
        isNightStudy ? 'night-study-root bg-[#14121A] text-[#F8F4EC]' : 'bg-[#FDF8F3] text-gray-900'
      } ${feedback?.isCorrect && !canteenOpen && !firstPhotoToast ? 'cursor-pointer' : ''}`}
      onClick={feedback?.isCorrect && !canteenOpen && !firstPhotoToast ? continueAfterFeedback : undefined}
    >
      {/* 夜書房景深暖光斑（零 CSS blur） */}
      {isNightStudy && (
        <div className="desk-bokeh-layer" aria-hidden="true">
          <div className="desk-bokeh-orb desk-bokeh-orb--1" />
          <div className="desk-bokeh-orb desk-bokeh-orb--2" />
          <div className="desk-bokeh-orb desk-bokeh-orb--3" />
        </div>
      )}

      {/* Toasts（貼實頂部狀態列下緣單行輕量提示，不遮選項亦不擋五官） */}
      <div className="pointer-events-none absolute inset-x-0 top-11 z-40 flex flex-col items-center px-3">
        {toasts.map(t => (
          <div
            key={t.id}
            data-testid="app-toast"
            className="toast-enter max-w-full truncate rounded-full border border-[#FFB85C]/35 bg-[#1B1726]/92 px-3 py-0.5 text-center text-[10.5px] font-bold leading-tight text-[#FAF4E8] shadow-lg"
          >
            {t.text}
          </div>
        ))}
      </div>

      {/* ============ 首頁：五級漸進主畫面 ============ */}
      {screen === 'home' && (
        <section className="min-h-0 flex-1 overflow-hidden">
          <DailyHomeScreen
            senpai={companionSenpai}
            level={level}
            affection={progress.affection}
            tickets={seriousMeta.raffleTickets}
            tierState={tierLadder}
            canteenLine={canteenReaction ? `${canteenReaction.emoji} ${canteenReaction.line}` : null}
            onStartTierRound={startTierRound}
            onSelectTier={onSelectTier}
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
            highestUnlockedTier={tierLadder.highestUnlockedTier}
            knowledgeStates={profile.knowledgeStates}
            onSelectPoint={startPointPractice}
          />
        </section>
      )}

      {/* ============ 夜書房抽問答題舞台 ============ */}
      {screen === 'study' && session && (
        <>
          {/* 頂部毛玻璃狀態列（44px 固定高度） */}
          <header className="night-top-hud relative z-20 flex h-11 shrink-0 items-center gap-1.5 px-3">
            {session.isFirstRun && !sessionSummary ? (
              <span
                data-testid="first-run-night-badge"
                className="shrink-0 rounded-full border border-[#FFB85C]/40 bg-[#FFB85C]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#FFD79A]"
              >
                🌙 夜書房
              </span>
            ) : (
              <button
                type="button"
                data-testid="study-back-home"
                onClick={() => {
                  if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
                  setFeedback(null);
                  setSessionSummary(null);
                  setScreen(session.kind === 'daily' ? 'home' : 'map');
                }}
                className="shrink-0 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-[#FAF4E8]"
              >
                ← {session.kind === 'daily' ? '首頁' : '知識圖'}
              </button>
            )}

            <div className="mx-0.5 flex min-w-0 flex-1 flex-col items-center leading-tight">
              <span className="max-w-full truncate text-[10.5px] font-extrabold text-[#FAF4E8]/90">
                {TIER_CONFIGS[session.tier].badge} {TIER_CONFIGS[session.tier].shortName} · 進度 {activeTierInfo.progressDone}/{activeTierInfo.progressGoal}
              </span>
              <div className="mt-0.5 flex items-center gap-1">
                <span
                  data-testid="quiz-progress-pill"
                  className="rounded-full bg-[#FFB85C]/20 px-1.5 py-0.2 text-[9.5px] font-extrabold text-[#FFD79A]"
                >
                  {session.isBossRound ? 'Boss ' : '第 '}
                  {Math.min(qIdx + 1, session.items.length)}/{session.items.length}
                  {session.isBossRound ? '' : ' 題'}
                </span>
                <span
                  data-testid="slot-beat-badge"
                  className={`rounded-full px-1.5 py-0.2 text-[9.5px] font-extrabold ${slotBadge.cls}`}
                >
                  {slotBadge.text}
                </span>
                {profile.comboCount >= 2 && (
                  <span className="rounded-full bg-orange-500/25 px-1.5 py-0.2 text-[9px] font-bold text-orange-300">
                    🔥{profile.comboCount}
                  </span>
                )}
              </div>
            </div>

            <div className="flex w-[68px] shrink-0 flex-col items-end leading-tight">
              <span className="text-[10px] font-bold text-rose-300">
                Lv.{level} · {progress.affection}♥
              </span>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-400 to-amber-300 transition-all"
                  style={{ width: `${affectionPct}%` }}
                />
              </div>
            </div>
          </header>

          {/* 主答題區（剩餘 100dvh 空間，保證 390×844 與 375×667 零捲動） */}
          <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* 學姐舞台（單人立繪 OR 雙學姐爭拗對峙） */}
            <section
              data-testid={
                currentItem?.variant === 'debate'
                  ? 'variant-debate'
                  : currentItem?.variant === 'flash'
                    ? 'variant-flash'
                    : currentItem?.variant === 'spot_error'
                      ? 'variant-spot-error'
                      : 'stage-normal'
              }
              className="relative min-h-[126px] flex-1 overflow-hidden"
            >
              {debateInfo ? (
                /* ⚔️ 雙學姐爭拗站隊舞台（左右分鏡，零新圖） */
                <div className="relative grid h-full w-full grid-cols-2 gap-0.5 bg-[#14121A]">
                  <div className="relative h-full overflow-hidden">
                    {renderSenpaiSprite(
                      debateInfo.senpaiA,
                      feedback?.debateReactions?.moodA ?? 'TEASING_TRAP',
                      true
                    )}
                    <div className="stage-vignette pointer-events-none absolute inset-0" />
                    <span
                      className="absolute left-2 top-1.5 z-10 rounded-full px-2 py-0.5 text-[9.5px] font-black text-[#14121A] shadow"
                      style={{ backgroundColor: debateInfo.senpaiA.themeColor ?? '#FFB85C' }}
                    >
                      A · {debateInfo.senpaiA.name}
                    </span>
                    <div className="im-bubble absolute inset-x-1.5 bottom-1.5 z-10 rounded-xl px-2 py-1 text-[10px] font-semibold leading-tight text-[#FAF4E8]">
                      <MathText text={debateInfo.d.senpaiA.claim} />
                    </div>
                  </div>
                  <div className="relative h-full overflow-hidden">
                    {renderSenpaiSprite(
                      debateInfo.senpaiB,
                      feedback?.debateReactions?.moodB ?? 'AMAZED_COMBO',
                      true
                    )}
                    <div className="stage-vignette pointer-events-none absolute inset-0" />
                    <span
                      className="absolute right-2 top-1.5 z-10 rounded-full px-2 py-0.5 text-[9.5px] font-black text-[#14121A] shadow"
                      style={{ backgroundColor: debateInfo.senpaiB.themeColor ?? '#38BDF8' }}
                    >
                      B · {debateInfo.senpaiB.name}
                    </span>
                    <div className="im-bubble absolute inset-x-1.5 bottom-1.5 z-10 rounded-xl px-2 py-1 text-[10px] font-semibold leading-tight text-[#FAF4E8]">
                      <MathText text={debateInfo.d.senpaiB.claim} />
                    </div>
                  </div>
                  <span className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#FFB85C] bg-[#14121A]/90 px-2 py-0.5 text-[11px] font-black text-[#FFB85C] shadow-lg">
                    VS
                  </span>
                </div>
              ) : (
                /* 單人夜書房舞台 */
                <>
                  {renderSenpaiSprite(stageSenpai, currentMood, true)}
                  <div className="stage-warm-lamp pointer-events-none absolute inset-0" />
                  <div className="stage-vignette pointer-events-none absolute inset-0" />

                  {/* 舞台學姐名牌 */}
                  <div className="absolute left-3 top-1.5 z-10 flex items-center gap-1 rounded-full border border-white/15 bg-[#14121A]/75 px-2 py-0.5 text-[10px] font-extrabold text-[#FAF4E8]">
                    <span>{featuredSenpai ? '💬 出題' : '🌙 伴讀'}</span>
                    <span style={{ color: stageSenpai.themeColor ?? '#FFB85C' }}>
                      {stageSenpai.name}
                    </span>
                  </div>

                  {/* 右上徽章：重溫雙倍♥ / Q3 爆點 / 新手×2 */}
                  <div className="absolute right-3 top-1.5 z-10 flex items-center gap-1">
                    {currentItem?.doubleAffection && (
                      <span
                        data-testid="double-heart-badge"
                        className="double-heart-pulse rounded-full bg-rose-500 px-2 py-0.5 text-[9.5px] font-black text-white shadow"
                      >
                        💕 雙倍♥
                      </span>
                    )}
                    {currentItem?.slotKind === 'new_spark' && currentItem.q3Spark && (
                      <span
                        data-testid="q3-spark-badge"
                        className="spark-banner-in rounded-full bg-amber-400 px-2 py-0.5 text-[9.5px] font-black text-[#18161F] shadow"
                      >
                        {currentItem.q3Spark.badge}
                      </span>
                    )}
                    {seriousMeta.earlyCorrectCount < EARLY_BOOST_CORRECT_LIMIT &&
                      !currentItem?.doubleAffection &&
                      currentItem?.slotKind !== 'new_spark' && (
                        <span
                          data-testid="early-boost-badge"
                          className="rounded-full bg-amber-500/95 px-2 py-0.5 text-[9.5px] font-black text-[#18161F] shadow"
                        >
                          ⚡ 新手+{EARLY_BOOST_BONUS}♥ · 剩 {EARLY_BOOST_CORRECT_LIMIT - seriousMeta.earlyCorrectCount}
                        </span>
                      )}
                  </div>

                  {/* IM 私訊風對話氣泡（答錯顯示 ≤18 字 trapTag 吐槽） */}
                  <div
                    data-testid="senpai-dialogue-bubble"
                    className={`im-bubble absolute inset-x-3 bottom-1.5 z-10 rounded-2xl px-3 py-1.5 ${
                      feedback?.result.grade === 'SPAM' ? 'spam-jitter' : ''
                    }`}
                  >
                    <p
                      data-testid={feedback && !feedback.isCorrect ? 'wrong-roast-line' : 'stage-dialogue-line'}
                      className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-[#FAF4E8]"
                    >
                      <MathText text={stageDialogueLine} />
                    </p>
                  </div>
                </>
              )}

              {/* 好感度飄字 */}
              {floatText && (
                <span
                  key={floatText.id}
                  className={`affection-float pointer-events-none absolute right-4 top-8 z-30 text-sm font-black drop-shadow ${
                    floatText.delta > 0 ? 'text-rose-400' : 'text-gray-300'
                  }`}
                >
                  {floatText.delta > 0
                    ? `+${floatText.delta} ♥${floatText.tag ? ` ${floatText.tag}` : floatText.boosted ? ` (+${EARLY_BOOST_BONUS})` : ''}`
                    : `${floatText.delta} ♥`}
                </span>
              )}
            </section>

            {/* 8 秒快閃計時條 */}
            {currentItem?.variant === 'flash' && (
              <div className="shrink-0 px-3 pt-1">
                <div className="flex items-center justify-between text-[10px] font-black">
                  <span className={flashDanger ? 'text-rose-400' : 'text-amber-300'}>
                    ⚡ 8 秒快閃 2 選 · 答啱 +{FLASH_BONUS_AFFECTION}♥
                  </span>
                  <span
                    data-testid="flash-timer"
                    className={`tabular-nums ${flashDanger ? 'text-rose-400' : 'text-[#FAF4E8]'}`}
                  >
                    {(flashLeftMs / 1000).toFixed(1)}s
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full transition-all duration-100 ${
                      flashDanger ? 'rush-gold-track--danger' : 'rush-gold-track'
                    }`}
                    style={{ width: `${flashPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* 試卷米紙題目卡區 */}
            <section className="flex max-h-[36%] min-h-0 shrink-0 flex-col px-3 py-1.5">
              <div className="exam-paper flex min-h-[70px] max-h-full flex-col overflow-hidden rounded-2xl p-2.5">
                <div className="relative z-10 mb-1 flex shrink-0 items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {currentItem?.variant === 'debate' && (
                      <span className="rounded-full bg-fuchsia-100 px-2 py-0.5 text-[10px] font-black text-fuchsia-700">
                        ⚔️ 雙學姐爭拗站隊 · +{DEBATE_BONUS_AFFECTION}♥
                      </span>
                    )}
                    {currentItem?.variant === 'spot_error' && (
                      <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-black text-cyan-800">
                        🔍 反轉捉學姐錯 · 指出邊步錯
                      </span>
                    )}
                    {currentItem?.variant === 'flash' && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-800">
                        ⚡ 快閃 2 選
                      </span>
                    )}
                    {currentItem?.variant === 'normal' && featuredSenpai && (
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
                    {currentItem?.variant === 'normal' && !featuredSenpai && (
                      <span className="text-[10px] font-extrabold text-amber-800">
                        {currentItem?.slotKind === 'warmup' ? '⚡ 10秒暖機題' : '📝 概念快問'}
                      </span>
                    )}
                  </div>
                  {currentQ?.hint && !showWrongNotePanel && currentItem?.variant === 'normal' && (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        if (!showHint) setUsedHint(true);
                        setShowHint(v => !v);
                      }}
                      className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-900"
                    >
                      💡 提示
                    </button>
                  )}
                </div>

                {/* 題幹內容（反轉捉錯展示步驟 / 爭拗展示雙反應 / 一般題固形式三段） */}
                <div className="relative z-10 min-h-0 flex-1 overflow-x-auto overflow-y-auto text-[13px] leading-snug text-[#18161F]">
                  {currentQ?.excerpt && (
                    <div
                      data-testid="excerpt-box"
                      className="chi-excerpt mb-1.5 rounded-xl border border-amber-700/25 bg-[#FBF6EC] px-2.5 py-1.5"
                    >
                      <div className="text-[12.5px] leading-relaxed text-[#3A3428]">
                        <MathText text={currentQ.excerpt.text} />
                      </div>
                      {currentQ.excerpt.source && (
                        <div className="mt-0.5 text-right text-[10px] font-semibold text-amber-800/80">
                          —— {currentQ.excerpt.source}
                        </div>
                      )}
                    </div>
                  )}
                  {currentItem?.variant === 'spot_error' && currentItem.spotError ? (
                    <div className="space-y-1">
                      <p className="text-[12.5px] font-extrabold text-[#18161F]">
                        <MathText text={currentItem.spotError.prompt} />
                      </p>
                      <div className="space-y-0.5 rounded-xl bg-amber-950/5 px-2 py-1 text-[11.5px]">
                        {currentItem.spotError.steps.map(st => (
                          <div key={st.id} className="flex items-baseline gap-1.5">
                            <span className="shrink-0 font-black text-amber-800">{st.label}：</span>
                            <span className="min-w-0 font-semibold text-gray-900">
                              <MathText text={st.expr} />
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : currentItem?.variant === 'debate' && debateInfo ? (
                    feedback?.debateReactions ? (
                      <div data-testid="debate-dual-reaction" className="space-y-1 text-[11.5px]">
                        <div className="rounded-lg bg-emerald-100/80 px-2 py-1 font-bold text-emerald-900">
                          {feedback.debateReactions.nameA}：
                          <MathText text={feedback.debateReactions.lineA} />
                        </div>
                        <div className="rounded-lg bg-amber-100/80 px-2 py-1 font-bold text-amber-900">
                          {feedback.debateReactions.nameB}：
                          <MathText text={feedback.debateReactions.lineB} />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-0.5">
                        <p className="text-[13px] font-black text-[#18161F]">
                          議題：<MathText text={debateInfo.d.topic} />
                        </p>
                        <p className="text-[11.5px] font-semibold text-gray-700">
                          兩位學姐講法相反，你撐邊個？（撐啱兩邊都有反應＋{DEBATE_BONUS_AFFECTION}♥）
                        </p>
                      </div>
                    )
                  ) : currentQ?.stemParts ? (
                    <p>
                      <span className="font-black text-amber-800">{currentQ.stemParts.tone}</span>
                      <MathText text={currentQ.stemParts.body} />
                      <span className="font-extrabold text-[#18161F]">
                        <MathText text={currentQ.stemParts.ask} />
                      </span>
                    </p>
                  ) : (
                    <MathText text={currentQ?.stem ?? ''} />
                  )}
                </div>

                {showHint && currentQ?.hint && !showWrongNotePanel && (
                  <div className="relative z-10 mt-1 max-h-12 shrink-0 overflow-y-auto rounded-lg bg-amber-200/50 px-2 py-1 text-[10.5px] leading-snug text-amber-950">
                    💡 <MathText text={currentQ.hint} />
                  </div>
                )}
              </div>
            </section>

            {/* 選項答題區 OR 答錯後「學姐解伏 conceptNote」卡片（原位替換，保證零捲動） */}
            <section className="flex min-h-0 shrink-0 flex-col justify-center px-3 pb-3 pt-1">
              {showWrongNotePanel && feedback ? (
                <div
                  data-testid="concept-note-card"
                  className="flex min-h-0 flex-col justify-between gap-1.5 rounded-2xl border border-[#FFB85C]/55 bg-[#201B2D] p-2.5 text-[#FAF4E8] shadow-lg"
                >
                  <div className="min-h-0 space-y-1 overflow-y-auto">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#FFB85C] px-2 py-0.5 text-[10px] font-black text-[#18161F]">
                        💡 {feedback.conceptLead}
                      </span>
                      {feedback.correctOptionId && (
                        <span className="text-[10.5px] font-extrabold text-emerald-300">
                          ✅ 正解：{feedback.correctOptionId}
                        </span>
                      )}
                    </div>
                    {feedback.correctOptionText && (
                      <div className="rounded-xl bg-emerald-500/15 px-2.5 py-1 text-[11.5px] font-bold leading-snug text-emerald-200">
                        <MathText text={feedback.correctOptionText} />
                      </div>
                    )}
                    <p className="text-[11.5px] font-medium leading-snug text-[#FAF4E8]/90">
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
                    className="w-full shrink-0 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#FFB85C] py-2 text-xs font-black text-[#18161F] shadow active:scale-[0.98]"
                  >
                    {isLastQuestion ? '明白，睇今日結算 →' : '明白，下一題 →'}
                  </button>
                </div>
              ) : (
                <>
                  <div className={`grid ${optionsGridCls}`}>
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
                          className={`paper-option flex min-h-[42px] max-h-[72px] items-center justify-start gap-2 rounded-xl px-2.5 py-1.5 text-left text-[13px] font-bold leading-tight ${
                            revealCorrect
                              ? o.isCorrect
                                ? 'paper-option--highlight border-emerald-500 ring-1 ring-emerald-400'
                                : 'paper-option--wrong border-rose-400'
                              : ''
                          } ${spamLock ? 'opacity-50' : ''}`}
                        >
                          <span className="relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#18161F]/10 text-[10.5px] font-black text-[#18161F]">
                            {o.id}
                          </span>
                          <span className="relative z-10 min-w-0 flex-1 line-clamp-2">
                            <MathText text={o.text} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {spamLock && (
                    <p className="mt-1 shrink-0 text-center text-[10.5px] font-bold text-rose-400">
                      ⏳ 亂撳鎖定中…學姐監場 1.5 秒
                    </p>
                  )}
                </>
              )}
            </section>

            {/* ============ 完局結算卡（漸進進度條＋3題正回饋里程碑＋小 Boss 解鎖判定） ============ */}
            {sessionSummary && (() => {
              const summaryTierInfo = getTierProgressInfo(tierLadder, tierLadder.currentTier);
              const playedCfg = TIER_CONFIGS[sessionSummary.tier];
              const nextBtnText = sessionSummary.unlockedTier !== undefined && sessionSummary.unlockedTier !== null
                ? `🚀 進入 ${TIER_CONFIGS[sessionSummary.unlockedTier].shortName}`
                : summaryTierInfo.phase === 'boss_ready'
                  ? `👑 挑戰 ${summaryTierInfo.config.code} 小 Boss`
                  : summaryTierInfo.phase === 'variant_drill'
                    ? `🔄 ${summaryTierInfo.config.code} 變式鞏固`
                    : `🔥 繼續 ${summaryTierInfo.config.shortName}`;
              return (
              <div
                data-testid="session-summary-overlay"
                className="absolute inset-0 z-30 flex items-center justify-center bg-[#0B0914]/82 p-3 backdrop-blur-xs"
              >
                <div
                  data-testid="session-summary-card"
                  className="w-full max-w-[344px] rounded-3xl border border-[#FFB85C]/40 bg-[#FAF4E8] p-3.5 text-center text-[#18161F] shadow-2xl"
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span className="text-xl">
                      {sessionSummary.isBossRound
                        ? sessionSummary.bossPassed
                          ? '👑'
                          : '💪'
                        : sessionSummary.correctCount === sessionSummary.totalCount
                          ? '🎉'
                          : '📚'}
                    </span>
                    <h2 className="text-[15px] font-black text-[#18161F]">
                      {sessionSummary.isBossRound
                        ? sessionSummary.bossPassed
                          ? `${playedCfg.code} 小 Boss 擊破！`
                          : `${playedCfg.code} 小 Boss 差少少！`
                        : `${playedCfg.shortName} 回合完成！`}
                    </h2>
                  </div>

                  {/* 小 Boss 解鎖／未達標結果卡 */}
                  {sessionSummary.isBossRound && sessionSummary.bossReason && (
                    <div
                      data-testid="boss-result-banner"
                      className={`mt-2 rounded-xl border px-2.5 py-1.5 text-[11px] font-black shadow-2xs ${
                        sessionSummary.bossPassed
                          ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                          : 'border-amber-400 bg-amber-50 text-amber-900'
                      }`}
                    >
                      {sessionSummary.bossReason}
                    </div>
                  )}

                  {/* 每完成 3 題正回饋里程碑徽章 */}
                  {sessionSummary.milestonesHit > 0 && !sessionSummary.isBossRound && (
                    <div
                      data-testid="milestone-banner"
                      className="mt-2 rounded-xl border border-amber-400 bg-gradient-to-r from-amber-100 via-rose-50 to-amber-100 px-2.5 py-1.5 text-[11px] font-black text-amber-900 shadow-2xs"
                    >
                      🎉 3 題成功感獎勵達成！額外 +{MILESTONE_BONUS_AFFECTION * sessionSummary.milestonesHit}♥ ＋ 🎫×{MILESTONE_BONUS_TICKETS * sessionSummary.milestonesHit}
                    </div>
                  )}

                  {/* 首局必送 2 相＋2 獎券禮包徽章 */}
                  {sessionSummary.isFirstPack && (
                    <div
                      data-testid="first-pack-banner"
                      className="mt-1.5 rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1 text-[10.5px] font-black text-rose-800"
                    >
                      🎁 首局見面禮：📸 {sessionSummary.photosEarned} 張最新私藏相 ＋ 🎫 {sessionSummary.ticketsEarned} 獎券已入袋！
                    </div>
                  )}

                  {/* 本級進度條 ＋ 最近 N 題命中率對照解鎖門檻 */}
                  <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-2.5 py-1.5 text-left">
                    <div className="flex items-center justify-between text-[10px] font-extrabold text-emerald-800">
                      <span>
                        {summaryTierInfo.config.badge} {summaryTierInfo.config.shortName} · 進度 {summaryTierInfo.progressDone}/{summaryTierInfo.progressGoal}
                      </span>
                      <span data-testid="summary-accuracy" className="text-amber-800">
                        本回 {sessionSummary.correctCount}/{sessionSummary.totalCount}（{sessionSummary.accuracyPct}%）
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-emerald-200/80">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${Math.max(8, summaryTierInfo.progressPct)}%` }}
                      />
                    </div>
                    <div className="mt-1 text-[10px] font-bold text-gray-700">
                      🔓 {summaryTierInfo.unlockConditionText}
                    </div>
                  </div>

                  {/* 獎勵 3 格：相片 / 好感度 / 獎券 */}
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    <div className="rounded-xl bg-amber-100/70 px-2 py-1.5">
                      <div className="text-[9.5px] font-bold text-amber-800">獲得相片</div>
                      <div
                        data-testid="summary-photos-earned"
                        className="mt-0.5 text-[13px] font-black text-amber-950"
                      >
                        📸 {sessionSummary.photosEarned} 相
                      </div>
                      <div className="text-[9px] font-semibold text-amber-800/80">已收進圖鑑</div>
                    </div>
                    <div className="rounded-xl bg-rose-100/70 px-2 py-1.5">
                      <div className="text-[9.5px] font-bold text-rose-700">好感度</div>
                      <div className="mt-0.5 text-[13px] font-black text-rose-700">
                        +{sessionSummary.affectionEarned} ♥
                      </div>
                      <div className="text-[9px] font-semibold text-rose-600/80">
                        {companionSenpai.name}
                      </div>
                    </div>
                    <div className="rounded-xl bg-orange-100/75 px-2 py-1.5">
                      <div className="text-[9.5px] font-bold text-orange-800">獎券獎勵</div>
                      <div
                        data-testid="summary-tickets-earned"
                        className="mt-0.5 text-[13px] font-black text-orange-800"
                      >
                        +{sessionSummary.ticketsEarned} 🎫
                      </div>
                      <div className="text-[9px] font-semibold text-orange-800/80">
                        現有 {seriousMeta.raffleTickets} 張
                      </div>
                    </div>
                  </div>

                  {/* 留低鉤：下一張相差 N♥ 進度條 */}
                  <div className="mt-2 space-y-1.5 rounded-xl border border-rose-200/80 bg-white/85 px-2.5 py-2 text-left">
                    {nextPhotoHook ? (
                      <div data-testid="summary-next-photo-hook">
                        <div className="flex items-center justify-between text-[10.5px] font-extrabold text-gray-800">
                          <span>📸 下一張相差 {nextPhotoHook.neededAffection}♥</span>
                          <span className="truncate pl-2 text-[9.5px] font-bold text-rose-500">
                            「{nextPhotoHook.nextTitle}」
                          </span>
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-rose-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-rose-400 via-amber-400 to-rose-500 transition-all"
                            style={{ width: `${nextPhotoHook.progressPct}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div
                        data-testid="summary-next-photo-hook"
                        className="text-[10.5px] font-extrabold text-emerald-700"
                      >
                        🏆 已解鎖 {companionSenpai.name} 全部相片！
                      </div>
                    )}
                  </div>

                  {/* 小賣部剛買完貨嘅搞笑台詞預覽 */}
                  {canteenReaction && (
                    <div
                      data-testid="summary-canteen-reaction"
                      className="mt-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 text-left text-[10.5px] font-semibold leading-snug text-gray-800"
                    >
                      {canteenReaction.emoji} <span className="font-black">{companionSenpai.name}：</span>
                      {canteenReaction.line}
                    </div>
                  )}

                  {/* 操作掣：小賣部 + 下一組／小 Boss + 返回首頁 */}
                  <div className="mt-2.5 flex flex-col gap-1.5">
                    <button
                      type="button"
                      data-testid="settlement-again-btn"
                      onClick={() => startTierRound(tierLadder.currentTier)}
                      className={`w-full rounded-xl py-2.5 text-xs font-black text-white shadow-sm active:scale-[0.98] ${
                        summaryTierInfo.phase === 'boss_ready'
                          ? 'bg-gradient-to-r from-rose-500 to-amber-500'
                          : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                      }`}
                    >
                      {nextBtnText}
                    </button>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        data-testid="settlement-canteen-btn"
                        onClick={() => setCanteenOpen(true)}
                        className="rounded-xl bg-amber-500 py-2 text-xs font-bold text-white shadow-2xs active:scale-[0.98]"
                      >
                        🏪 小賣部（🎫×{seriousMeta.raffleTickets}）
                      </button>
                      <button
                        type="button"
                        data-testid="settlement-home-btn"
                        onClick={() => {
                          setSessionSummary(null);
                          setScreen('home');
                        }}
                        className="rounded-xl border border-gray-300 bg-white py-2 text-xs font-bold text-gray-800 active:scale-[0.98]"
                      >
                        🏠 返回主頁
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              );
            })()}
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
              <CollectionTab
                profile={profile}
                revealedSenpais={seriousMeta.revealedSenpais}
                onToggleStar={onToggleStar}
              />
            </div>
          </div>
        </section>
      )}

      {/* ============ 底部導覽列（新手首局完局前隱藏，完局先開主頁） ============ */}
      {!hideNavForFirstRun && (
        <nav
          className={`flex h-13 shrink-0 items-stretch ${
            isNightStudy ? 'pencil-case-nav' : 'border-t border-gray-200 bg-white'
          }`}
        >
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
                  isNightStudy
                    ? isActive
                      ? 'text-[#FFB85C]'
                      : 'text-[#FAF4E8]/55'
                    : isActive
                      ? 'text-amber-600'
                      : 'text-gray-400'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>
      )}

      {/* 🏪 學姐小賣部 Sheet */}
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

      {/* 📸 開局見相：全新玩家首次答啱全屏儀式感 toast */}
      {firstPhotoToast && (
        <FirstPhotoToast data={firstPhotoToast} onClose={dismissFirstPhotoToast} />
      )}
    </div>
  );
}
