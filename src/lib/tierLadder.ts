// ============================================================================
// 五級漸進難度階梯引擎（L0 熱身 → L1 基礎 → L2 應用 → L3 進階 → L4 深入）
// - 解鎖機制：最近 N 題命中率 ≥ 門檻 + 通過本級小 Boss（4 題綜合）才解鎖下一級
// - 未達標：持續出同級變式題鞏固，絕不硬推深題
// - 成功感節奏：每完成 3 題觸發正回饋里程碑（學姐反應／進度條／小獎勵）
// ============================================================================

import type { Tier } from './engine';
import {
  getQuestionsForTier,
  pointById,
  playablePoints,
  type PointQuestion,
  type PointQuestionOption,
} from './packsData';
import { deterministicShuffle } from './shuffle';
import type { DailyQuizItem } from './seriousGame';

export type DifficultyTier = Tier; // 0 | 1 | 2 | 3 | 4

export const TIER_LADDER_STORAGE_KEY = 'dse_senpai_chin2_tier_ladder_v1';
export const ALL_TIERS: readonly DifficultyTier[] = [0, 1, 2, 3, 4];

export const NORMAL_ROUND_SIZE = 3;
export const MILESTONE_STEP = 3;
export const MILESTONE_BONUS_AFFECTION = 8;
export const MILESTONE_BONUS_TICKETS = 1;
export const BOSS_CLEAR_BONUS_AFFECTION = 20;
export const BOSS_CLEAR_BONUS_TICKETS = 2;
/** 替代解鎖路徑：同一級累積答對 8 題即可解鎖下一級（避免卡死循環） */
export const TIER_ALT_UNLOCK_CORRECT = 8;

export interface TierUnlockRule {
  nextTier: DifficultyTier | null;
  /** 最近 N 題計算窗口 */
  windowSize: number;
  /** 解鎖下一級／開啟小 Boss 所需最低命中率（0..1） */
  minAccuracy: number;
}

export interface TierConfig {
  tier: DifficultyTier;
  code: string;
  name: string;
  shortName: string;
  badge: string;
  desc: string;
  /** 本級一般關卡需完成題數（達標後開啟小 Boss） */
  normalTarget: number;
  /** 每級尾小 Boss 綜合題數（3–5 題） */
  bossSize: number;
  /** 本級總進度分母（normalTarget + bossSize = 10） */
  tierGoal: number;
  /** 本級解鎖條件（L0 80%、L1 70%、L2 60%、L3 60%、L4 終極通關 60%） */
  unlockRule: TierUnlockRule;
}

export const TIER_CONFIGS: Record<DifficultyTier, TierConfig> = {
  0: {
    tier: 0,
    code: 'L0',
    name: '熱身（幼稚級）',
    shortName: 'L0 熱身',
    badge: '🌱',
    desc: '超短超直接 · 認字填空建立自信',
    normalTarget: 6,
    bossSize: 4,
    tierGoal: 10,
    unlockRule: { nextTier: 1, windowSize: 5, minAccuracy: 0.8 },
  },
  1: {
    tier: 1,
    code: 'L1',
    name: '基礎',
    shortName: 'L1 基礎',
    badge: '📘',
    desc: '單一知識點 · 2–3 選並附明確提示',
    normalTarget: 6,
    bossSize: 4,
    tierGoal: 10,
    unlockRule: { nextTier: 2, windowSize: 6, minAccuracy: 0.7 },
  },
  2: {
    tier: 2,
    code: 'L2',
    name: '應用',
    shortName: 'L2 應用',
    badge: '🧭',
    desc: '一步推論 · 拆穿常見干擾選項',
    normalTarget: 6,
    bossSize: 4,
    tierGoal: 10,
    unlockRule: { nextTier: 3, windowSize: 6, minAccuracy: 0.6 },
  },
  3: {
    tier: 3,
    code: 'L3',
    name: '進階',
    shortName: 'L3 進階',
    badge: '🔥',
    desc: '多步推理 · 扣緊原文精準判斷',
    normalTarget: 6,
    bossSize: 4,
    tierGoal: 10,
    unlockRule: { nextTier: 4, windowSize: 6, minAccuracy: 0.6 },
  },
  4: {
    tier: 4,
    code: 'L4',
    name: '深入（DSE 級）',
    shortName: 'L4 深入',
    badge: '👑',
    desc: '長題比較評價 · 貼近 DSE 實戰',
    normalTarget: 6,
    bossSize: 4,
    tierGoal: 10,
    unlockRule: { nextTier: null, windowSize: 6, minAccuracy: 0.6 },
  },
};

