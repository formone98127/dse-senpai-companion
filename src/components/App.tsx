import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MathText from './MathText';
import DailyHomeScreen from './DailyHomeScreen';
import MysteryRevealModal from './MysteryRevealModal';
import FirstPhotoToast, { type FirstPhotoToastData } from './FirstPhotoToast';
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
      return `${tCfg.code} 小關卡！穩陣答啱即解鎖下一級！`;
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
    if (currentItem?.question.tier === 0) {
      return `熱身輕鬆答，答啱即刻推進進度條！`;
    }
    if (currentItem?.question.tier === 1) {
      return `基礎題已開定提示，穩穩拿下佢！`;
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
        isDarkNavScreen ? 'night-study-root bg-[#14121A] text-[#FAF4E8]' : 'bg-[#FDF8F3] text-[#18161F]'
      } ${feedback?.isCorrect && !canteenOpen && !firstPhotoToast ? 'cursor-pointer' : ''}`}
      onClick={feedback?.isCorrect && !canteenOpen && !firstPhotoToast ? continueAfterFeedback : undefined}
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
          {/* 第 0 層：滿版學姐立繪背景層（霸佔整個答題畫面 ≥90% 屏高，自動裁切保留上半身與面部） */}
          <div
            data-testid={
              currentItem?.variant === 'debate'
                ? 'variant-debate'
                : currentItem?.variant === 'flash'
                  ? 'variant-flash'
                  : currentItem?.variant === 'spot_error'
                    ? 'variant-spot-error'
                    : 'stage-normal'
            }
            className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
          >
            {debateInfo ? (
              <div className="relative grid h-full w-full grid-cols-2 gap-0.5 bg-[#14121A]">
                <div className="relative h-full overflow-hidden">
                  {renderSenpaiSprite(
                    debateInfo.senpaiA,
                    feedback?.debateReactions?.moodA ?? 'TEASING_TRAP',
                    true
                  )}
                  <div className="stage-fullbleed-scrim absolute inset-0" />
                </div>
                <div className="relative h-full overflow-hidden">
                  {renderSenpaiSprite(
                    debateInfo.senpaiB,
                    feedback?.debateReactions?.moodB ?? 'AMAZED_COMBO',
                    true
                  )}
                  <div className="stage-fullbleed-scrim absolute inset-0" />
                </div>
              </div>
            ) : (
              <div
                className="relative h-full w-full transition-transform duration-200"
                style={isDenseOptions ? { transform: 'translateY(-6%)' } : undefined}
              >
                {renderSenpaiSprite(stageSenpai, currentMood, true)}
                <div className="stage-warm-lamp absolute inset-0" />
                <div className="stage-fullbleed-scrim absolute inset-0" />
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
              <span className="inline-flex items-center gap-0.5 text-[#FDA4AF]">
                <IconHeart size={14} className="text-[#FB7185]" />
                <span>{String(progress.affection)}</span>
              </span>
            </div>
          </header>

          {/* 第 2 層：角色標籤＋開放面部視窗（確保 844 與 640 高度均完整露臉） */}
          <div
            className={`relative z-10 flex flex-1 flex-col justify-between px-3 pt-2 ${
              showWrongNotePanel ? 'min-h-[52px]' : 'min-h-[116px]'
            }`}
          >
            {/* 左上學姐名牌 ＋ 右上加成徽章 */}
            <div className="flex items-start justify-between gap-2">
              {debateInfo ? (
                <>
                  <span className="type-label rounded-full border border-white/18 bg-[#12101A]/86 px-3 py-1 font-extrabold text-[#FCD34D]">
                    A · {debateInfo.senpaiA.name}
                  </span>
                  <span className="type-label rounded-full border border-white/18 bg-[#12101A]/86 px-3 py-1 font-extrabold text-[#7DD3FC]">
                    B · {debateInfo.senpaiB.name}
                  </span>
                </>
              ) : (
                <>
                  <div className="type-label inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#12101A]/82 px-3 py-1 font-extrabold text-[#FAF4E8] backdrop-blur-md">
                    <span style={{ color: senpaiAccentOnDark(stageSenpai.id) }}>
                      {stageSenpai.name}
                    </span>
                    <span className="text-[#E2DDD5]">
                      {featuredSenpai ? '出題' : '伴讀'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {currentItem?.doubleAffection && (
                      <span
                        data-testid="double-heart-badge"
                        className="type-label double-heart-pulse inline-flex items-center gap-1 rounded-full bg-[#BE123C] px-2.5 py-1 font-black text-white shadow"
                      >
                        <IconHeart size={13} />
                        <span>雙倍</span>
                      </span>
                    )}
                    {currentItem?.slotKind === 'new_spark' && currentItem.q3Spark && (
                      <span
                        data-testid="q3-spark-badge"
                        className="type-label spark-banner-in rounded-full bg-[#FBBF24] px-2.5 py-1 font-black text-[#14121A] shadow"
                      >
                        {stripUiEmoji(currentItem.q3Spark.badge)}
                      </span>
                    )}
                    {seriousMeta.earlyCorrectCount < EARLY_BOOST_CORRECT_LIMIT &&
                      !currentItem?.doubleAffection &&
                      currentItem?.slotKind !== 'new_spark' && (
                        <span
                          data-testid="early-boost-badge"
                          className="type-label inline-flex items-center gap-1 rounded-full bg-[#FBBF24] px-2.5 py-1 font-black text-[#14121A] shadow"
                        >
                          <IconBolt size={13} />
                          <span>{`新手 +${EARLY_BOOST_BONUS} · 剩 ${EARLY_BOOST_CORRECT_LIMIT - seriousMeta.earlyCorrectCount}`}</span>
                        </span>
                      )}
                  </div>
                </>
              )}
            </div>

            {/* 好感度飄字 */}
            {floatText && (
              <span
                key={floatText.id}
                className={`affection-float type-body pointer-events-none absolute right-4 top-12 z-30 rounded-full bg-[#14121A]/85 px-3 py-0.5 font-black shadow-lg ${
                  floatText.delta > 0 ? 'text-[#FDA4AF]' : 'text-[#E2DDD5]'
                }`}
              >
                {floatText.delta > 0
                  ? `+${floatText.delta} 好感${floatText.tag ? ` · ${stripUiEmoji(floatText.tag)}` : floatText.boosted ? ` (+${EARLY_BOOST_BONUS})` : ''}`
                  : `${floatText.delta} 好感`}
              </span>
            )}

            {/* 雙姐爭拗立場氣泡 */}
            {debateInfo && (
              <div className="mb-2 grid grid-cols-2 gap-2">
                <div className="senpai-dialogue-bubble type-meta rounded-2xl px-3 py-2 font-semibold text-[#FAF4E8]">
                  <MathText text={debateInfo.d.senpaiA.claim} />
                </div>
                <div className="senpai-dialogue-bubble type-meta rounded-2xl px-3 py-2 font-semibold text-[#FAF4E8]">
                  <MathText text={debateInfo.d.senpaiB.claim} />
                </div>
              </div>
            )}
          </div>

          {/* 第 3 層：對話氣泡 + 半透明深色題目面板 + 選項區（層疊於立繪下方，8px 網格） */}
          <div
            className={`relative z-10 flex min-h-0 flex-col px-3 pb-2.5 ${
              showWrongNotePanel
                ? 'shrink overflow-hidden gap-1.5'
                : isDenseOptions
                  ? 'max-h-[76%] shrink-0 gap-1.5'
                  : 'max-h-[76%] shrink-0 gap-2'
            }`}
          >
            {/* 單人對話氣泡（貼近學姐肩位，字號 16px 起） */}
            {!debateInfo && (
              <div
                data-testid="senpai-dialogue-bubble"
                className={`senpai-dialogue-bubble shrink-0 rounded-2xl px-3.5 ${
                  isDenseOptions || showWrongNotePanel ? 'py-1.5' : 'py-2'
                } ${isWrongFeedback ? 'senpai-dialogue-bubble--wrong' : ''} ${
                  feedback?.result.grade === 'SPAM' ? 'spam-jitter' : ''
                }`}
              >
                <p
                  data-testid={isWrongFeedback ? 'wrong-roast-line' : 'stage-dialogue-line'}
                  className={`${
                    isDenseOptions || showWrongNotePanel ? 'type-body-compact' : 'type-body'
                  } flex items-center gap-2 font-semibold text-[#FAF4E8]`}
                >
                  {isWrongFeedback && !showWrongNotePanel && (
                    <span className="type-label inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E05252]/65 bg-[#E05252]/20 px-2 py-0.5 font-black text-[#FF8A80]">
                      <IconErrorCircle size={15} className="text-[#FF8A80]" />
                      <span>答錯</span>
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <MathText text={stageDialogueLine} />
                  </span>
                </p>
              </div>
            )}

            {/* 8 秒快閃計時條 */}
            {currentItem?.variant === 'flash' && (
              <div className="senpai-glass-panel shrink-0 rounded-2xl px-3.5 py-2">
                <div className="type-label flex items-center justify-between font-black">
                  <span className={flashDanger ? 'text-[#FDA4AF]' : 'text-[#FCD34D]'}>
                    8 秒快閃 2 選 · 答啱 +{FLASH_BONUS_AFFECTION} 好感
                  </span>
                  <span
                    data-testid="flash-timer"
                    className={`tabular-nums ${flashDanger ? 'text-[#FDA4AF]' : 'text-[#FAF4E8]'}`}
                  >
                    {(flashLeftMs / 1000).toFixed(1)}s
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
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
              {/* 半透明深色題目內容面板（高對比 ≥7:1，正文 16–20px，行高 1.55） */}
              <section
                className={`senpai-glass-panel flex flex-col rounded-2xl ${
                  showWrongNotePanel ? 'shrink-0 px-3.5 py-2' : 'min-h-0 shrink'
                } ${!showWrongNotePanel ? (isDenseOptions ? 'px-3.5 py-2.5' : 'px-4 py-3') : ''}`}
              >
              {/* 頂列：題型標籤 ＋ 提示掣（≥44×44px） */}
              <div className="mb-1 flex shrink-0 items-center justify-between gap-2">
                <span className="type-meta inline-flex items-center gap-1.5 font-extrabold text-[#FCD34D]">
                  {currentItem?.slotKind === 'boss' && <IconCrown size={15} />}
                  {currentItem?.variant === 'debate'
                    ? `雙姐爭拗 · +${DEBATE_BONUS_AFFECTION} 好感`
                    : currentItem?.variant === 'spot_error'
                      ? '反轉捉錯 · 指出錯處'
                      : currentItem?.variant === 'flash'
                        ? '快閃 2 選'
                        : featuredSenpai
                          ? `${featuredSenpai.name} 出題 · ${activeTierInfo.progressDone}/${activeTierInfo.progressGoal}`
                          : `${TIER_CONFIGS[session.tier].shortName} · ${activeTierInfo.progressDone}/${activeTierInfo.progressGoal}`}
                </span>

                {currentQ?.hint && !showWrongNotePanel && currentItem?.variant === 'normal' && (
                  <button
                    type="button"
                    data-testid="hint-toggle-btn"
                    onClick={e => {
                      e.stopPropagation();
                      if (!showHint) setUsedHint(true);
                      setShowHint(v => !v);
                    }}
                    className="type-meta -my-2 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-full border border-[#FCD34D]/45 bg-[#FCD34D]/14 px-3 font-extrabold text-[#FCD34D] transition active:scale-95"
                  >
                    <IconBulb size={15} />
                    <span>{showHint ? '收起提示' : '提示'}</span>
                  </button>
                )}
              </div>

              {/* 題幹與原文引文（極長文言於小屏可自然滾動，絕不截斷字） */}
              <div className="min-h-0 flex-1 overflow-y-auto">
                {currentQ?.excerpt && (
                  <div
                    data-testid="excerpt-box"
                    className={`rounded-xl border-l-4 border-[#FCD34D] bg-white/[0.08] px-3 ${
                      isDenseOptions ? 'mb-1.5 py-1.5' : 'mb-2 py-2'
                    }`}
                  >
                    <div className="type-body-compact font-medium text-[#FFF8EB]">
                      <MathText text={currentQ.excerpt.text} />
                    </div>
                    {currentQ.excerpt.source && (
                      <div className="type-meta mt-0.5 text-right font-semibold text-[#FCD34D]">
                        {`—— ${currentQ.excerpt.source}`}
                      </div>
                    )}
                  </div>
                )}

                {currentItem?.variant === 'spot_error' && currentItem.spotError ? (
                  <div className="space-y-2">
                    <p className="type-body font-extrabold text-[#FAF4E8]">
                      <MathText text={currentItem.spotError.prompt} />
                    </p>
                    <div className="space-y-1.5 rounded-xl bg-white/[0.07] px-3 py-2">
                      {currentItem.spotError.steps.map(st => (
                        <div key={st.id} className="type-body-compact flex items-baseline gap-2">
                          <span className="shrink-0 font-black text-[#FCD34D]">{st.label}：</span>
                          <span className="min-w-0 font-semibold text-[#FAF4E8]">
                            <MathText text={st.expr} />
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : currentItem?.variant === 'debate' && debateInfo ? (
                  feedback?.debateReactions ? (
                    <div data-testid="debate-dual-reaction" className="space-y-1.5">
                      <div className="type-meta rounded-xl bg-[#065F46]/70 px-3 py-2 font-bold text-[#ECFDF5]">
                        {feedback.debateReactions.nameA}：
                        <MathText text={feedback.debateReactions.lineA} />
                      </div>
                      <div className="type-meta rounded-xl bg-[#78350F]/70 px-3 py-2 font-bold text-[#FEF3C7]">
                        {feedback.debateReactions.nameB}：
                        <MathText text={feedback.debateReactions.lineB} />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="type-body font-black text-[#FAF4E8]">
                        議題：<MathText text={debateInfo.d.topic} />
                      </p>
                      <p className="type-meta font-semibold text-[#E2DDD5]">
                        兩位學姐講法相反，你撐邊個？
                      </p>
                    </div>
                  )
                ) : currentQ?.stemParts ? (
                  <p className="type-body font-medium text-[#FAF4E8]">
                    <span className="font-black text-[#FCD34D]">{currentQ.stemParts.tone}</span>
                    <MathText text={currentQ.stemParts.body} />
                    <span className="font-extrabold text-white">
                      <MathText text={currentQ.stemParts.ask} />
                    </span>
                  </p>
                ) : (
                  <p className="type-body font-semibold text-[#FAF4E8]">
                    <MathText text={currentQ?.stem ?? ''} />
                  </p>
                )}

                {showHint && currentQ?.hint && !showWrongNotePanel && (
                  <div className="type-meta mt-2 rounded-xl border border-[#FCD34D]/35 bg-[#78350F]/45 px-3 py-2 font-semibold text-[#FEF3C7]">
                    提示：<MathText text={currentQ.hint} />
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
                          ? 'min-h-[45px] px-3 py-1.5'
                          : 'min-h-[52px] px-3.5 py-2.5'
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

                  {/* 下一張相差 N 好感 */}
                  <div className="mt-3 rounded-2xl border border-white/12 bg-[#241E32] px-3.5 py-2.5 text-left">
                    {nextPhotoHook ? (
                      <div data-testid="summary-next-photo-hook">
                        <div className="type-label flex items-center justify-between gap-2 font-extrabold text-[#FAF4E8]">
                          <span>下一張相差 {nextPhotoHook.neededAffection} 好感</span>
                          <span className="text-[#FDA4AF]">{nextPhotoHook.nextTitle}</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#FB7185] to-[#FBBF24] transition-all"
                            style={{ width: `${nextPhotoHook.progressPct}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div
                        data-testid="summary-next-photo-hook"
                        className="type-meta font-extrabold text-[#6EE7B7]"
                      >
                        已解鎖 {companionSenpai.name} 全部相片
                      </div>
                    )}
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
