import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MathText from './MathText';
import DailyHomeScreen from './DailyHomeScreen';
import MysteryRevealModal from './MysteryRevealModal';
import GalleryUnlockModal, { type GalleryUnlockModalItem } from './GalleryUnlockModal';
import SenpaisTab from './SenpaisTab';
import CollectionTab from './CollectionTab';
import KnowledgeMapTab from './KnowledgeMapTab';
import {
  IconBolt,
  IconBulb,
  IconCheck,
  IconChevronLeft,
  IconCollection,
  IconCrown,
  IconErrorCircle,
  IconHeart,
  IconMap,
  IconReset,
  IconSenpais,
  IconShop,
  IconToday,
  senpaiAccentOnDark,
  stripUiEmoji,
} from './uiIcons';
import {
  SenpaiCanteenSheet,
  ExamEveLetterModal,
  CANTEEN_GIFT_AFFECTION,
  EXAM_EVE_LETTER_THRESHOLD,
  getCanteenDialogue,
  getUnlockedTitle,
  resolveCanteenExpression,
  type CanteenItem,
  type CanteenPurchaseSnapshot,
} from './SenpaiCanteenSheet';
import {
  processAnswer,
  loadUserProfile,
  saveUserProfile,
  createDefaultProfile,
  createInitialKnowledgeState,
  calculateSenpaiLevel,
  SPAM_THRESHOLD_SEC,
  type UserProfile,
  type EngineResult,
  type SenpaiMood,
} from '../lib/engine';
import {
  roster,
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
  advancePhotoProgress,
  calcSessionTickets,
  CONSECUTIVE_WRONG_COMFORT_STEP,
  createDefaultSeriousMeta,
  DEBATE_BONUS_AFFECTION,
  FLASH_BONUS_AFFECTION,
  FLASH_DURATION_SEC,
  getCompanionSenpai,
  getConceptNoteForQuestion,
  getConceptNoteLead,
  getPhotoProgressPct,
  getTrapRoastLine,
  loadSeriousMeta,
  PHOTO_PITY_LIMIT,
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
  TIER_ALT_UNLOCK_CORRECT,
  TIER_CONFIGS,
  type DifficultyTier,
  type TierLadderState,
} from '../lib/tierLadder';
import {
  createDefaultRewardBagState,
  drawTierReward,
  getAllCollectedGalleryIds,
  loadRewardBagState,
  REWARD_TIER_LABELS,
  saveRewardBagState,
  type RewardBagState,
  type RewardTier,
} from '../lib/rewardBag';
import {
  createDefaultStageRotationState,
  drawStageBatch,
  getCharacterKeyForSenpai,
  getSenpaiHintPrefix,
  getSenpaiShowcasePhoto,
  getSenpaiStageIdleLine,
  loadStageRotationState,
  peekNextStageDraw,
  preloadStageImage,
  saveStageRotationState,
  type StageRotationState,
} from '../lib/stageRotation';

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
  comfortMessage?: string;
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

function renderStageGalleryPortrait(
  senpai: Senpai,
  photoSrc: string,
  characterKey: string,
  mood: SenpaiMood | 'DEFAULT'
) {
  return (
    <img
      data-testid="stage-portrait"
      data-senpai-id={senpai.id}
      data-character={characterKey}
      data-senpai-name={senpai.name}
      data-mood={mood}
      src={photoSrc}
      alt={`${senpai.name} 立繪`}
      loading="eager"
      decoding="async"
      className="stage-portrait-img absolute inset-0 h-full w-full"
      style={{ objectFit: 'cover', objectPosition: '50% 18%' }}
    />
  );
}

