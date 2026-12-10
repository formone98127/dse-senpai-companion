// ============================================================================
// DSE 學姐伴讀遊戲 — 核心自適應引擎與 SM-2 遺忘曲線模組 (Zero-Dependency)
// ============================================================================

export type Tier = 1 | 2 | 3; // 3: DSE標準題, 2: 起手式拆解題, 1: 急救確認題
export type ImplicitGrade = 'SPAM' | 1 | 3 | 4 | 5;
export type SenpaiMood =
  | 'DEFAULT'         // 預設微笑
  | 'ANNOYED_SPAM'    // 睇穿你亂撳
  | 'TEASING_TRAP'    // 中咗常見伏位（故意嬲嬲）
  | 'WORRIED_BREAK'   // 連續錯，準備降維拆解
  | 'ENCOURAGING_VID' // 推急救動畫
  | 'RELIEVED_SMILE'  // 苦戰後答啱
  | 'HAPPY_SMILE'     // 正常答啱
  | 'AMAZED_COMBO';   // 秒殺答啱

export interface QuestionOption {
  id: string;
  text: string;
  isCorrect: boolean;
  trapTag?: string;
}

export interface Question {
  qId: string;
  nodeId: string;
  tier: Tier;
  parentQId?: string | null;
  expectedTimeSec: number;
  stem: string;
  hint?: string;
  subSteps?: string[];
  funny?: boolean;
  options: QuestionOption[];
}

export interface SRSState {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: number; // Unix timestamp (ms)
}

export interface UserKnowledgeState {
  nodeId: string;
  currentTier: Tier;
  consecutiveFails: number;
  masteryScore: number; // 0.0 - 1.0
  trapHistory: Record<string, number>;
  srs: SRSState;
}

export interface SenpaiProgress {
  affection: number;
  level: number;
  unlockedGalleryIds: string[];
  unlockedCheatSheetIds: string[];
}

export interface UserProfile {
  selectedSenpaiId: string;
  comboCount: number;
  totalAnswered: number;
  senpaiProgress: Record<string, SenpaiProgress>;
  knowledgeStates: Record<string, UserKnowledgeState>;
  starredCheatSheets: string[];
  votedUpcomingSenpais: string[];
}

export interface AttemptInput {
  question: Question;
  selectedOptionId: string;
  timeSpentSec: number;
  usedHint: boolean;
  isSrsSurpriseCheck?: boolean;
  nowMs?: number;
}

export interface UnlockEvent {
  newLevel: number;
  galleryIds: string[];
  cheatSheetIds: string[];
}

export interface EngineResult {
  updatedState: UserKnowledgeState;
  grade: ImplicitGrade;
  isCorrect: boolean;
  senpaiMood: SenpaiMood;
  affectionDelta: number;
  triggerVideoRemedial: boolean;
  triggeredTrapTag?: string;
  nextAction: 'NEXT_QUESTION' | 'ENTER_TIER_2_BREAKDOWN' | 'WATCH_REMEDIAL_VIDEO' | 'RETRY_TIER_3';
}

// ============================================================================
// 1. 隱性評分與防亂撳 (Implicit Grading)
// ============================================================================

export const SPAM_THRESHOLD_SEC = 2.5;

export function evaluateAttempt(input: AttemptInput): {
  grade: ImplicitGrade;
  isCorrect: boolean;
  trapTag?: string;
} {
  const option = input.question.options.find(o => o.id === input.selectedOptionId);
  if (!option) {
    throw new Error(`Option ${input.selectedOptionId} not found on question ${input.question.qId}`);
  }

  // 答錯：先檢查是否 2.5 秒內亂撳刷圖鑑
  if (!option.isCorrect) {
    if (input.timeSpentSec < SPAM_THRESHOLD_SEC) {
      return { grade: 'SPAM', isCorrect: false, trapTag: option.trapTag };
    }
    return { grade: 1, isCorrect: false, trapTag: option.trapTag };
  }

  // 答啱：按時間比例同有無用提示決定 3 / 4 / 5 分
  const timeRatio = input.timeSpentSec / input.question.expectedTimeSec;

  if (input.usedHint || timeRatio > 1.5) {
    return { grade: 3, isCorrect: true }; // 勉強過關
  }
  if (timeRatio <= 0.5) {
    return { grade: 5, isCorrect: true }; // 秒殺
  }
  return { grade: 4, isCorrect: true };   // 正常發揮
}

// ============================================================================
// 2. Anki SM-2 遺忘曲線更新函數
// ============================================================================

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function createInitialKnowledgeState(nodeId: string, nowMs = Date.now()): UserKnowledgeState {
  return {
    nodeId,
    currentTier: 3,
    consecutiveFails: 0,
    masteryScore: 0.3,
    trapHistory: {},
    srs: {
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      nextReviewAt: nowMs,
    },
  };
}