export interface TierRecord {
  tier: DifficultyTier;
  /** 最近作答紀錄（true=答啱, false=答錯），保留最新 20 筆 */
  recentResults: boolean[];
  /** 本級累計答對總題數（滿 8 題即可走替代路徑解鎖下一級） */
  totalCorrect: number;
  /** 本級累計完成一般／變式題數 */
  normalAnswered: number;
  /** 本級已見過嘅一般題 qId（用於輪替變式題） */
  seenNormalQIds: string[];
  /** 是否已通過本級小 Boss */
  bossCleared: boolean;
  /** 挑戰小 Boss 次數 */
  bossAttempts: number;
  /** 最近一次小 Boss 命中題數 */
  lastBossCorrect: number;
  /** 變式洗牌輪數（每次重抽自動遞增，防止死背選項位置） */
  variantRound: number;
}

export interface TierLadderState {
  currentTier: DifficultyTier;
  highestUnlockedTier: DifficultyTier;
  /** 全遊戲累計已完成題數（用於每 3 題正回饋節奏） */
  totalCompleted: number;
  records: Record<DifficultyTier, TierRecord>;
}

function createEmptyRecord(tier: DifficultyTier): TierRecord {
  return {
    tier,
    recentResults: [],
    totalCorrect: 0,
    normalAnswered: 0,
    seenNormalQIds: [],
    bossCleared: false,
    bossAttempts: 0,
    lastBossCorrect: 0,
    variantRound: 0,
  };
}

export function createDefaultTierLadderState(): TierLadderState {
  return {
    currentTier: 0,
    highestUnlockedTier: 0,
    totalCompleted: 0,
    records: {
      0: createEmptyRecord(0),
      1: createEmptyRecord(1),
      2: createEmptyRecord(2),
      3: createEmptyRecord(3),
      4: createEmptyRecord(4),
    },
  };
}

export function loadTierLadderState(): TierLadderState {
  if (typeof window === 'undefined') return createDefaultTierLadderState();
  try {
    const raw = window.localStorage.getItem(TIER_LADDER_STORAGE_KEY);
    if (!raw) return createDefaultTierLadderState();
    const parsed = JSON.parse(raw) as Partial<TierLadderState>;
    const base = createDefaultTierLadderState();
    const clampTier = (v: unknown): DifficultyTier =>
      typeof v === 'number' && v >= 0 && v <= 4 ? (Math.floor(v) as DifficultyTier) : 0;

    const highestUnlockedTier = clampTier(parsed.highestUnlockedTier);
    const currentTier = Math.min(clampTier(parsed.currentTier), highestUnlockedTier) as DifficultyTier;
    const records = { ...base.records };
    if (parsed.records && typeof parsed.records === 'object') {
      for (const t of ALL_TIERS) {
        const r = (parsed.records as Record<number, Partial<TierRecord>>)[t];
        if (r && typeof r === 'object') {
          const parsedRecent = Array.isArray(r.recentResults)
            ? r.recentResults.filter((x): x is boolean => typeof x === 'boolean').slice(-20)
            : [];
          records[t] = {
            tier: t,
            recentResults: parsedRecent,
            totalCorrect:
              typeof r.totalCorrect === 'number' && Number.isFinite(r.totalCorrect)
                ? Math.max(0, Math.floor(r.totalCorrect))
                : parsedRecent.filter(Boolean).length,
            normalAnswered:
              typeof r.normalAnswered === 'number' && Number.isFinite(r.normalAnswered)
                ? Math.max(0, Math.floor(r.normalAnswered))
                : 0,
            seenNormalQIds: Array.isArray(r.seenNormalQIds)
              ? r.seenNormalQIds.filter((x): x is string => typeof x === 'string')
              : [],
            bossCleared: r.bossCleared === true,
            bossAttempts:
              typeof r.bossAttempts === 'number' && Number.isFinite(r.bossAttempts)
                ? Math.max(0, Math.floor(r.bossAttempts))
                : 0,
            lastBossCorrect:
              typeof r.lastBossCorrect === 'number' && Number.isFinite(r.lastBossCorrect)
                ? Math.max(0, Math.floor(r.lastBossCorrect))
                : 0,
            variantRound:
              typeof r.variantRound === 'number' && Number.isFinite(r.variantRound)
                ? Math.max(0, Math.floor(r.variantRound))
                : 0,
          };
        }
      }
    }
    return {
      currentTier,
      highestUnlockedTier,
      totalCompleted:
        typeof parsed.totalCompleted === 'number' && Number.isFinite(parsed.totalCompleted)
          ? Math.max(0, Math.floor(parsed.totalCompleted))
          : 0,
      records,
    };
  } catch {
    return createDefaultTierLadderState();
  }
}