export default function App() {
  const [initialBoot] = useState(() => {
    const initProfile = loadUserProfile([DEFAULT_POINT_ID]);
    const initCompleted = loadCompletedPoints();
    const initMeta = loadSeriousMeta();
    const initTierLadder = loadTierLadderState();
    const initRewardBag = loadRewardBagState();
    const initStageRotation = loadStageRotationState();
    return {
      initProfile,
      initCompleted,
      initMeta,
      initTierLadder,
      initRewardBag,
      initStageRotation,
    };
  });

  const [profile, setProfile] = useState<UserProfile>(initialBoot.initProfile);
  const [completedPoints, setCompletedPoints] = useState<string[]>(initialBoot.initCompleted);
  const [seriousMeta, setSeriousMeta] = useState<SeriousMetaState>(initialBoot.initMeta);
  const [tierLadder, setTierLadder] = useState<TierLadderState>(initialBoot.initTierLadder);
  const [rewardBag, setRewardBag] = useState<RewardBagState>(initialBoot.initRewardBag);
  const [stageRotation, setStageRotation] = useState<StageRotationState>(
    initialBoot.initStageRotation
  );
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
  const [canteenPurchase, setCanteenPurchase] = useState<CanteenPurchaseSnapshot | null>(null);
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
  const [unlockQueue, setUnlockQueue] = useState<GalleryUnlockModalItem[]>([]);
  const [unlockBatchTotal, setUnlockBatchTotal] = useState(0);

  const qStartRef = useRef<number>(performance.now());
  const feedbackTimer = useRef<number | null>(null);
  const canteenEmojiTimer = useRef<number | null>(null);
  const canteenLineTimer = useRef<number | null>(null);
  const floatSeq = useRef(0);
  const canteenSeq = useRef(0);
  const canteenPurchaseRef = useRef<CanteenPurchaseSnapshot | null>(null);
  canteenPurchaseRef.current = canteenPurchase;
  const profileRef = useRef<UserProfile>(profile);
  profileRef.current = profile;
  const seriousMetaRef = useRef<SeriousMetaState>(seriousMeta);
  seriousMetaRef.current = seriousMeta;
  const tierLadderRef = useRef<TierLadderState>(tierLadder);
  tierLadderRef.current = tierLadder;
  const rewardBagRef = useRef<RewardBagState>(rewardBag);
  rewardBagRef.current = rewardBag;
  const stageRotationRef = useRef<StageRotationState>(stageRotation);
  stageRotationRef.current = stageRotation;
  const shownDrawSeqsRef = useRef<Set<number>>(new Set());
  const photosEarnedInSessionRef = useRef<number>(0);
  const milestonesInSessionRef = useRef<number>(0);
  const questionsSinceBeatRef = useRef<number>(0);
  const flashTimedOutRef = useRef<boolean>(false);
  const pendingAfterUnlockRef = useRef<{
    result: EngineResult;
    nextCorrectList: string[];
    nextSessionAffection: number;
    preEvaluatedBoss?: {
      bossPassed: boolean;
      unlockedTier: DifficultyTier | null;
      reason: string;
      bonusAffection: number;
      bonusTickets: number;
    };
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

  // 每題由 8 位學姐 Shuffle-Bag 輪流派出出題角色與最新相集立繪（確保圖文聲 100% 同步）
  const featuredSenpai = findSenpaiById(currentItem?.stageSenpaiId ?? currentQ?.senpaiId);
  const stageSenpai = featuredSenpai ?? companionSenpai;
  const stageCharacterKey = useMemo(
    () => currentItem?.stageCharacterKey ?? getCharacterKeyForSenpai(stageSenpai),
    [currentItem?.stageCharacterKey, stageSenpai]
  );
  const stagePhotoSrc = useMemo(
    () => currentItem?.stagePhotoSrc ?? getSenpaiShowcasePhoto(stageSenpai),
    [currentItem?.stagePhotoSrc, stageSenpai]
  );

  const progress = profile.senpaiProgress[companionSenpai.id] ?? {
    affection: 0,
    level: 1,
    unlockedGalleryIds: [],
    unlockedCheatSheetIds: [],
  };
  const level = calculateSenpaiLevel(progress.affection);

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

  // 預載下一題（及跨局下一題）嘅最新相集立繪（new Image + decode），換題零白畫面
  useEffect(() => {
    if (screen === 'study' && session) {
      const curPhoto = session.items[qIdx]?.stagePhotoSrc;
      const nextPhoto = session.items[qIdx + 1]?.stagePhotoSrc;
      const next2Photo = session.items[qIdx + 2]?.stagePhotoSrc;
      if (curPhoto) preloadStageImage(curPhoto);
      if (nextPhoto) preloadStageImage(nextPhoto);
      if (next2Photo) preloadStageImage(next2Photo);
      if (qIdx + 1 >= session.items.length) {
        const peeked = peekNextStageDraw(stageRotation);
        if (peeked) preloadStageImage(peeked.photoSrc);
      }
      return;
    }
    const peeked = peekNextStageDraw(stageRotation);
    if (peeked) preloadStageImage(peeked.photoSrc);
  }, [screen, session, qIdx, stageRotation]);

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

  const commitRewardBag = useCallback((next: RewardBagState) => {
    rewardBagRef.current = next;
    setRewardBag(next);
    saveRewardBagState(next);
  }, []);

  const commitStageRotation = useCallback((next: StageRotationState) => {
    stageRotationRef.current = next;
    setStageRotation(next);
    saveStageRotationState(next);
  }, []);

  /** 為整局題目連續從 8 位角色 Shuffle-Bag 與各角色 gallery2 相集 bag 派出立繪與出題人 */
  const attachStageRotation = useCallback(
    (items: DailyQuizItem[]): DailyQuizItem[] => {
      if (items.length === 0) return items;
      const { draws, nextState } = drawStageBatch(stageRotationRef.current, items.length);
      commitStageRotation(nextState);
      return items.map((item, idx) => {
        const draw = draws[idx];
        if (!draw) return item;
        return {
          ...item,
          stageSenpaiId: draw.senpaiId,
          stageCharacterKey: draw.characterKey,
          stagePhotoSrc: draw.photoSrc,
          question: {
            ...item.question,
            senpaiId: draw.senpaiId,
          },
        };
      });
    },
    [commitStageRotation]
  );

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
      const rotatedItems = attachStageRotation(plan.items);
      photosEarnedInSessionRef.current = 0;
      milestonesInSessionRef.current = 0;
      questionsSinceBeatRef.current = 0;
      setSession({
        kind: 'daily',
        tier: plan.tier,
        isBossRound: plan.isBossRound,
        isVariantDrill: plan.isVariantDrill,
        items: rotatedItems,
        newPoint: rotatedItems[0]?.point ?? null,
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
    [attachStageRotation, pushToast]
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
      const baseItems: DailyQuizItem[] = qs.map((question, idx) => ({
        question,
        point,
        role: 'new' as const,
        slotKind: idx === 0 ? 'warmup' : 'new',
        slotNumber: idx + 1,
        variant: 'normal' as const,
      }));
      const rotatedItems = attachStageRotation(baseItems);
      photosEarnedInSessionRef.current = 0;
      milestonesInSessionRef.current = 0;
      questionsSinceBeatRef.current = 0;
      setSession({
        kind: 'point',
        tier: qs[0].tier,
        isBossRound: false,
        isVariantDrill: false,
        items: rotatedItems,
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
    [attachStageRotation, pushToast]
  );

  /** 僅結算好感度與等級（避免一次過由好感度通脹送出多張相） */
  const applyAffectionOnly = useCallback(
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
      return {
        ...base,
        senpaiProgress: {
          ...base.senpaiProgress,
          [senpaiId]: { ...p, affection, level: newLevel },
        },
      };
    },
    []
  );

  /** 透過分層 Shuffle-Bag 演算法（L0–L4）抽出 1 張寫真獎勵並收進對應學姐圖鑑 */
  const drawAndUnlockTierPhoto = useCallback(
    (
      baseProfile: UserProfile,
      baseBag: RewardBagState,
      tier: RewardTier,
      opts?: { viaPity?: boolean; tierLabel?: string }
    ): {
      profile: UserProfile;
      bagState: RewardBagState;
      modalItem: GalleryUnlockModalItem;
    } => {
      const collectedIds = getAllCollectedGalleryIds(baseProfile);
      const drawn = drawTierReward(baseBag, tier, collectedIds);
      const { item } = drawn;
      const existingProg = baseProfile.senpaiProgress[item.senpaiId] ?? {
        affection: 0,
        level: 1,
        unlockedGalleryIds: [],
        unlockedCheatSheetIds: [],
      };
      const unlockedGalleryIds = existingProg.unlockedGalleryIds.includes(item.id)
        ? existingProg.unlockedGalleryIds
        : [...existingProg.unlockedGalleryIds, item.id];
      const unlockedCheatSheetIds =
        item.cheatSheetId && !existingProg.unlockedCheatSheetIds.includes(item.cheatSheetId)
          ? [...existingProg.unlockedCheatSheetIds, item.cheatSheetId]
          : existingProg.unlockedCheatSheetIds;

      const nextProfile: UserProfile = {
        ...baseProfile,
        senpaiProgress: {
          ...baseProfile.senpaiProgress,
          [item.senpaiId]: {
            ...existingProg,
            unlockedGalleryIds,
            unlockedCheatSheetIds,
          },
        },
      };

      const modalItem: GalleryUnlockModalItem = {
        senpaiId: item.senpaiId,
        senpaiName: item.senpaiName,
        characterKey: item.characterKey,
        photoNumber: item.photoNumber,
        photoCode: item.photoCode,
        photo: item.gallery,
        isRare: item.isRare,
        isNew: drawn.isNew,
        drawSeq: drawn.drawSeq,
        poolTier: tier,
        poolLabel: REWARD_TIER_LABELS[tier].label,
        poolCollected: drawn.poolCollected,
        poolTotal: drawn.poolTotal,
        viaPity: opts?.viaPity,
        tierLabel: opts?.tierLabel,
      };

      return {
        profile: nextProfile,
        bagState: drawn.nextState,
        modalItem,
      };
    },
    []
  );

  /** 將剛抽出嘅寫真獎勵排入即時彈窗隊列（同一 drawSeq 唔重複；多張依序逐張顯示） */
  const enqueueGalleryUnlocks = useCallback(
    (items: GalleryUnlockModalItem[], baseMeta?: SeriousMetaState): SeriousMetaState => {
      const targetMeta = baseMeta ?? seriousMetaRef.current;
      const fresh = items.filter(item => {
        if (shownDrawSeqsRef.current.has(item.drawSeq)) return false;
        shownDrawSeqsRef.current.add(item.drawSeq);
        return true;
      });
      if (fresh.length === 0) return targetMeta;

      setUnlockQueue(prev => {
        const next = [...prev, ...fresh];
        if (prev.length === 0) {
          setUnlockBatchTotal(fresh.length);
        } else {
          setUnlockBatchTotal(b => b + fresh.length);
        }
        return next;
      });

      const mergedIds = Array.from(
        new Set([...targetMeta.shownUnlockGalleryIds, ...fresh.map(i => i.photo.id)])
      );
      return {
        ...targetMeta,
        firstPhotoCelebrated: true,
        shownUnlockGalleryIds: mergedIds,
      };
    },
    []
  );

  /** 完局結算：小 Boss 解鎖下一級／普通回合進度更新＋獎券＋10% 神秘學姐 */
  const finalizeSession = useCallback(
    (
      activeSess: ActiveSession,
      finalCorrectIds: string[],
      finalAffection: number,
      preEvaluatedBoss?: {
        bossPassed: boolean;
        unlockedTier: DifficultyTier | null;
        reason: string;
        bonusAffection: number;
        bonusTickets: number;
      }
    ) => {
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
      let curMeta = seriousMetaRef.current;

      if (activeSess.isBossRound) {
        if (preEvaluatedBoss) {
          bossPassed = preEvaluatedBoss.bossPassed;
          unlockedTier = preEvaluatedBoss.unlockedTier;
          bossReason = preEvaluatedBoss.reason;
          bonusAffectionFromBoss = preEvaluatedBoss.bonusAffection;
          bonusTicketsFromBoss = preEvaluatedBoss.bonusTickets;
        } else {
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
            let nextProf = applyAffectionOnly(
              profileRef.current,
              companionSenpai.id,
              bonusAffectionFromBoss
            );
            const bossDraw = drawAndUnlockTierPhoto(
              nextProf,
              rewardBagRef.current,
              activeSess.tier,
              { tierLabel: `${TIER_CONFIGS[activeSess.tier].code} 小關卡通關` }
            );
            nextProf = bossDraw.profile;
            commitProfile(nextProf);
            commitRewardBag(bossDraw.bagState);
            photosEarnedInSessionRef.current += 1;
            curMeta = enqueueGalleryUnlocks([bossDraw.modalItem], curMeta);
            pushToast(evalRes.reason);
          }
        }
      } else {
        commitTierLadder(advanceVariantRound(tierLadderRef.current, activeSess.tier));
      }

      const isFirstPack = !curMeta.firstPackGranted && curMeta.dailySessionsCompleted === 0;
      const photosEarned = photosEarnedInSessionRef.current;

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
        pushToast(`🎁 首局完成！已送出 🎫 ${ticketsEarned} 張小賣部獎券！`);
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
    [
      markPointCompleted,
      pushToast,
      commitProfile,
      commitRewardBag,
      commitSeriousMeta,
      commitTierLadder,
      applyAffectionOnly,
      drawAndUnlockTierPhoto,
      enqueueGalleryUnlocks,
      companionSenpai.id,
    ]
  );

  const advanceAfterFeedback = useCallback(
    (
      result: EngineResult,
      nextCorrectList: string[],
      nextAffectionTotal: number,
      preEvaluatedBoss?: {
        bossPassed: boolean;
        unlockedTier: DifficultyTier | null;
        reason: string;
        bonusAffection: number;
        bonusTickets: number;
      }
    ) => {
      setFeedback(null);
      if (result.grade === 'SPAM') {
        setSpamLock(true);
        window.setTimeout(() => setSpamLock(false), 1500);
        return;
      }
      if (!session) return;
      const nextIdx = qIdx + 1;
      if (nextIdx >= session.items.length) {
        finalizeSession(session, nextCorrectList, nextAffectionTotal, preEvaluatedBoss);
      } else {
        setQIdx(nextIdx);
      }
    },
    [session, qIdx, finalizeSession]
  );

  const hasActiveUnlockModal = unlockQueue.length > 0;

  const onAnswer = useCallback(
    (optionId: string, opts?: { forcedTimeout?: boolean }) => {
      if (!currentItem || !currentQ || feedback || sessionSummary || spamLock || hasActiveUnlockModal) return;
      const rawTimeSec = (performance.now() - qStartRef.current) / 1000;
      const selectedOpt = currentQ.options.find(o => o.id === optionId);
      // 答錯永唔當作 SPAM 扣愛心或鎖畫面，確保每題答錯都正常推進保底進度
      const timeSpentSec = opts?.forcedTimeout
        ? FLASH_DURATION_SEC + 0.5
        : selectedOpt && !selectedOpt.isCorrect
          ? Math.max(rawTimeSec, SPAM_THRESHOLD_SEC)
          : rawTimeSec;

      const nodeId = currentItem.point.id;
      const latestProfile = profileRef.current;
      const nodeState = latestProfile.knowledgeStates[nodeId] ?? createInitialKnowledgeState(nodeId);
      const isDoubleReview =
        Boolean(currentItem.doubleAffection) ||
        currentItem.role === 'due_review' ||
        (nodeState.srs.repetitions > 0 && nodeState.srs.nextReviewAt <= Date.now());

      // 經由 engine.ts processAnswer 結算 SM-2 與熟練度
      const result = processAnswer(nodeState, {
        question: currentQ,
        selectedOptionId: optionId,
        timeSpentSec,
        usedHint,
        isSrsSurpriseCheck: isDoubleReview,
      });

      // 五級階梯作答紀錄 ＋ 每 3 題正回饋里程碑（僅答啱時派好感，答錯確保愛心數不變） ＋ 累積答對 8 題替代解鎖路徑
      const tierRes = recordTierAnswer(
        tierLadderRef.current,
        currentQ.tier,
        currentQ.qId,
        result.isCorrect,
        Boolean(session?.isBossRound || currentQ.isBoss)
      );
      commitTierLadder(tierRes.nextState);
      const milestoneTriggered = result.isCorrect && tierRes.milestoneTriggered;
      const milestoneCount = tierRes.milestoneCount;
      if (milestoneTriggered) {
        milestonesInSessionRef.current += 1;
      }
      if (tierRes.altUnlockedTier !== null) {
        pushToast(
          `🎉 本級累積答對 ${TIER_ALT_UNLOCK_CORRECT} 題，解鎖 ${TIER_CONFIGS[tierRes.altUnlockedTier].shortName}！`
        );
      }

      // UI 層前期好感加倍 + 節奏／3 題里程碑獎勵（絕不扣愛心）
      const curMeta = seriousMetaRef.current;
      const safeAffectionDelta = Math.max(0, result.affectionDelta);
      const boost = applyEarlyAffectionBoost(
        safeAffectionDelta,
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

      const effectiveDelta = Math.max(0, boost.effectiveDelta + extraBonus);

      const nextCorrectList =
        result.isCorrect && !correctQIds.includes(currentQ.qId)
          ? [...correctQIds, currentQ.qId]
          : correctQIds;
      setCorrectQIds(nextCorrectList);

      const nextSessionAffection = sessionAffection + effectiveDelta;
      setSessionAffection(nextSessionAffection);

      // 寫真進度計算：答啱 +1、答錯 +0.35；滿 3 分或滿 5 題保底必得 1 張圖（唔通脹）
      const progressStep = advancePhotoProgress(
        curMeta.photoProgress,
        curMeta.photoPityCount,
        result.isCorrect
      );

      // 連續答錯安慰：連錯 3 題 → 彈出「唔緊要，學姐陪你」＋送 1 次免費提示，唔扣愛心
      const nextConsecutiveWrong = result.isCorrect ? 0 : curMeta.consecutiveWrong + 1;
      const comfortTriggered =
        !result.isCorrect &&
        nextConsecutiveWrong > 0 &&
        nextConsecutiveWrong % CONSECUTIVE_WRONG_COMFORT_STEP === 0;
      const nextFreeHints = curMeta.freeHints + (comfortTriggered ? 1 : 0);

      let nextProfile: UserProfile = {
        ...latestProfile,
        comboCount: result.isCorrect ? latestProfile.comboCount + 1 : 0,
        totalAnswered: latestProfile.totalAnswered + 1,
        knowledgeStates: { ...latestProfile.knowledgeStates, [nodeId]: result.updatedState },
      };
      nextProfile = applyAffectionOnly(nextProfile, companionSenpai.id, effectiveDelta);

      const unlockBatch: GalleryUnlockModalItem[] = [];
      const activeTier: RewardTier = session?.tier ?? currentQ.tier;
      let nextRewardBag = rewardBagRef.current;

      if (progressStep.earnedPhoto) {
        const photoDraw = drawAndUnlockTierPhoto(nextProfile, nextRewardBag, activeTier, {
          viaPity: progressStep.viaPity,
          tierLabel: REWARD_TIER_LABELS[activeTier].label,
        });
        nextProfile = photoDraw.profile;
        nextRewardBag = photoDraw.bagState;
        photosEarnedInSessionRef.current += 1;
        unlockBatch.push(photoDraw.modalItem);
      }

      // 若為小 Boss 最後一題，即時檢核是否過關：過關再加送 1 張通關寫真（與進度解鎖同步排隊逐張彈出）
      let preEvaluatedBoss:
        | {
            bossPassed: boolean;
            unlockedTier: DifficultyTier | null;
            reason: string;
            bonusAffection: number;
            bonusTickets: number;
          }
        | undefined;

      if (session?.isBossRound && qIdx + 1 >= session.items.length) {
        const evalRes = evaluateBossAndUnlock(
          tierRes.nextState,
          session.tier,
          nextCorrectList.length,
          session.items.length
        );
        commitTierLadder(evalRes.nextState);
        const bonusAffection = evalRes.bossPassed ? BOSS_CLEAR_BONUS_AFFECTION : 0;
        const bonusTickets = evalRes.bossPassed ? BOSS_CLEAR_BONUS_TICKETS : 0;
        preEvaluatedBoss = {
          bossPassed: evalRes.bossPassed,
          unlockedTier: evalRes.unlockedTier,
          reason: evalRes.reason,
          bonusAffection,
          bonusTickets,
        };
        if (evalRes.bossPassed) {
          nextProfile = applyAffectionOnly(nextProfile, companionSenpai.id, bonusAffection);
          const bossDraw = drawAndUnlockTierPhoto(nextProfile, nextRewardBag, session.tier, {
            tierLabel: `${TIER_CONFIGS[session.tier].code} 小關卡通關`,
          });
          nextProfile = bossDraw.profile;
          nextRewardBag = bossDraw.bagState;
          photosEarnedInSessionRef.current += 1;
          unlockBatch.push(bossDraw.modalItem);
          pushToast(evalRes.reason);
        }
      }

      commitProfile(nextProfile);
      if (nextRewardBag !== rewardBagRef.current) {
        commitRewardBag(nextRewardBag);
      }

      let nextMeta: SeriousMetaState = {
        ...curMeta,
        raffleTickets: curMeta.raffleTickets + (milestoneTriggered ? MILESTONE_BONUS_TICKETS : 0),
        earlyCorrectCount: result.isCorrect ? boost.nextCorrectCount : curMeta.earlyCorrectCount,
        photoProgress: progressStep.nextProgress,
        photoPityCount: progressStep.nextPityCount,
        consecutiveWrong: nextConsecutiveWrong,
        freeHints: nextFreeHints,
      };

      if (unlockBatch.length > 0) {
        nextMeta = enqueueGalleryUnlocks(unlockBatch, nextMeta);
      }
      commitSeriousMeta(nextMeta);

      if (milestoneTriggered && unlockBatch.length === 0) {
        questionsSinceBeatRef.current = 0;
        pushToast(
          `🎉 完成第 ${milestoneCount * 3} 題里程碑！+${MILESTONE_BONUS_AFFECTION}♥ ＋ 🎫×${MILESTONE_BONUS_TICKETS}`
        );
      } else if (unlockBatch.length > 0) {
        questionsSinceBeatRef.current = 0;
      } else {
        questionsSinceBeatRef.current += 1;
        if (questionsSinceBeatRef.current >= 2) {
          questionsSinceBeatRef.current = 0;
          if (result.isCorrect) {
            pushToast(`😄 ${stageSenpai.name} 表情變化：對你刮目相看！`);
          } else {
            pushToast(`😤 ${stageSenpai.name} 皺眉提點：記實呢個伏位呀！`);
          }
        }
      }

      if (effectiveDelta > 0) {
        const id = ++floatSeq.current;
        setFloatText({ id, delta: effectiveDelta, boosted: boost.boosted, tag: bonusLabel });
        window.setTimeout(() => setFloatText(f => (f?.id === id ? null : f)), 1400);
      }

      if (result.isCorrect) {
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

        // 任何層級（L0–L4）一解鎖新寫真即暫停自動跳題，等玩家睇完彈窗按「好嘢！」再繼續
        if (unlockBatch.length > 0) {
          pendingAfterUnlockRef.current = {
            result,
            nextCorrectList,
            nextSessionAffection,
            preEvaluatedBoss,
          };
        } else {
          const delayMs = debateReactions ? 2200 : 1100;
          feedbackTimer.current = window.setTimeout(() => {
            advanceAfterFeedback(result, nextCorrectList, nextSessionAffection, preEvaluatedBoss);
          }, delayMs);
        }
      } else {
        // 答錯：照 trapTag 出吐槽一句（≤18 字）＋ 學姐解伏 conceptNote ＋ 連錯 3 題安慰
        const roastLine = opts?.forcedTimeout
          ? '快閃超時！一眼捉實伏位呀！'
          : comfortTriggered
            ? `唔緊要，${stageSenpai.name} 陪你！送多 1 次免費提示俾你！`
            : getTrapRoastLine(
                result.triggeredTrapTag ?? selectedOpt?.trapTag,
                stageSenpai.id,
                selectedOpt?.roast,
                latestProfile.totalAnswered + qIdx
              );
        const conceptNote = getConceptNoteForQuestion(currentQ, nodeId);
        const conceptLead = getConceptNoteLead(stageSenpai.id);
        const correctOpt = currentQ.options.find(o => o.isCorrect);
        if (preEvaluatedBoss) {
          pendingAfterUnlockRef.current = {
            result,
            nextCorrectList,
            nextSessionAffection,
            preEvaluatedBoss,
          };
        }
        setFeedback({
          mood: comfortTriggered ? 'WORRIED_BREAK' : result.senpaiMood,
          line: roastLine,
          isCorrect: false,
          result,
          selectedId: optionId,
          conceptNote,
          conceptLead,
          correctOptionId: correctOpt?.id,
          correctOptionText: correctOpt?.text,
          comfortMessage: comfortTriggered ? '唔緊要，學姐陪你' : undefined,
        });
      }
    },
    [
      currentItem,
      currentQ,
      feedback,
      sessionSummary,
      spamLock,
      hasActiveUnlockModal,
      usedHint,
      correctQIds,
      sessionAffection,
      companionSenpai.id,
      stageSenpai.id,
      stageSenpai.name,
      qIdx,
      applyAffectionOnly,
      drawAndUnlockTierPhoto,
      enqueueGalleryUnlocks,
      commitProfile,
      commitRewardBag,
      commitSeriousMeta,
      commitTierLadder,
      advanceAfterFeedback,
      pushToast,
      session,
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
      hasActiveUnlockModal ||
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
  }, [screen, currentItem?.variant, currentQ, feedback, sessionSummary, hasActiveUnlockModal, canteenOpen, onAnswer]);

  const advanceUnlockModal = useCallback(() => {
    setUnlockQueue(prev => {
      if (prev.length <= 1) {
        setUnlockBatchTotal(0);
        const pending = pendingAfterUnlockRef.current;
        if (pending && pending.result.isCorrect) {
          pendingAfterUnlockRef.current = null;
          window.setTimeout(() => {
            qStartRef.current = performance.now();
            advanceAfterFeedback(
              pending.result,
              pending.nextCorrectList,
              pending.nextSessionAffection,
              pending.preEvaluatedBoss
            );
          }, 0);
        }
        return [];
      }
      return prev.slice(1);
    });
  }, [advanceAfterFeedback]);

  const continueAfterFeedback = useCallback(() => {
    if (!feedback) return;
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    const preBoss = pendingAfterUnlockRef.current?.preEvaluatedBoss;
    pendingAfterUnlockRef.current = null;
    advanceAfterFeedback(feedback.result, correctQIds, sessionAffection, preBoss);
  }, [feedback, advanceAfterFeedback, correctQIds, sessionAffection]);

  // 🏪 學姐小賣部購買（留在同一個 sheet 內即時換對白＋換立繪表情，可連續購買）
  const onBuyCanteenItem = useCallback(
    (item: CanteenItem) => {
      const curMeta = seriousMetaRef.current;
      if (curMeta.raffleTickets < item.cost) {
        pushToast(`券唔夠喎（需要 ${item.cost} 張）～做多局抽問就儲到啦！`);
        return;
      }

      const prevSpent = curMeta.canteenSpent;
      const nextSpent = prevSpent + item.cost;
      const nextTickets = curMeta.raffleTickets - item.cost;

      commitSeriousMeta({
        ...curMeta,
        raffleTickets: nextTickets,
        canteenSpent: nextSpent,
      });

      // 送禮成功加 +2 好感（配合數值跳動脈衝）
      const nextProf = applyAffectionOnly(
        profileRef.current,
        companionSenpai.id,
        CANTEEN_GIFT_AFFECTION
      );
      commitProfile(nextProf);
      const nextAff = nextProf.senpaiProgress[companionSenpai.id]?.affection ?? 0;

      const prevPurchase = canteenPurchaseRef.current;
      const isRepeatSameItem = prevPurchase?.item.id === item.id;
      const line = getCanteenDialogue(companionSenpai.id, item.id, false, isRepeatSameItem);
      const expr = resolveCanteenExpression(
        companionSenpai,
        item,
        nextAff,
        prevPurchase?.spriteSrc
      );
      const seq = ++canteenSeq.current;

      if (canteenEmojiTimer.current) window.clearTimeout(canteenEmojiTimer.current);
      if (canteenLineTimer.current) window.clearTimeout(canteenLineTimer.current);

      setCanteenPurchase({
        seq,
        item,
        line,
        mood: expr.mood,
        moodLabel: expr.moodLabel,
        spriteSrc: expr.spriteSrc,
        affectionDelta: CANTEEN_GIFT_AFFECTION,
      });

      setCanteenReaction({
        seq,
        emoji: item.emoji,
        itemName: item.name,
        line,
        showEmoji: false,
      });

      canteenLineTimer.current = window.setTimeout(() => {
        setCanteenReaction(r => (r && r.seq === seq ? null : r));
      }, 9000);

      const prevTitle = getUnlockedTitle(prevSpent);
      const nextTitle = getUnlockedTitle(nextSpent);
      if (nextTitle && nextTitle.threshold !== prevTitle?.threshold) {
        pushToast(`🏅 印仔簿解鎖稱號「${nextTitle.title}」！`);
      }
      if (prevSpent < EXAM_EVE_LETTER_THRESHOLD && nextSpent >= EXAM_EVE_LETTER_THRESHOLD) {
        window.setTimeout(() => setExamEveLetterOpen(true), 400);
      }
    },
    [
      commitSeriousMeta,
      applyAffectionOnly,
      commitProfile,
      companionSenpai,
      pushToast,
    ]
  );

  const onReset = () => {
    if (window.confirm('確定重設所有學習進度、五級解鎖紀錄、好感度、獎券與打勾紀錄？')) {
      saveUserProfile(createDefaultProfile([DEFAULT_POINT_ID]));
      saveCompletedPoints([]);
      saveSeriousMeta(createDefaultSeriousMeta());
      saveTierLadderState(createDefaultTierLadderState());
      saveRewardBagState(createDefaultRewardBagState());
      saveStageRotationState(createDefaultStageRotationState());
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
    setCanteenPurchase(null);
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
      return { text: `${tCfg.code} 小關卡`, cls: 'bg-[#BE123C] text-white double-heart-pulse' };
    }
    if (currentItem.variant === 'flash') {
      return { text: '8秒快閃', cls: 'bg-[#FBBF24] text-[#14121A]' };
    }
    if (currentItem.variant === 'debate') {
      return { text: '雙姐爭拗', cls: 'bg-[#A21CAF] text-white' };
    }
    if (currentItem.variant === 'spot_error') {
      return { text: '反轉捉錯', cls: 'bg-[#67E8F9] text-[#083344]' };
    }
    if (session?.isVariantDrill) {
      return { text: `${tCfg.code} 變式鞏固`, cls: 'bg-[#7DD3FC] text-[#0C4A6E]' };
    }
    if (currentItem.slotKind === 'warmup') {
      return { text: tCfg.shortName, cls: 'bg-[#6EE7B7] text-[#064E3B]' };
    }
    if (currentItem.slotKind === 'new_spark') {
      return { text: `${tCfg.code} 第3題獎勵`, cls: 'bg-[#FBBF24] text-[#14121A]' };
    }
    return { text: tCfg.shortName, cls: 'bg-[#FBBF24] text-[#14121A]' };
  })();

  const stageDialogueLine = useMemo(() => {
    if (feedback?.line) return stripUiEmoji(feedback.line);
    if (currentItem?.slotKind === 'boss') {
      const tCfg = TIER_CONFIGS[currentItem.question.tier];
      return (
        getSenpaiStageIdleLine(stageSenpai.id, currentItem.question.tier, true, tCfg.code) ??
        `${tCfg.code} 小關卡！穩陣答啱即解鎖下一級！`
      );
    }
    if (currentItem?.slotKind === 'new_spark' && currentItem.q3Spark) {
      return stripUiEmoji(currentItem.q3Spark.line);
    }
    if (currentItem?.slotKind === 'finale' && currentItem.finaleWhisper) {
      return stripUiEmoji(currentItem.finaleWhisper);
    }
    if (currentItem?.variant === 'flash') {
      return `8 秒快閃 2 選！答啱額外 +${FLASH_BONUS_AFFECTION} 好感！`;
    }
    if (currentItem?.variant === 'spot_error') {
      return `我示範緊呢題，睇唔睇到邊步寫錯？`;
    }
    if (currentItem && (currentItem.question.tier === 0 || currentItem.question.tier === 1)) {
      const tCfg = TIER_CONFIGS[currentItem.question.tier];
      const personaLine = getSenpaiStageIdleLine(
        stageSenpai.id,
        currentItem.question.tier,
        false,
        tCfg.code
      );
      if (personaLine) return personaLine;
    }
    const raw = stripUiEmoji(getAnySenpaiDialogue(stageSenpai.id));
    // 長選項（如 L4 四選一）待機對白濃縮至第一句，確保學姐面部完全露出
    const firstClause = raw.split(/[。！？]/)[0]?.trim();
    if (firstClause && firstClause.length >= 6 && raw.length > 18) {
      return `${firstClause}！`;
    }
    return raw;
  }, [feedback?.line, currentItem, stageSenpai.id]);

  const options = currentQ?.options ?? [];
  // 長選項（>10 字）自動轉單欄，避免 16px+ 正文擠迫或截斷
  const hasLongOption = options.some(o => (o.text?.length ?? 0) > 10);
  const isDenseOptions = hasLongOption && options.length >= 4;
  const optionsGridCls = hasLongOption
    ? isDenseOptions
      ? 'grid-cols-1 gap-1.5'
      : 'grid-cols-1 gap-2'
    : options.length === 2
      ? 'grid-cols-2 gap-2'
      : options.length === 3
        ? 'grid-cols-1 gap-2'
        : 'grid-cols-2 gap-2';
  const showWrongNotePanel = Boolean(feedback && !feedback.isCorrect && feedback.conceptNote);
  const isWrongFeedback = Boolean(feedback && !feedback.isCorrect);
  const isLastQuestion = Boolean(session && qIdx + 1 >= session.items.length);
  const isNightStudy = screen === 'study';
  const isDarkNavScreen = screen === 'home' || screen === 'study';
  const hideNavForFirstRun = Boolean(isNightStudy && session?.isFirstRun && !sessionSummary);
  const photoBarPct = getPhotoProgressPct(seriousMeta.photoProgress, seriousMeta.photoPityCount);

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
        isDarkNavScreen ? 'night-study-root bg-[#14121A] text-[#FAF4E8]' : 'bg-[#FDF8F3] text-[#18161F]'
      } ${feedback?.isCorrect && !canteenOpen && !hasActiveUnlockModal ? 'cursor-pointer' : ''}`}
      onClick={feedback?.isCorrect && !canteenOpen && !hasActiveUnlockModal ? continueAfterFeedback : undefined}
    >
      {/* Toasts（貼實頂部 HUD 下緣，字級 ≥13px，高對比） */}
      <div className="pointer-events-none absolute inset-x-0 top-14 z-40 flex flex-col items-center px-3">
        {toasts.map(t => (
          <div
            key={t.id}
            data-testid="app-toast"
            className="toast-enter type-label max-w-full rounded-2xl border border-[#FCD34D]/45 bg-[#161320]/94 px-3.5 py-1.5 text-center font-bold text-[#FAF4E8] shadow-xl backdrop-blur-md"
          >
            {stripUiEmoji(t.text)}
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
            photoProgress={seriousMeta.photoProgress}
            photoPityCount={seriousMeta.photoPityCount}
            tierState={tierLadder}
            canteenLine={canteenReaction ? canteenReaction.line : null}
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

      {/* ============ 夜書房答題舞台（滿版立繪背景層 + 半透明深色內容面板） ============ */}
      {screen === 'study' && session && (
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#14121A] text-[#FAF4E8]">
          {/* 第 0 層：滿版學姐立繪背景層（可命中 elementFromPoint，上半 45% 面部區域完全通透零遮擋） */}
          <div
            data-sprite-stage="true"
            data-testid={
              currentItem?.variant === 'debate'
                ? 'variant-debate'
                : currentItem?.variant === 'flash'
                  ? 'variant-flash'
                  : currentItem?.variant === 'spot_error'
                    ? 'variant-spot-error'
                    : 'stage-normal'
            }
            className="absolute inset-0 z-0 overflow-hidden"
          >
            {debateInfo ? (
              <div className="relative grid h-full w-full grid-cols-2 gap-0.5 bg-[#14121A]">
                <div className="relative h-full overflow-hidden">
                  {renderStageGalleryPortrait(
                    debateInfo.senpaiA,
                    getSenpaiShowcasePhoto(debateInfo.senpaiA),
                    getCharacterKeyForSenpai(debateInfo.senpaiA),
                    feedback?.debateReactions?.moodA ?? 'TEASING_TRAP'
                  )}
                  <div className="stage-fullbleed-scrim pointer-events-none absolute inset-0" />
                </div>
                <div className="relative h-full overflow-hidden">
                  {renderStageGalleryPortrait(
                    debateInfo.senpaiB,
                    getSenpaiShowcasePhoto(debateInfo.senpaiB),
                    getCharacterKeyForSenpai(debateInfo.senpaiB),
                    feedback?.debateReactions?.moodB ?? 'AMAZED_COMBO'
                  )}
                  <div className="stage-fullbleed-scrim pointer-events-none absolute inset-0" />
                </div>
              </div>
            ) : (
              <div className="relative h-full w-full bg-[#14121A]">
                {renderStageGalleryPortrait(
                  stageSenpai,
                  stagePhotoSrc,
                  stageCharacterKey,
                  currentMood
                )}
                <div className="stage-warm-lamp pointer-events-none absolute inset-0" />
                <div className="stage-fullbleed-scrim pointer-events-none absolute inset-0" />
              </div>
            )}
          </div>

          {/* 第 1 層：合併頂部 HUD（高度 48px ≤ 48px，返回＋關卡進度＋等級愛心） */}
          <header className="senpai-hud-bar safe-top-pad relative z-20 flex h-12 shrink-0 items-center justify-between gap-2 px-2.5">
            {session.isFirstRun && !sessionSummary ? (
              <span
                data-testid="first-run-night-badge"
                className="type-meta shrink-0 rounded-full border border-[#FCD34D]/45 bg-[#FCD34D]/15 px-3 py-1 font-extrabold text-[#FCD34D]"
              >
                夜書房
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
                aria-label={session.kind === 'daily' ? '返回主頁' : '返回知識地圖'}
                className="type-meta inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-0.5 rounded-full border border-white/18 bg-white/10 px-3 font-bold text-[#FAF4E8] transition active:scale-95"
              >
                <IconChevronLeft size={16} />
                <span>返回</span>
              </button>
            )}

            <div className="flex min-w-0 items-center justify-center gap-1.5">
              <span
                data-testid="quiz-progress-pill"
                className="type-meta shrink-0 rounded-full border border-[#FCD34D]/40 bg-[#FCD34D]/15 px-2.5 py-0.5 font-black tabular-nums text-[#FCD34D]"
              >
                {`${TIER_CONFIGS[session.tier].code} · ${Math.min(qIdx + 1, session.items.length)}/${session.items.length}`}
              </span>
              <span
                data-testid="slot-beat-badge"
                className={`type-label hidden shrink-0 rounded-full px-2.5 py-0.5 font-extrabold sm:inline-flex ${slotBadge.cls}`}
              >
                {slotBadge.text}
              </span>
              {profile.comboCount >= 2 && (
                <span className="type-label shrink-0 rounded-full bg-[#C2410C] px-2 py-0.5 font-extrabold tabular-nums text-white">
                  {`連擊 ${profile.comboCount}`}
                </span>
              )}
            </div>

            <div className="type-meta flex shrink-0 items-center gap-1.5 font-extrabold tabular-nums">
              <span className="text-[#FAF4E8]">{`Lv.${level}`}</span>
              <span
                data-testid="study-heart-count"
                className="inline-flex items-center gap-0.5 text-[#FDA4AF]"
              >
                <IconHeart size={14} className="text-[#FB7185]" />
                <span>{String(progress.affection)}</span>
              </span>
            </div>
          </header>

          {/* 第 2 層：純透明開放面部視窗（pointer-events-none，390×844 下確保上半 45% 學姐眼臉零遮擋） */}
          <div
            className={`pointer-events-none relative z-10 flex flex-1 flex-col justify-end px-3 ${
              showWrongNotePanel ? 'min-h-[44px]' : 'study-face-window'
            }`}
          >
            {/* 好感度飄字 */}
            {floatText && (
              <span
                key={floatText.id}
                className={`affection-float type-body pointer-events-none absolute right-4 top-3 z-30 rounded-full bg-[#14121A]/85 px-3 py-0.5 font-black shadow-lg ${
                  floatText.delta > 0 ? 'text-[#FDA4AF]' : 'text-[#E2DDD5]'
                }`}
              >
                {floatText.delta > 0
                  ? `+${floatText.delta} 好感${floatText.tag ? ` · ${stripUiEmoji(floatText.tag)}` : floatText.boosted ? ` (+${EARLY_BOOST_BONUS})` : ''}`
                  : `${floatText.delta} 好感`}
              </span>
            )}

            {/* 雙姐爭拗立場氣泡（僅爭拗花款時貼近底部面板上方） */}
            {debateInfo && (
              <div className="pointer-events-auto mb-1.5 grid grid-cols-2 gap-2">
                <div className="senpai-dialogue-bubble type-meta rounded-2xl px-3 py-1.5 font-semibold text-[#FAF4E8]">
                  <span className="mr-1 font-black text-[#FCD34D]">A·{debateInfo.senpaiA.name}：</span>
                  <MathText text={debateInfo.d.senpaiA.claim} />
                </div>
                <div className="senpai-dialogue-bubble type-meta rounded-2xl px-3 py-1.5 font-semibold text-[#FAF4E8]">
                  <span className="mr-1 font-black text-[#7DD3FC]">B·{debateInfo.senpaiB.name}：</span>
                  <MathText text={debateInfo.d.senpaiB.claim} />
                </div>
              </div>
            )}
          </div>

          {/* 第 3 層：貼底互動面板（對話氣泡 ＋ 常駐寫真進度 ＋ 透明問題卡 ≤28% 屏高 ＋ 不透明選項掣） */}
          <div
            className={`relative z-10 flex min-h-0 flex-col px-3 pb-2 ${
              showWrongNotePanel
                ? 'shrink overflow-hidden gap-1.5'
                : 'shrink-0 gap-1.5'
            }`}
          >
            {/* 單人對話氣泡（內含學姐名牌與加成徽章，完全唔遮上部面部） */}
            {!debateInfo && (
              <div
                data-testid="senpai-dialogue-bubble"
                className={`senpai-dialogue-bubble shrink-0 rounded-2xl px-3 ${
                  isDenseOptions ? 'py-1' : 'py-1.5'
                } ${
                  isWrongFeedback ? 'senpai-dialogue-bubble--wrong' : ''
                } ${feedback?.result.grade === 'SPAM' ? 'spam-jitter' : ''}`}
              >
                <p
                  data-testid={isWrongFeedback ? 'wrong-roast-line' : 'stage-dialogue-line'}
                  className={`${
                    isDenseOptions ? 'type-meta' : 'type-body-compact'
                  } flex items-center gap-x-2 font-semibold text-[#FAF4E8]`}
                >
                  <span
                    data-testid="dialogue-speaker-name"
                    data-senpai-id={stageSenpai.id}
                    data-character={stageCharacterKey}
                    className="type-label shrink-0 font-black"
                    style={{ color: senpaiAccentOnDark(stageSenpai.id) }}
                  >
                    {stageSenpai.name}
                  </span>
                  {isWrongFeedback && !showWrongNotePanel && (
                    <span className="type-label inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E05252]/65 bg-[#E05252]/20 px-2 py-0.5 font-black text-[#FF8A80]">
                      <IconErrorCircle size={14} className="text-[#FF8A80]" />
                      <span>答錯</span>
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate">
                    <MathText text={stageDialogueLine} />
                  </span>
                  {currentItem?.doubleAffection && (
                    <span
                      data-testid="double-heart-badge"
                      className="type-label double-heart-pulse inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#BE123C] px-2 py-0.5 font-black text-white"
                    >
                      <IconHeart size={12} />
                      <span>雙倍</span>
                    </span>
                  )}
                  {currentItem?.slotKind === 'new_spark' && currentItem.q3Spark && (
                    <span
                      data-testid="q3-spark-badge"
                      className="type-label spark-banner-in shrink-0 rounded-full bg-[#FBBF24] px-2 py-0.5 font-black text-[#14121A]"
                    >
                      {stripUiEmoji(currentItem.q3Spark.badge)}
                    </span>
                  )}
                  {seriousMeta.earlyCorrectCount < EARLY_BOOST_CORRECT_LIMIT &&
                    !currentItem?.doubleAffection &&
                    currentItem?.slotKind !== 'new_spark' && (
                      <span
                        data-testid="early-boost-badge"
                        className="type-label inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#FBBF24] px-2 py-0.5 font-black text-[#14121A]"
                      >
                        <IconBolt size={12} />
                        <span>{`+${EARLY_BOOST_BONUS}`}</span>
                      </span>
                    )}
                </p>
              </div>
            )}

            {/* 常駐透明進度條：距離下一張圖 X / 5 題（答啱 +1、答錯 +0.35，每題都有推進） */}
            <div
              data-testid="study-photo-progress"
              className="flex shrink-0 items-center gap-2 rounded-xl border border-[#FCD34D]/28 bg-[#14111E]/72 px-3 py-1 backdrop-blur-[6px]"
            >
              <span
                data-testid="photo-progress-label"
                className="type-label shrink-0 font-extrabold tabular-nums text-[#FEF08A]"
              >
                {`距離下一張圖：${seriousMeta.photoPityCount} / ${PHOTO_PITY_LIMIT} 題`}
              </span>
              <div
                role="progressbar"
                aria-label="距離下一張圖進度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={photoBarPct}
                data-testid="photo-progress-bar"
                data-progress={seriousMeta.photoProgress}
                data-pity-count={seriousMeta.photoPityCount}
                className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/15"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FDE047] transition-[width] duration-300"
                  style={{ width: `${photoBarPct}%` }}
                />
              </div>
            </div>

            {/* 8 秒快閃計時條 */}
            {currentItem?.variant === 'flash' && (
              <div className="senpai-question-card shrink-0 rounded-2xl px-3 py-1.5">
                <div className="type-label flex items-center justify-between font-black">
                  <span className={flashDanger ? 'text-[#FDA4AF]' : 'text-[#FEF08A]'}>
                    8 秒快閃 2 選 · 答啱 +{FLASH_BONUS_AFFECTION} 好感
                  </span>
                  <span
                    data-testid="flash-timer"
                    className={`tabular-nums ${flashDanger ? 'text-[#FDA4AF]' : 'text-white'}`}
                  >
                    {(flashLeftMs / 1000).toFixed(1)}s
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full transition-all duration-100 ${
                      flashDanger ? 'rush-gold-track--danger' : 'rush-gold-track'
                    }`}
                    style={{ width: `${flashPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* 題目＋選項容器（答錯時保留紅錯／綠正選項與下方紅色提示卡同屏顯示，小屏可內部平滑滾動且零水平捲動） */}
            <div
              className={
                showWrongNotePanel
                  ? '-mx-1.5 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overflow-x-hidden px-1.5'
                  : 'contents'
              }
            >
              {/* 半透明問題卡：rgba(20,16,32,0.64) + blur(6px) + 高度 ≤28% 屏高，純白底最壞文字對比 ≥5.1:1 */}
              <section
                data-testid="question-card"
                data-question-card="true"
                className={`senpai-question-card flex flex-col rounded-2xl ${
                  showWrongNotePanel
                    ? 'max-h-[22dvh] shrink-0 px-3.5 py-2'
                    : isDenseOptions
                      ? 'max-h-[14dvh] min-h-0 shrink px-3 py-1.5'
                      : 'max-h-[25dvh] min-h-0 shrink px-3.5 py-2.5'
                }`}
              >
              {/* 頂列：題型標籤 ＋ 提示掣（≥44×44px，支援連錯 3 題送嘅免費提示） */}
              <div className="mb-1 flex shrink-0 items-center justify-between gap-2">
                <span
                  data-testid="question-presenter"
                  data-senpai-id={stageSenpai.id}
                  data-character={stageCharacterKey}
                  className="type-meta inline-flex items-center gap-1.5 font-extrabold text-[#FEF08A]"
                >
                  {currentItem?.slotKind === 'boss' && <IconCrown size={15} />}
                  {currentItem?.variant === 'debate'
                    ? `雙姐爭拗 · +${DEBATE_BONUS_AFFECTION} 好感`
                    : currentItem?.variant === 'spot_error'
                      ? `${stageSenpai.name} 出題 · 反轉捉錯`
                      : currentItem?.variant === 'flash'
                        ? `${stageSenpai.name} 出題 · 快閃 2 選`
                        : `${stageSenpai.name} 出題 · ${activeTierInfo.progressDone}/${activeTierInfo.progressGoal}`}
                </span>

                {currentQ?.hint && !showWrongNotePanel && currentItem?.variant === 'normal' && (
                  <button
                    type="button"
                    data-testid="hint-toggle-btn"
                    onClick={e => {
                      e.stopPropagation();
                      if (!showHint) {
                        if (seriousMetaRef.current.freeHints > 0) {
                          commitSeriousMeta({
                            ...seriousMetaRef.current,
                            freeHints: Math.max(0, seriousMetaRef.current.freeHints - 1),
                          });
                        } else {
                          setUsedHint(true);
                        }
                      }
                      setShowHint(v => !v);
                    }}
                    className="type-meta -my-2 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-full border border-[#FCD34D]/55 bg-[#141020]/70 px-3 font-extrabold text-[#FEF08A] transition active:scale-95"
                  >
                    <IconBulb size={15} />
                    <span>
                      {showHint
                        ? '收起提示'
                        : seriousMeta.freeHints > 0
                          ? `免費提示 ×${seriousMeta.freeHints}`
                          : '提示'}
                    </span>
                  </button>
                )}
              </div>

              {/* 題幹與原文引文（極長文言內部自然滾動，確保卡片高度嚴格 ≤ 屏高 28%） */}
              <div className="min-h-0 flex-1 overflow-y-auto">
                {currentQ?.excerpt && (
                  <div
                    data-testid="excerpt-box"
                    className={`rounded-xl border-l-4 border-[#FEF08A] bg-black/25 px-3 ${
                      isDenseOptions ? 'mb-1 py-1' : 'mb-1.5 py-1.5'
                    }`}
                  >
                    <div className="type-body-compact font-medium text-white">
                      <MathText text={currentQ.excerpt.text} />
                    </div>
                    {currentQ.excerpt.source && (
                      <div className="type-meta mt-0.5 text-right font-semibold text-[#FEF08A]">
                        {`—— ${currentQ.excerpt.source}`}
                      </div>
                    )}
                  </div>
                )}

                {currentItem?.variant === 'spot_error' && currentItem.spotError ? (
                  <div className="space-y-1.5">
                    <p className="type-body font-extrabold text-white">
                      <MathText text={currentItem.spotError.prompt} />
                    </p>
                    <div className="space-y-1 rounded-xl bg-black/25 px-3 py-1.5">
                      {currentItem.spotError.steps.map(st => (
                        <div key={st.id} className="type-body-compact flex items-baseline gap-2">
                          <span className="shrink-0 font-black text-[#FEF08A]">{st.label}：</span>
                          <span className="min-w-0 font-semibold text-white">
                            <MathText text={st.expr} />
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : currentItem?.variant === 'debate' && debateInfo ? (
                  feedback?.debateReactions ? (
                    <div data-testid="debate-dual-reaction" className="space-y-1.5">
                      <div className="type-meta rounded-xl bg-[#065F46]/80 px-3 py-1.5 font-bold text-[#ECFDF5]">
                        {feedback.debateReactions.nameA}：
                        <MathText text={feedback.debateReactions.lineA} />
                      </div>
                      <div className="type-meta rounded-xl bg-[#78350F]/80 px-3 py-1.5 font-bold text-[#FEF3C7]">
                        {feedback.debateReactions.nameB}：
                        <MathText text={feedback.debateReactions.lineB} />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="type-body font-black text-white">
                        議題：<MathText text={debateInfo.d.topic} />
                      </p>
                      <p className="type-meta font-semibold text-white">
                        兩位學姐講法相反，你撐邊個？
                      </p>
                    </div>
                  )
                ) : currentQ?.stemParts ? (
                  <p className="type-body font-semibold text-white">
                    <span className="font-black text-[#FEF08A]">{currentQ.stemParts.tone}</span>
                    <MathText text={currentQ.stemParts.body} />
                    <span className="font-extrabold text-white">
                      <MathText text={currentQ.stemParts.ask} />
                    </span>
                  </p>
                ) : (
                  <p className="type-body font-semibold text-white">
                    <MathText text={currentQ?.stem ?? ''} />
                  </p>
                )}

                {showHint && currentQ?.hint && !showWrongNotePanel && (
                  <div
                    data-testid="question-hint-box"
                    data-character={stageCharacterKey}
                    className="type-meta mt-1.5 rounded-xl border border-[#FEF08A]/45 bg-[#141020]/75 px-3 py-1.5 font-semibold text-[#FEF9C3]"
                  >
                    <span className="font-extrabold text-[#FDE68A]">
                      {getSenpaiHintPrefix(stageSenpai.id)}
                    </span>
                    <MathText text={currentQ.hint} />
                  </div>
                )}
              </div>
            </section>

            {/* 選項區（答錯時同時標示選錯選項紅色震動＋正確選項綠色正解） */}
            <section className="flex shrink-0 flex-col">
              <div className={`grid ${optionsGridCls}`}>
                {options.map(o => {
                  const isSel = feedback?.selectedId === o.id;
                  const isCorrectReveal = Boolean(feedback && o.isCorrect);
                  const isWrongSelected = Boolean(feedback && isSel && !o.isCorrect);
                  const isOtherMuted = Boolean(feedback && !isCorrectReveal && !isWrongSelected);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      data-option-id={o.id}
                      data-correct={o.isCorrect ? 'true' : 'false'}
                      data-state={
                        isWrongSelected ? 'wrong' : isCorrectReveal ? 'correct' : 'idle'
                      }
                      disabled={!!feedback || spamLock || !!sessionSummary}
                      onClick={e => {
                        e.stopPropagation();
                        onAnswer(o.id);
                      }}
                      className={`senpai-option-card type-body-compact flex items-center justify-start gap-2 rounded-2xl text-left font-bold ${
                        isDenseOptions || showWrongNotePanel
                          ? 'min-h-[44px] px-3 py-1'
                          : 'min-h-[50px] px-3.5 py-2'
                      } ${
                        isCorrectReveal
                          ? 'correct senpai-option-card--correct'
                          : isWrongSelected
                            ? 'wrong senpai-option-card--wrong'
                            : ''
                      } ${spamLock || isOtherMuted ? 'opacity-55' : ''}`}
                    >
                      <span
                        className={`type-label flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-black ${
                          isCorrectReveal
                            ? 'bg-white/20 text-white'
                            : isWrongSelected
                              ? 'border border-[#E05252]/65 bg-[#E05252]/25 text-[#FFD6D2]'
                              : 'bg-[#FBBF24]/20 text-[#FCD34D]'
                        }`}
                      >
                        {o.id}
                      </span>
                      <span
                        className={`min-w-0 flex-1 ${
                          isWrongSelected ? 'line-through decoration-[#E05252]/65 decoration-[1.5px]' : ''
                        }`}
                      >
                        <MathText text={o.text} />
                      </span>
                      {isWrongSelected && (
                        <span
                          data-testid="wrong-option-badge"
                          className="inline-flex shrink-0 items-center gap-0.5 text-[#FF8A80]"
                          aria-label="答錯選項"
                        >
                          <IconErrorCircle size={18} />
                        </span>
                      )}
                      {isCorrectReveal && (
                        <span
                          data-testid="correct-option-badge"
                          className="type-label inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-[#6EE7B7]/60 bg-[#0D4A33] px-2 py-0.5 font-extrabold text-[#ECFDF5]"
                        >
                          <span aria-hidden="true">✓</span>
                          <span>正解</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {spamLock && (
                <p className="type-label mt-1.5 text-center font-bold text-[#FF8A80]">
                  亂撳鎖定中，睇真題目先出手
                </p>
              )}
            </section>
            </div>

            {/* 連續答錯 3 題安慰橫幅（「唔緊要，學姐陪你」＋送 1 次免費提示，唔扣愛心） */}
            {feedback?.comfortMessage && (
              <div
                data-testid="consecutive-wrong-comfort"
                role="status"
                className="toast-enter shrink-0 rounded-2xl border border-[#FCD34D]/65 bg-[#2A223A]/95 px-3.5 py-2 text-[#FAF4E8] shadow-xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="type-body-compact font-black text-[#FEF08A]">
                    {feedback.comfortMessage}
                  </span>
                  <span className="type-label inline-flex items-center gap-1 rounded-full bg-[#FBBF24]/20 px-2.5 py-0.5 font-extrabold text-[#FDE68A]">
                    <IconBulb size={14} />
                    <span>送 1 次免費提示 · 唔扣愛心</span>
                  </span>
                </div>
              </div>
            )}

            {/* 答錯後紅色提示卡（含 inline SVG ✕ 圓圈圖示＋「答錯」標題＋原本金色 CTA） */}
            {showWrongNotePanel && feedback && (
              <div className="shrink-0 rounded-2xl bg-[#161320]/90 shadow-xl">
                <div
                  data-testid="concept-note-card"
                  data-state="wrong"
                  className="wrong-feedback-card flex flex-col gap-2 rounded-2xl px-4 py-2.5 text-[#FAF4E8]"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5">
                        <IconErrorCircle size={19} className="text-[#FF8A80]" />
                        <span
                          data-testid="wrong-feedback-title"
                          className="type-body-compact font-black text-[#FF8A80]"
                        >
                          答錯
                        </span>
                        <span className="type-label rounded-full border border-[#E05252]/55 bg-[#E05252]/20 px-2.5 py-0.5 font-bold text-[#FFD6D2]">
                          {stripUiEmoji(feedback.conceptLead ?? '學姐提點')}
                        </span>
                      </div>
                      {feedback.correctOptionId && (
                        <span className="type-label inline-flex items-center gap-1 rounded-full border border-[#34D399]/60 bg-[#1A7A55]/90 px-2.5 py-0.5 font-extrabold text-white">
                          <IconCheck size={14} />
                          <span>正解 {feedback.correctOptionId}</span>
                        </span>
                      )}
                    </div>
                    <p className="type-body-compact font-medium text-[#FAF4E8]">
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
                    className="type-body min-h-[48px] w-full shrink-0 rounded-xl bg-gradient-to-r from-[#FBBF24] to-[#F59E0B] px-4 py-2 font-black text-[#14121A] shadow active:scale-[0.98]"
                  >
                    {isLastQuestion ? '明白，睇今日結算' : '明白，下一題'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ============ 完局結算卡（流體大數字＋清晰進度＋高對比按鈕） ============ */}
          {sessionSummary && (() => {
            const summaryTierInfo = getTierProgressInfo(tierLadder, tierLadder.currentTier);
            const playedCfg = TIER_CONFIGS[sessionSummary.tier];
            const nextBtnText =
              sessionSummary.unlockedTier !== undefined && sessionSummary.unlockedTier !== null
                ? `進入 ${TIER_CONFIGS[sessionSummary.unlockedTier].shortName}`
                : summaryTierInfo.phase === 'boss_ready'
                  ? `挑戰 ${summaryTierInfo.config.code} 小關卡`
                  : summaryTierInfo.phase === 'variant_drill'
                    ? `${summaryTierInfo.config.code} 變式鞏固`
                    : `繼續 ${summaryTierInfo.config.shortName}`;
            return (
              <div
                data-testid="session-summary-overlay"
                className="absolute inset-0 z-30 flex items-center justify-center bg-[#0B0914]/86 p-3 backdrop-blur-sm"
              >
                <div
                  data-testid="session-summary-card"
                  className="max-h-[90dvh] w-full max-w-[380px] overflow-y-auto rounded-3xl border border-[#FCD34D]/40 bg-[#1B1726] p-4 text-center text-[#FAF4E8] shadow-2xl"
                >
                  <h2 className="type-title font-black text-[#FAF4E8]">
                    {sessionSummary.isBossRound
                      ? sessionSummary.bossPassed
                        ? `${playedCfg.code} 小關卡擊破`
                        : `${playedCfg.code} 小關卡差少少`
                      : `${playedCfg.shortName} 回合完成`}
                  </h2>

                  {/* 大數字命中率 */}
                  <div className="mt-1 flex items-baseline justify-center gap-2">
                    <span
                      data-testid="summary-accuracy"
                      className="type-display font-black text-[#FCD34D]"
                    >
                      {sessionSummary.accuracyPct}%
                    </span>
                    <span className="type-body-compact font-bold tabular-nums text-[#E2DDD5]">
                      {sessionSummary.correctCount}/{sessionSummary.totalCount} 題答啱
                    </span>
                  </div>

                  {/* 小關卡結果橫幅 */}
                  {sessionSummary.isBossRound && sessionSummary.bossReason && (
                    <div
                      data-testid="boss-result-banner"
                      className={`type-meta mt-2.5 rounded-2xl border px-3 py-2 font-bold ${
                        sessionSummary.bossPassed
                          ? 'border-emerald-400/50 bg-[#065F46]/65 text-[#ECFDF5]'
                          : 'border-[#FCD34D]/45 bg-[#78350F]/55 text-[#FEF3C7]'
                      }`}
                    >
                      {stripUiEmoji(sessionSummary.bossReason)}
                    </div>
                  )}

                  {/* 3 題正回饋里程碑 */}
                  {sessionSummary.milestonesHit > 0 && !sessionSummary.isBossRound && (
                    <div
                      data-testid="milestone-banner"
                      className="type-meta mt-2.5 rounded-2xl border border-[#FCD34D]/45 bg-[#78350F]/50 px-3 py-2 font-bold text-[#FEF3C7]"
                    >
                      3 題里程碑達成：額外 +{MILESTONE_BONUS_AFFECTION * sessionSummary.milestonesHit} 好感、+{MILESTONE_BONUS_TICKETS * sessionSummary.milestonesHit} 獎券
                    </div>
                  )}

                  {/* 首局見面禮 */}
                  {sessionSummary.isFirstPack && (
                    <div
                      data-testid="first-pack-banner"
                      className="type-meta mt-2 rounded-2xl border border-rose-400/45 bg-[#881337]/60 px-3 py-2 font-bold text-[#FFE4E6]"
                    >
                      首局見面禮：{sessionSummary.photosEarned} 張私藏相 ＋ {sessionSummary.ticketsEarned} 獎券已入袋
                    </div>
                  )}

                  {/* 本級進度條與解鎖條件 */}
                  <div className="mt-3 rounded-2xl border border-white/15 bg-[#241E32] px-3.5 py-2.5 text-left">
                    <div className="type-label flex items-center justify-between font-extrabold text-[#6EE7B7]">
                      <span>{summaryTierInfo.config.shortName}</span>
                      <span className="tabular-nums">
                        進度 {summaryTierInfo.progressDone}/{summaryTierInfo.progressGoal}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all"
                        style={{ width: `${Math.max(8, summaryTierInfo.progressPct)}%` }}
                      />
                    </div>
                    <p className="type-label mt-1.5 font-semibold text-[#E2DDD5]">
                      {stripUiEmoji(summaryTierInfo.unlockConditionText)}
                    </p>
                  </div>

                  {/* 獎勵 3 格 */}
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div className="rounded-2xl border border-white/12 bg-[#251F33] px-2 py-2.5">
                      <div className="type-label font-bold text-[#FCD34D]">相片</div>
                      <div
                        data-testid="summary-photos-earned"
                        className="type-title mt-0.5 font-black tabular-nums text-[#FAF4E8]"
                      >
                        {sessionSummary.photosEarned}
                      </div>
                      <div className="type-label text-[#D6D0C6]">已收圖鑑</div>
                    </div>
                    <div className="rounded-2xl border border-white/12 bg-[#251F33] px-2 py-2.5">
                      <div className="type-label font-bold text-[#FDA4AF]">好感</div>
                      <div className="type-title mt-0.5 font-black tabular-nums text-[#FAF4E8]">
                        +{sessionSummary.affectionEarned}
                      </div>
                      <div className="type-label text-[#D6D0C6]">{companionSenpai.name}</div>
                    </div>
                    <div className="rounded-2xl border border-white/12 bg-[#251F33] px-2 py-2.5">
                      <div className="type-label font-bold text-[#FDBA74]">獎券</div>
                      <div
                        data-testid="summary-tickets-earned"
                        className="type-title mt-0.5 font-black tabular-nums text-[#FAF4E8]"
                      >
                        +{sessionSummary.ticketsEarned}
                      </div>
                      <div className="type-label text-[#D6D0C6]">現有 {seriousMeta.raffleTickets}</div>
                    </div>
                  </div>

                  {/* 距離下一張圖進度（每題皆推進，滿 5 題保底必得 1 張） */}
                  <div className="mt-3 rounded-2xl border border-white/12 bg-[#241E32] px-3.5 py-2.5 text-left">
                    <div data-testid="summary-next-photo-hook">
                      <div className="type-label flex items-center justify-between gap-2 font-extrabold text-[#FAF4E8]">
                        <span>{`距離下一張圖：${seriousMeta.photoPityCount} / ${PHOTO_PITY_LIMIT} 題`}</span>
                        <span className="text-[#FEF08A]">答啱 +1 · 答錯 +0.35</span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FDE047] transition-all"
                          style={{ width: `${photoBarPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {canteenReaction && (
                    <div
                      data-testid="summary-canteen-reaction"
                      className="type-meta mt-2.5 rounded-2xl border border-[#FCD34D]/30 bg-[#2A2238] px-3 py-2 text-left text-[#FAF4E8]"
                    >
                      <span className="font-black text-[#FCD34D]">{companionSenpai.name}：</span>
                      {stripUiEmoji(canteenReaction.line)}
                    </div>
                  )}

                  {/* 操作掣（全部 ≥ 48px 高，對比 ≥ 6:1） */}
                  <div className="mt-3.5 flex flex-col gap-2">
                    <button
                      type="button"
                      data-testid="settlement-again-btn"
                      onClick={() => startTierRound(tierLadder.currentTier)}
                      className={`type-body min-h-[50px] w-full rounded-2xl px-4 py-2.5 font-black shadow-sm active:scale-[0.98] ${
                        summaryTierInfo.phase === 'boss_ready'
                          ? 'bg-gradient-to-r from-[#BE123C] to-[#9F1239] text-white'
                          : 'bg-gradient-to-r from-[#FBBF24] to-[#F59E0B] text-[#14121A]'
                      }`}
                    >
                      {nextBtnText}
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="settlement-canteen-btn"
                        onClick={() => setCanteenOpen(true)}
                        className="type-body-compact inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-[#FCD34D]/45 bg-[#2A2338] px-3 py-2 font-bold text-[#FCD34D] active:scale-[0.98]"
                      >
                        <IconShop size={16} />
                        <span>小賣部 ({seriousMeta.raffleTickets})</span>
                      </button>
                      <button
                        type="button"
                        data-testid="settlement-home-btn"
                        onClick={() => {
                          setSessionSummary(null);
                          setScreen('home');
                        }}
                        className="type-body-compact min-h-[48px] rounded-2xl border border-white/20 bg-white/10 px-3 py-2 font-bold text-[#FAF4E8] active:scale-[0.98]"
                      >
                        返回主頁
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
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
          <div className="flex h-full flex-col overflow-hidden bg-[#FDF8F3] text-[#18161F]">
            <div className="flex shrink-0 items-center justify-between px-4 pt-2.5">
              <h1 className="type-title font-black text-[#18161F]">收藏圖鑑</h1>
              <button
                type="button"
                onClick={onReset}
                className="type-label inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3.5 font-bold text-[#374151] active:scale-95"
              >
                <IconReset size={15} />
                <span>重設</span>
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              <CollectionTab
                profile={profile}
                currentTier={tierLadder.currentTier}
                highestUnlockedTier={tierLadder.highestUnlockedTier}
                revealedSenpais={seriousMeta.revealedSenpais}
                onToggleStar={onToggleStar}
              />
            </div>
          </div>
        </section>
      )}

      {/* ============ 底部導覽列（SVG 圖示＋≥13px 標籤，每鍵觸控區 ≥44×44px） ============ */}
      {!hideNavForFirstRun && (
        <nav
          aria-label="主導覽"
          className={`safe-bottom-pad flex min-h-[56px] shrink-0 items-stretch ${
            isDarkNavScreen
              ? 'border-t border-white/12 bg-[#14111D]'
              : 'border-t border-stone-200 bg-white'
          }`}
        >
          {(
            [
              ['home', '今日', IconToday],
              ['map', '知識圖', IconMap],
              ['senpais', '學姐', IconSenpais],
              ['collection', '圖鑑', IconCollection],
            ] as const
          ).map(([key, label, Icon]) => {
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
                className={`relative flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 px-1 transition ${
                  isDarkNavScreen
                    ? isActive
                      ? 'text-[#FCD34D]'
                      : 'text-[#D6D0C6]'
                    : isActive
                      ? 'text-[#92400E]'
                      : 'text-[#4B5563]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-5 top-0 h-0.5 rounded-full ${
                      isDarkNavScreen ? 'bg-[#FCD34D]' : 'bg-[#92400E]'
                    }`}
                  />
                )}
                <Icon size={20} />
                <span className="type-label font-bold">{label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* 🏪 學姐小賣部 Sheet（內建圖像化對白卡，連買即時換立繪與對白） */}
      <SenpaiCanteenSheet
        open={canteenOpen}
        senpai={companionSenpai}
        isUnrevealedMystery={false}
        tickets={seriousMeta.raffleTickets}
        spent={seriousMeta.canteenSpent}
        affection={progress.affection}
        lastPurchase={canteenPurchase}
        onBuy={onBuyCanteenItem}
        onOpenLetter={() => {
          setCanteenOpen(false);
          setExamEveLetterOpen(true);
        }}
        onClose={() => setCanteenOpen(false)}
      />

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

      {/* 📸 解鎖寫真即時全屏彈窗（L0–L4 全層級通用＋多張排隊逐張顯示） */}
      {hasActiveUnlockModal && (
        <GalleryUnlockModal
          queue={unlockQueue}
          batchTotal={unlockBatchTotal}
          onAdvance={advanceUnlockModal}
        />
      )}
    </div>
  );
}