export function updateSM2(srs: SRSState, grade: 1 | 3 | 4 | 5, nowMs: number): SRSState {
  let { repetitions, intervalDays, easeFactor } = srs;

  if (grade < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.round(intervalDays * easeFactor);
    }
    repetitions += 1;

    const qDiff = 5 - grade;
    easeFactor = Math.max(
      1.3,
      Number((easeFactor + (0.1 - qDiff * (0.08 + qDiff * 0.02))).toFixed(2))
    );
  }

  return {
    repetitions,
    intervalDays,
    easeFactor,
    nextReviewAt: nowMs + intervalDays * MS_PER_DAY,
  };
}

// ============================================================================
// 3. 核心狀態機：弱點追蹤、降維拆解與學姐回饋
// ============================================================================

export function processAnswer(
  state: UserKnowledgeState,
  input: AttemptInput
): EngineResult {
  const nowMs = input.nowMs ?? Date.now();
  const { grade, isCorrect, trapTag } = evaluateAttempt(input);

  const nextState: UserKnowledgeState = {
    ...state,
    trapHistory: { ...state.trapHistory },
    srs: { ...state.srs },
  };

  // --- 情況 A：偵測到亂撳刷圖鑑 ---
  if (grade === 'SPAM') {
    return {
      updatedState: nextState,
      grade: 'SPAM',
      isCorrect: false,
      senpaiMood: 'ANNOYED_SPAM',
      affectionDelta: -2,
      triggerVideoRemedial: false,
      nextAction: 'NEXT_QUESTION',
    };
  }

  // --- 情況 B：答錯 (grade === 1) ---
  if (!isCorrect) {
    nextState.consecutiveFails += 1;
    nextState.masteryScore = Math.max(0, Number((nextState.masteryScore - 0.15).toFixed(2)));

    if (trapTag) {
      nextState.trapHistory[trapTag] = (nextState.trapHistory[trapTag] ?? 0) + 1;
    }

    if (input.question.tier === 3) {
      nextState.srs = updateSM2(nextState.srs, 1, nowMs);
    }

    // 1) Tier 3 連錯 2 次 -> 降級去 Tier 2 (起手式拆解)
    if (nextState.currentTier === 3 && nextState.consecutiveFails >= 2) {
      nextState.currentTier = 2;
      nextState.consecutiveFails = 0;
      return {
        updatedState: nextState,
        grade: 1,
        isCorrect: false,
        senpaiMood: 'WORRIED_BREAK',
        affectionDelta: 0,
        triggerVideoRemedial: false,
        triggeredTrapTag: trapTag,
        nextAction: 'ENTER_TIER_2_BREAKDOWN',
      };
    }

    // 2) Tier 2 都答錯 -> 降級去 Tier 1 + 強制推急救動畫
    if (nextState.currentTier === 2) {
      nextState.currentTier = 1;
      nextState.consecutiveFails = 0;
      return {
        updatedState: nextState,
        grade: 1,
        isCorrect: false,
        senpaiMood: 'ENCOURAGING_VID',
        affectionDelta: 0,
        triggerVideoRemedial: true,
        triggeredTrapTag: trapTag,
        nextAction: 'WATCH_REMEDIAL_VIDEO',
      };
    }

    // 3) Tier 3 第一次錯（未使降級，學姐吐槽伏位）
    return {
      updatedState: nextState,
      grade: 1,
      isCorrect: false,
      senpaiMood: trapTag ? 'TEASING_TRAP' : 'WORRIED_BREAK',
      affectionDelta: 0,
      triggerVideoRemedial: false,
      triggeredTrapTag: trapTag,
      nextAction: 'NEXT_QUESTION',
    };
  }

  // --- 情況 C：答啱 (grade === 3 | 4 | 5) ---
  nextState.consecutiveFails = 0;
  nextState.masteryScore = Math.min(1, Number((nextState.masteryScore + 0.12).toFixed(2)));

  // 答啱時 grade 必為 3 | 4 | 5（'SPAM' 與 1 只出現於答錯路徑）
  const goodGrade = grade as 3 | 4 | 5;
  const moodMap: Record<3 | 4 | 5, SenpaiMood> = {
    3: 'RELIEVED_SMILE',
    4: 'HAPPY_SMILE',
    5: 'AMAZED_COMBO',
  };
  const baseAffectionMap: Record<3 | 4 | 5, number> = { 3: 5, 4: 10, 5: 15 };
  const multiplier = input.isSrsSurpriseCheck ? 2 : 1;

  // 1) Tier 1 (確認題) 答啱 -> 升返去 Tier 2
  if (nextState.currentTier === 1) {
    nextState.currentTier = 2;
    return {
      updatedState: nextState,
      grade,
      isCorrect: true,
      senpaiMood: 'RELIEVED_SMILE',
      affectionDelta: 5,
      triggerVideoRemedial: false,
      nextAction: 'ENTER_TIER_2_BREAKDOWN',
    };
  }

  // 2) Tier 2 (拆解題) 答啱 -> 升返去 Tier 3 重新挑戰原題
  if (nextState.currentTier === 2) {
    nextState.currentTier = 3;
    return {
      updatedState: nextState,
      grade,
      isCorrect: true,
      senpaiMood: 'HAPPY_SMILE',
      affectionDelta: 8,
      triggerVideoRemedial: false,
      nextAction: 'RETRY_TIER_3',
    };
  }

  // 3) Tier 3 (標準題) 答啱 -> 正式更新 SM-2 遺忘曲線
  nextState.srs = updateSM2(nextState.srs, grade, nowMs);

  return {
    updatedState: nextState,
    grade,
    isCorrect: true,
    senpaiMood: moodMap[goodGrade],
    affectionDelta: baseAffectionMap[goodGrade] * multiplier,
    triggerVideoRemedial: false,
    nextAction: 'NEXT_QUESTION',
  };
}