export function saveTierLadderState(state: TierLadderState): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TIER_LADDER_STORAGE_KEY, JSON.stringify(state));
}

// ============================================================================
// 解鎖門檻判定（最近 N 題命中率 ≥ 門檻才開啟小 Boss 及解鎖下一級）
// ============================================================================

export interface RecentAccuracyStats {
  hits: number;
  count: number;
  windowSize: number;
  rate: number;
  pct: number;
  thresholdPct: number;
  meetsThreshold: boolean;
  totalCorrect: number;
  altUnlockTarget: number;
  meetsAltUnlock: boolean;
}

export function getRecentAccuracy(
  record: TierRecord,
  tier: DifficultyTier
): RecentAccuracyStats {
  const { windowSize, minAccuracy } = TIER_CONFIGS[tier].unlockRule;
  const recent = record.recentResults.slice(-windowSize);
  const count = recent.length;
  const hits = recent.filter(Boolean).length;
  const rate = count > 0 ? hits / count : 0;
  const pct = Math.round(rate * 100);
  const thresholdPct = Math.round(minAccuracy * 100);
  const totalCorrect = record.totalCorrect ?? hits;
  const meetsAltUnlock = totalCorrect >= TIER_ALT_UNLOCK_CORRECT;
  const meetsAccuracy = count >= Math.min(windowSize, TIER_CONFIGS[tier].normalTarget) && rate >= minAccuracy;
  const meetsThreshold = meetsAccuracy || meetsAltUnlock;
  return {
    hits,
    count,
    windowSize,
    rate,
    pct,
    thresholdPct,
    meetsThreshold,
    totalCorrect,
    altUnlockTarget: TIER_ALT_UNLOCK_CORRECT,
    meetsAltUnlock,
  };
}

export type TierPhase = 'normal' | 'variant_drill' | 'boss_ready' | 'cleared';

export interface TierProgressInfo {
  tier: DifficultyTier;
  config: TierConfig;
  record: TierRecord;
  progressDone: number;
  progressGoal: number;
  progressPct: number;
  accuracy: RecentAccuracyStats;
  phase: TierPhase;
  isLocked: boolean;
  nextTierConfig: TierConfig | null;
  unlockConditionText: string;
  ctaLabel: string;
  ctaSubLabel: string;
}

export function getTierProgressInfo(
  state: TierLadderState,
  targetTier?: DifficultyTier
): TierProgressInfo {
  const tier = targetTier ?? state.currentTier;
  const config = TIER_CONFIGS[tier];
  const record = state.records[tier];
  const accuracy = getRecentAccuracy(record, tier);
  const isLocked = tier > state.highestUnlockedTier;
  const nextTierConfig = config.unlockRule.nextTier !== null ? TIER_CONFIGS[config.unlockRule.nextTier] : null;

  const normalProgress = Math.min(record.normalAnswered, config.normalTarget);
  const bossProgress = record.bossCleared ? config.bossSize : 0;
  const progressDone = Math.min(config.tierGoal, normalProgress + bossProgress);
  const progressPct = Math.round((progressDone / config.tierGoal) * 100);

  let phase: TierPhase;
  if (record.bossCleared) {
    phase = 'cleared';
  } else if (accuracy.meetsAltUnlock) {
    phase = 'boss_ready';
  } else if (record.normalAnswered < config.normalTarget) {
    phase = 'normal';
  } else if (accuracy.meetsThreshold) {
    phase = 'boss_ready';
  } else {
    phase = 'variant_drill';
  }

  let unlockConditionText: string;
  let ctaLabel: string;
  let ctaSubLabel: string;

  if (phase === 'normal') {
    const remain = config.normalTarget - normalProgress;
    unlockConditionText = nextTierConfig
      ? `解鎖 ${nextTierConfig.shortName}：近 ${accuracy.windowSize} 題命中 ≥ ${accuracy.thresholdPct}% 或答對 ${TIER_ALT_UNLOCK_CORRECT} 題解鎖（已對 ${accuracy.totalCorrect}/${TIER_ALT_UNLOCK_CORRECT}）`
      : `終極通關：近 ${accuracy.windowSize} 題命中 ≥ ${accuracy.thresholdPct}% 或答對 ${TIER_ALT_UNLOCK_CORRECT} 題解鎖（已對 ${accuracy.totalCorrect}/${TIER_ALT_UNLOCK_CORRECT}）`;
    ctaLabel =
      record.normalAnswered === 0 && tier === 0
        ? `🌱 開始 ${config.shortName}（先做 ${NORMAL_ROUND_SIZE} 題！）`
        : `${config.badge} 繼續 ${config.shortName}（${NORMAL_ROUND_SIZE} 題）`;
    ctaSubLabel = `再答 ${remain} 題即解鎖「${config.code} 小 Boss」，或答對 ${TIER_ALT_UNLOCK_CORRECT} 題解鎖`;
  } else if (phase === 'variant_drill') {
    unlockConditionText = `近 ${accuracy.windowSize} 題命中 ${accuracy.pct}%（需 ≥ ${accuracy.thresholdPct}%）或答對 ${TIER_ALT_UNLOCK_CORRECT} 題解鎖（已對 ${accuracy.totalCorrect}/${TIER_ALT_UNLOCK_CORRECT}）`;
    ctaLabel = `🔄 ${config.shortName} 變式鞏固（${NORMAL_ROUND_SIZE} 題）`;
    ctaSubLabel = `命中上返 ${accuracy.thresholdPct}% 或答對 ${TIER_ALT_UNLOCK_CORRECT} 題解鎖 ${config.code} 小 Boss`;
  } else if (phase === 'boss_ready') {
    unlockConditionText = nextTierConfig
      ? `已達標（近 ${accuracy.windowSize} 題 ≥ ${accuracy.thresholdPct}% 或答對 ${TIER_ALT_UNLOCK_CORRECT} 題解鎖）！通過 ${config.code} 小 Boss 即可進軍 ${nextTierConfig.shortName}`
      : `已達標！通過 L4 終極小 Boss（${config.bossSize} 題綜合）即全級通關`;
    ctaLabel = `👑 挑戰 ${config.code} 小 Boss（${config.bossSize} 題綜合）`;
    ctaSubLabel = `過關獎 +${BOSS_CLEAR_BONUS_AFFECTION}♥ ＋ 🎫×${BOSS_CLEAR_BONUS_TICKETS}${nextTierConfig ? ` ＋ 解鎖 ${nextTierConfig.shortName}` : ''}`;
  } else {
    unlockConditionText = nextTierConfig
      ? `✅ 已通關 ${config.shortName}！已解鎖 ${nextTierConfig.shortName}`
      : `🏆 恭喜！全部五級（L0–L4）已經完全通關！`;
    ctaLabel = `${config.badge} 重溫 ${config.shortName}（${NORMAL_ROUND_SIZE} 題）`;
    ctaSubLabel = nextTierConfig
      ? `可隨時切換去 ${nextTierConfig.shortName} 繼續深入`
      : `保持 DSE 實戰手感，重溫本級變式題`;
  }

  return {
    tier,
    config,
    record,
    progressDone,
    progressGoal: config.tierGoal,
    progressPct,
    accuracy,
    phase,
    isLocked,
    nextTierConfig,
    unlockConditionText,
    ctaLabel,
    ctaSubLabel,
  };
}