// ============================================================================
// 4. 好感度等級計算與解鎖判定
// ============================================================================

export const LEVEL_THRESHOLDS: { level: number; minAffection: number }[] = [
  { level: 1, minAffection: 0 },
  { level: 2, minAffection: 50 },
  { level: 3, minAffection: 150 },
  { level: 4, minAffection: 300 },
  { level: 5, minAffection: 550 },
  { level: 7, minAffection: 1000 },
  { level: 10, minAffection: 2000 },
];

export function calculateSenpaiLevel(affection: number): number {
  let currentLevel = 1;
  for (const tier of LEVEL_THRESHOLDS) {
    if (affection >= tier.minAffection) {
      currentLevel = tier.level;
    } else {
      break;
    }
  }
  return currentLevel;
}

// ============================================================================
// 5. 6:3:1 混合組卷排程器 (Session Builder)
// ============================================================================

export interface ScheduledNode {
  nodeId: string;
  reason: 'SRS_DUE' | 'WEAK_DRILL' | 'CONFIDENCE_BOOST';
}

export function buildSessionQueue(
  allStates: UserKnowledgeState[],
  sessionSize = 10,
  nowMs = Date.now()
): ScheduledNode[] {
  if (allStates.length === 0) return [];

  const dueQuota = Math.round(sessionSize * 0.6);
  const weakQuota = Math.round(sessionSize * 0.3);
  const boostQuota = Math.max(1, sessionSize - dueQuota - weakQuota);

  const dueNodes = allStates
    .filter(s => s.srs.nextReviewAt <= nowMs)
    .sort((a, b) => a.srs.nextReviewAt - b.srs.nextReviewAt)
    .slice(0, dueQuota)
    .map(s => ({ nodeId: s.nodeId, reason: 'SRS_DUE' as const }));

  const pickedIds = new Set(dueNodes.map(n => n.nodeId));

  const weakNodes = allStates
    .filter(s => !pickedIds.has(s.nodeId))
    .sort((a, b) => a.currentTier - b.currentTier || a.masteryScore - b.masteryScore)
    .slice(0, weakQuota)
    .map(s => ({ nodeId: s.nodeId, reason: 'WEAK_DRILL' as const }));

  weakNodes.forEach(n => pickedIds.add(n.nodeId));

  const boostNodes = allStates
    .filter(s => !pickedIds.has(s.nodeId) && s.masteryScore >= 0.8)
    .sort((a, b) => b.masteryScore - a.masteryScore)
    .slice(0, boostQuota)
    .map(s => ({ nodeId: s.nodeId, reason: 'CONFIDENCE_BOOST' as const }));

  return [...dueNodes, ...boostNodes, ...weakNodes];
}

// ============================================================================
// 6. LocalStorage 存檔讀寫工具 (Zero-Backend Persistence)
// ============================================================================

const STORAGE_KEY = 'dse_senpai_chin_profile_v1';

export function createDefaultProfile(defaultNodeIds: string[] = ['CHIN_U07_VOCAB_CONTENT']): UserProfile {
  const now = Date.now();
  const knowledgeStates: Record<string, UserKnowledgeState> = {};
  for (const id of defaultNodeIds) {
    knowledgeStates[id] = createInitialKnowledgeState(id, now);
  }

  return {
    selectedSenpaiId: 'senpai_gentle_yumi',
    comboCount: 0,
    totalAnswered: 0,
    senpaiProgress: {
      senpai_gentle_yumi: { affection: 0, level: 1, unlockedGalleryIds: [], unlockedCheatSheetIds: [] },
      senpai_strict_chloe: { affection: 0, level: 1, unlockedGalleryIds: [], unlockedCheatSheetIds: [] },
      senpai_speed_kiki: { affection: 0, level: 1, unlockedGalleryIds: [], unlockedCheatSheetIds: [] },
    },
    knowledgeStates,
    starredCheatSheets: [],
    votedUpcomingSenpais: [],
  };
}

export function loadUserProfile(defaultNodeIds?: string[]): UserProfile {
  if (typeof window === 'undefined') return createDefaultProfile(defaultNodeIds);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProfile(defaultNodeIds);
    return JSON.parse(raw) as UserProfile;
  } catch {
    return createDefaultProfile(defaultNodeIds);
  }
}

export function saveUserProfile(profile: UserProfile): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}