/** 記錄單題作答結果、檢查每 3 題里程碑，以及替代路徑（本級累積答對 8 題自動解鎖下一級） */
export function recordTierAnswer(
  state: TierLadderState,
  tier: DifficultyTier,
  qId: string,
  isCorrect: boolean,
  isBossQuestion: boolean
): {
  nextState: TierLadderState;
  milestoneTriggered: boolean;
  milestoneCount: number;
  altUnlockedTier: DifficultyTier | null;
} {
  const prevRec = state.records[tier];
  const recentResults = [...prevRec.recentResults, isCorrect].slice(-20);
  const totalCorrect = (prevRec.totalCorrect ?? 0) + (isCorrect ? 1 : 0);
  const seenNormalQIds =
    !isBossQuestion && !prevRec.seenNormalQIds.includes(qId)
      ? [...prevRec.seenNormalQIds, qId]
      : prevRec.seenNormalQIds;
  const normalAnswered = isBossQuestion ? prevRec.normalAnswered : prevRec.normalAnswered + 1;
  const totalCompleted = state.totalCompleted + 1;
  const milestoneTriggered = totalCompleted > 0 && totalCompleted % MILESTONE_STEP === 0;

  let highestUnlockedTier = state.highestUnlockedTier;
  let altUnlockedTier: DifficultyTier | null = null;
  const nextTier = TIER_CONFIGS[tier].unlockRule.nextTier;
  if (totalCorrect >= TIER_ALT_UNLOCK_CORRECT && nextTier !== null && nextTier > highestUnlockedTier) {
    highestUnlockedTier = nextTier;
    altUnlockedTier = nextTier;
  }

  const nextState: TierLadderState = {
    ...state,
    highestUnlockedTier,
    totalCompleted,
    records: {
      ...state.records,
      [tier]: {
        ...prevRec,
        recentResults,
        totalCorrect,
        normalAnswered,
        seenNormalQIds,
      },
    },
  };

  return {
    nextState,
    milestoneTriggered,
    milestoneCount: Math.floor(totalCompleted / MILESTONE_STEP),
    altUnlockedTier,
  };
}

/** 結算小 Boss 並判定是否達到解鎖下一級門檻（最近 N 題命中率 ≥ 門檻 且 Boss 命中率 ≥ 門檻） */
export function evaluateBossAndUnlock(
  state: TierLadderState,
  tier: DifficultyTier,
  bossCorrect: number,
  bossTotal: number
): {
  nextState: TierLadderState;
  bossPassed: boolean;
  unlockedTier: DifficultyTier | null;
  reason: string;
} {
  const cfg = TIER_CONFIGS[tier];
  const prevRec = state.records[tier];
  const acc = getRecentAccuracy(prevRec, tier);
  const minAcc = cfg.unlockRule.minAccuracy;
  const minBossHits = Math.ceil(bossTotal * Math.min(minAcc, 0.75));
  const bossPassed = acc.meetsThreshold && bossCorrect >= minBossHits;

  let highestUnlockedTier = state.highestUnlockedTier;
  let currentTier = state.currentTier;
  let unlockedTier: DifficultyTier | null = null;

  if (bossPassed && cfg.unlockRule.nextTier !== null) {
    const nextT = cfg.unlockRule.nextTier;
    if (nextT > highestUnlockedTier) {
      highestUnlockedTier = nextT;
      unlockedTier = nextT;
    }
    currentTier = nextT;
  }

  const nextRec: TierRecord = {
    ...prevRec,
    bossCleared: prevRec.bossCleared || bossPassed,
    bossAttempts: prevRec.bossAttempts + 1,
    lastBossCorrect: bossCorrect,
    variantRound: prevRec.variantRound + (bossPassed ? 0 : 1),
  };

  const nextState: TierLadderState = {
    ...state,
    currentTier,
    highestUnlockedTier,
    records: {
      ...state.records,
      [tier]: nextRec,
    },
  };

  const pctNeed = Math.round(minAcc * 100);
  const reason = bossPassed
    ? unlockedTier !== null
      ? `🎉 通過 ${cfg.code} 小 Boss（${bossCorrect}/${bossTotal}），成功解鎖 ${TIER_CONFIGS[unlockedTier].shortName}！`
      : `👑 通過 ${cfg.code} 小 Boss（${bossCorrect}/${bossTotal}），本級完全制霸！`
    : `今次小 Boss ${bossCorrect}/${bossTotal}（最近 ${acc.windowSize} 題命中 ${acc.pct}%，需 ≥ ${pctNeed}%）— 先留喺 ${cfg.shortName} 做變式鞏固再戰！`;

  return { nextState, bossPassed, unlockedTier, reason };
}

/** 完成一輪普通／變式回合後遞增洗牌種子，確保重刷時選項順序有變化 */
export function advanceVariantRound(
  state: TierLadderState,
  tier: DifficultyTier
): TierLadderState {
  const prevRec = state.records[tier];
  return {
    ...state,
    records: {
      ...state.records,
      [tier]: {
        ...prevRec,
        variantRound: prevRec.variantRound + 1,
      },
    },
  };
}

/** 切換目前檢視／遊玩級別（嚴格限制不可跳級至未解鎖層級） */
export function selectUnlockedTier(
  state: TierLadderState,
  targetTier: DifficultyTier
): TierLadderState {
  if (targetTier > state.highestUnlockedTier) return state;
  return { ...state, currentTier: targetTier };
}

// ============================================================================
// 選項洗牌與漸進回合出題器（L0 首 3 題保證順序 1, 2, 3；未達標只出同級變式）
// ============================================================================

const LETTERS = ['A', 'B', 'C', 'D'] as const;

function shuffleQuestionOptions(q: PointQuestion, seed: string): PointQuestion {
  const shuffled = deterministicShuffle(q.options, seed);
  const relettered: PointQuestionOption[] = shuffled.map((o, idx) => ({
    ...o,
    id: LETTERS[idx] ?? o.id,
  }));
  return { ...q, options: relettered };
}

export interface TierSessionPlan {
  tier: DifficultyTier;
  isBossRound: boolean;
  isVariantDrill: boolean;
  items: DailyQuizItem[];
  variantRoundUsed: number;
}

const MILESTONE_LINES: Record<string, readonly string[]> = {
  senpai_gentle_yumi: [
    '完成 3 題啦！你個手感越嚟越穩，學姐幫你打滿氣～',
    '又推前 3 步！咁樣循序漸進最易入腦，繼續保持呀！',
  ],
  senpai_strict_chloe: [
    '唔錯嘛，連過 3 題基本功穩陣！獎勵已派，唔好鬆懈。',
    '呢 3 題節奏幾乾淨，再接再厲先夠料衝下一級。',
  ],
  senpai_speed_kiki: [
    '3 題連擊達成！！節奏超爽，獎勵收好再衝下一組！',
    '手感著火啦！又清完 3 題，好快就見小 Boss 啦～',
  ],
  senpai_night_mina: [
    '靜靜清完 3 題，進度好穩陣。呢份小獎勵留俾你。',
    '深夜伴讀又推前 3 題，你個專注度值得加分。',
  ],
  senpai_visual_sora: [
    '連過 3 題構圖超靚！獎勵入袋，繼續保持呢個焦距～',
    '呢組 3 題一眼睇穿晒，畫面感滿分！',
  ],
  senpai_system_rachel: [
    '3 題里程碑達標：答題曲線穩定上升，額外獎勵已入帳。',
    '系統記錄：連過 3 題零失誤傾向，繼續推進下階段。',
  ],
  senpai_hype_tasha: [
    'Boom！！又轟完 3 題里程碑！收好獎勵繼續連擊！',
    '全場 MVP 節奏！！呢 3 題打得超順手，再衝！',
  ],
  senpai_mind_vivi: [
    '心有靈犀呀～連過 3 題避開晒陷阱，小獎勵送俾你。',
    'Marker 都呃唔到你啦，3 題里程碑輕鬆拿下～',
  ],
};

export function getMilestoneReactionLine(senpaiId: string, milestoneCount: number): string {
  const pool = MILESTONE_LINES[senpaiId] ?? MILESTONE_LINES.senpai_gentle_yumi;
  return pool[Math.abs(milestoneCount) % pool.length];
}

export function buildTierQuizSession(
  state: TierLadderState,
  requestedTier?: DifficultyTier,
  forceBoss = false
): TierSessionPlan {
  // 嚴格防止跳級至未解鎖深題
  const tier = Math.min(requestedTier ?? state.currentTier, state.highestUnlockedTier) as DifficultyTier;
  const info = getTierProgressInfo(state, tier);
  const cfg = info.config;
  const rec = info.record;

  const allTierQs = getQuestionsForTier(tier);
  const normalQs = allTierQs.filter(q => !q.isBoss);
  const bossQs = allTierQs.filter(q => q.isBoss);

  const isBossRound =
    (forceBoss || info.phase === 'boss_ready') && bossQs.length >= 3 && info.accuracy.meetsThreshold;
  const isVariantDrill = !isBossRound && info.phase === 'variant_drill';
  const seedBase = `chin2_T${tier}_R${rec.variantRound}_N${rec.normalAnswered}_B${rec.bossAttempts}`;

  let chosenQs: PointQuestion[];

  if (isBossRound) {
    chosenQs = bossQs.slice(0, cfg.bossSize).map((q, i) =>
      shuffleQuestionOptions(q, `${seedBase}_boss_${q.qId}_${i}`)
    );
  } else {
    const seenSet = new Set(rec.seenNormalQIds);
    const unseen = normalQs.filter(q => !seenSet.has(q.qId));

    let picked: PointQuestion[];
    if (tier === 0 && rec.normalAnswered === 0 && unseen.length >= NORMAL_ROUND_SIZE) {
      // 新玩家第一版：嚴格取 L0 order 1, 2, 3（必答啱三連勝建立成功感！）
      picked = unseen.slice(0, NORMAL_ROUND_SIZE);
    } else if (unseen.length >= NORMAL_ROUND_SIZE) {
      picked = unseen.slice(0, NORMAL_ROUND_SIZE);
    } else {
      // 未達標或已刷完一輪：先補未見過嘅同級題，再用洗牌後嘅同級變式題補齊 3 題
      const recycledPool = deterministicShuffle(
        normalQs.filter(q => !unseen.some(u => u.qId === q.qId)),
        `${seedBase}_recycle`
      );
      picked = [...unseen, ...recycledPool].slice(0, NORMAL_ROUND_SIZE);
    }

    chosenQs = picked.map((q, i) =>
      shuffleQuestionOptions(q, `${seedBase}_norm_${q.qId}_${i}`)
    );
  }

  const fallbackPoint = playablePoints[0];
  const items: DailyQuizItem[] = chosenQs.map((question, idx) => {
    const pt = pointById[question.pointIds[0]] ?? fallbackPoint;
    const isLast = idx === chosenQs.length - 1;
    return {
      question,
      point: pt,
      role: isVariantDrill ? 'random_review' : 'new',
      slotKind: isBossRound ? 'boss' : isLast ? 'new_spark' : idx === 0 && tier === 0 ? 'warmup' : 'new',
      slotNumber: idx + 1,
      variant: 'normal',
      doubleAffection: isBossRound,
    };
  });

  return {
    tier,
    isBossRound,
    isVariantDrill,
    items,
    variantRoundUsed: rec.variantRound + 1,
  };
}
