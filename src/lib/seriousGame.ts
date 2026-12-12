// 認真版 Phase 2 + Neon 題目設計四步實作：
// 固定 7 題節奏編排、3 款保鮮花款（8秒快閃 / 雙學姐爭拗 / 反轉捉錯）、
// trapTag ≤18 字答錯吐槽、首局禮包、獎券小賣部、10% 神秘現身、留低鉤
// 獨立模組：完全唔改 engine.ts / gameData.ts
import type { SenpaiProgress, UserKnowledgeState, UserProfile } from './engine';
import { activeSenpais, upcomingSenpais, roster, type Senpai } from './gameData';
import {
  allPackQuestions,
  getQuestionsForPoint,
  playablePoints,
  pointById,
  type KnowledgePoint,
  type PointQuestion,
  type PointQuestionOption,
} from './packsData';
import specialModesJson from '../../data/chin_special_modes.json';

// ============================================================================
// 1. 認真版專屬遊戲進度存檔（獨立 key，與 /demo 互不干擾）
// ============================================================================

export const PROFILE_STORAGE_KEY = 'dse_senpai_chin2_profile_v1';
export const SERIOUS_META_STORAGE_KEY = 'dse_senpai_chin2_serious_meta_v1';
export const FORCE_VARIANTS_STORAGE_KEY = 'dse_senpai_chin2_force_variants_v1';
export const FORCE_Q3_SPARK_STORAGE_KEY = 'dse_senpai_chin2_force_q3_spark_v1';
export const FORCE_MYSTERY_STORAGE_KEY = 'dse_senpai_chin2_force_mystery_v1';

export const DAILY_SESSION_SIZE = 7;
export const WARMUP_TARGET_SEC = 10;
export const FLASH_DURATION_SEC = 8;
export const FLASH_BONUS_AFFECTION = 2;
export const DEBATE_BONUS_AFFECTION = 3;
export const Q3_COMBO_BONUS_AFFECTION = 5;
export const FIRST_PACK_MIN_PHOTOS = 1;
export const FIRST_PACK_TICKETS = 2;

// 獎勵唔怕錯：每題都累積進度（答啱 +1／答錯 +0.35），每 5 題保底必得 1 張圖；連錯 3 題送提示唔扣心
export const PHOTO_PROGRESS_CORRECT = 1;
export const PHOTO_PROGRESS_WRONG = 0.35;
export const PHOTO_PROGRESS_TARGET = 3;
export const PHOTO_PITY_LIMIT = 5;
export const CONSECUTIVE_WRONG_COMFORT_STEP = 3;

export interface SeriousMetaState {
  raffleTickets: number;
  canteenSpent: number;
  revealedSenpais: Record<string, boolean>;
  dailySessionsCompleted: number;
  lastSessionDate?: string;
  earlyCorrectCount: number;
  firstPhotoCelebrated: boolean;
  firstPackGranted: boolean;
  /** 距離下一張圖嘅累積進度（答啱 +1、答錯 +0.35，滿 3 即解鎖 1 張） */
  photoProgress: number;
  /** 保底計數器（0..4，每累積 5 題不論對錯必得 1 張圖） */
  photoPityCount: number;
  /** 連續答錯題數（每連錯 3 題彈安慰＋送 1 次免費提示，唔扣愛心） */
  consecutiveWrong: number;
  /** 可用免費提示次數（唔計入 usedHint 扣分） */
  freeHints: number;
  /** 已彈出過解鎖彈窗嘅圖鑑 ID（只喺首次解鎖彈出，重複獲得唔再彈） */
  shownUnlockGalleryIds: string[];
}

export function createDefaultSeriousMeta(): SeriousMetaState {
  return {
    raffleTickets: 0,
    canteenSpent: 0,
    revealedSenpais: {},
    dailySessionsCompleted: 0,
    earlyCorrectCount: 0,
    firstPhotoCelebrated: false,
    firstPackGranted: false,
    photoProgress: 0,
    photoPityCount: 0,
    consecutiveWrong: 0,
    freeHints: 0,
    shownUnlockGalleryIds: [],
  };
}

/** 判斷是否已有認真版存檔（全新玩家無 localStorage 時回傳 false → 首入直切夜書房第 1 題） */
export function hasExistingSeriousSave(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return (
      window.localStorage.getItem(PROFILE_STORAGE_KEY) !== null ||
      window.localStorage.getItem(SERIOUS_META_STORAGE_KEY) !== null
    );
  } catch {
    return true;
  }
}

export function loadSeriousMeta(): SeriousMetaState {
  if (typeof window === 'undefined') return createDefaultSeriousMeta();
  try {
    const raw = window.localStorage.getItem(SERIOUS_META_STORAGE_KEY);
    if (!raw) return createDefaultSeriousMeta();
    const parsed = JSON.parse(raw) as Partial<SeriousMetaState>;
    const revealed: Record<string, boolean> = {};
    if (parsed.revealedSenpais && typeof parsed.revealedSenpais === 'object') {
      for (const [k, v] of Object.entries(parsed.revealedSenpais)) {
        if (v === true) revealed[k] = true;
      }
    }
    const dailySessionsCompleted =
      typeof parsed.dailySessionsCompleted === 'number' && Number.isFinite(parsed.dailySessionsCompleted)
        ? Math.max(0, Math.floor(parsed.dailySessionsCompleted))
        : 0;
    return {
      raffleTickets:
        typeof parsed.raffleTickets === 'number' && Number.isFinite(parsed.raffleTickets)
          ? Math.max(0, Math.floor(parsed.raffleTickets))
          : 0,
      canteenSpent:
        typeof parsed.canteenSpent === 'number' && Number.isFinite(parsed.canteenSpent)
          ? Math.max(0, Math.floor(parsed.canteenSpent))
          : 0,
      revealedSenpais: revealed,
      dailySessionsCompleted,
      lastSessionDate: typeof parsed.lastSessionDate === 'string' ? parsed.lastSessionDate : undefined,
      earlyCorrectCount:
        typeof parsed.earlyCorrectCount === 'number' && Number.isFinite(parsed.earlyCorrectCount)
          ? Math.max(0, Math.floor(parsed.earlyCorrectCount))
          : 0,
      firstPhotoCelebrated: parsed.firstPhotoCelebrated === true,
      firstPackGranted:
        typeof parsed.firstPackGranted === 'boolean'
          ? parsed.firstPackGranted
          : dailySessionsCompleted > 0,
      photoProgress:
        typeof parsed.photoProgress === 'number' && Number.isFinite(parsed.photoProgress)
          ? Math.max(0, Number(parsed.photoProgress.toFixed(2)))
          : 0,
      photoPityCount:
        typeof parsed.photoPityCount === 'number' && Number.isFinite(parsed.photoPityCount)
          ? Math.max(0, Math.min(PHOTO_PITY_LIMIT - 1, Math.floor(parsed.photoPityCount)))
          : 0,
      consecutiveWrong:
        typeof parsed.consecutiveWrong === 'number' && Number.isFinite(parsed.consecutiveWrong)
          ? Math.max(0, Math.floor(parsed.consecutiveWrong))
          : 0,
      freeHints:
        typeof parsed.freeHints === 'number' && Number.isFinite(parsed.freeHints)
          ? Math.max(0, Math.floor(parsed.freeHints))
          : 0,
      shownUnlockGalleryIds: Array.isArray(parsed.shownUnlockGalleryIds)
        ? parsed.shownUnlockGalleryIds.filter((x): x is string => typeof x === 'string')
        : [],
    };
  } catch {
    return createDefaultSeriousMeta();
  }
}

export interface PhotoProgressStepResult {
  nextProgress: number;
  nextPityCount: number;
  earnedPhoto: boolean;
  progressDelta: number;
  viaPity: boolean;
}

/** 計算單題作答後嘅寫真解鎖進度（答啱 +1、答錯 +0.35；滿 3 分或滿 5 題保底必得 1 張） */
export function advancePhotoProgress(
  currentProgress: number,
  currentPityCount: number,
  isCorrect: boolean
): PhotoProgressStepResult {
  const progressDelta = isCorrect ? PHOTO_PROGRESS_CORRECT : PHOTO_PROGRESS_WRONG;
  const rawProgress = Number((Math.max(0, currentProgress) + progressDelta).toFixed(2));
  const rawPity = Math.max(0, Math.floor(currentPityCount)) + 1;
  const viaProgress = rawProgress >= PHOTO_PROGRESS_TARGET;
  const viaPity = rawPity >= PHOTO_PITY_LIMIT;
  const earnedPhoto = viaProgress || viaPity;

  if (earnedPhoto) {
    return {
      nextProgress: 0,
      nextPityCount: 0,
      earnedPhoto: true,
      progressDelta,
      viaPity: !viaProgress && viaPity,
    };
  }

  return {
    nextProgress: rawProgress,
    nextPityCount: rawPity,
    earnedPhoto: false,
    progressDelta,
    viaPity: false,
  };
}

/** 計算寫真進度條百分比（0–100，每次作答必有上升，答錯升幅較小但必 > 0） */
export function getPhotoProgressPct(photoProgress: number, photoPityCount: number): number {
  const fromPoints = (Math.max(0, photoProgress) / PHOTO_PROGRESS_TARGET) * 100;
  // 確保極端情況下每次進度有細緻可視增幅
  const pct = Math.round(fromPoints);
  if (photoPityCount > 0 && pct === 0) return 5;
  return Math.max(0, Math.min(99, pct));
}

export function saveSeriousMeta(meta: SeriousMetaState): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SERIOUS_META_STORAGE_KEY, JSON.stringify(meta));
}

export function getSelectableSenpais(revealedSenpais: Record<string, boolean>): Senpai[] {
  return roster.filter(s => s.status === 'active' || Boolean(revealedSenpais[s.id]));
}

// ============================================================================
// 2. 保鮮花款題庫（雙學姐爭拗站隊 / 反轉捉學姐錯）
// ============================================================================

export interface DebateSide {
  senpaiId: string;
  claim: string;
  supportCorrectLine: string;
  supportWrongLine: string;
}

export interface DebateChallenge {
  id: string;
  pointId: string;
  topic: string;
  senpaiA: DebateSide;
  senpaiB: DebateSide;
  winner: 'A' | 'B';
  wrongRoast: string;
  conceptNote: string;
}

export interface SpotErrorStep {
  id: string;
  label: string;
  expr: string;
  isWrongStep: boolean;
  trapTag: string;
  roast: string;
}

export interface SpotErrorChallenge {
  id: string;
  pointId: string;
  senpaiId: string;
  prompt: string;
  steps: SpotErrorStep[];
  correctReaction: string;
  conceptNote: string;
}

const rawSpecialModes = specialModesJson as unknown as {
  debates: DebateChallenge[];
  spotErrors: SpotErrorChallenge[];
};

export const DEBATE_BANK: DebateChallenge[] = rawSpecialModes.debates ?? [];
export const SPOT_ERROR_BANK: SpotErrorChallenge[] = rawSpecialModes.spotErrors ?? [];

// ============================================================================
// 3. 「今日抽問」固定 7 題節奏編排引擎
//    Q1 暖機（必 T1-T2 易題，10 秒）
//    Q2-3 新點（Q3 必落爆點：挑釁台詞或 Combo 加成）
//    Q4-6 重溫（雙倍♥動畫提示＋隨機插入 ≤2 個保鮮花款，爭拗 ≤1 次）
//    Q7 尾題爆點（私語台詞＋派券＋10% 神秘現身）
// ============================================================================

export type DailyItemRole = 'new' | 'due_review' | 'random_review';
export type QuizSlotKind = 'warmup' | 'new' | 'new_spark' | 'review' | 'finale' | 'boss';
export type SpecialVariantKind = 'normal' | 'flash' | 'debate' | 'spot_error';
export type Q3SparkKind = 'taunt' | 'combo_boost';

export interface Q3SparkData {
  kind: Q3SparkKind;
  badge: string;
  line: string;
  bonusAffection: number;
}

export interface DailyQuizItem {
  question: PointQuestion;
  point: KnowledgePoint;
  role: DailyItemRole;
  slotKind: QuizSlotKind;
  slotNumber: number;
  variant: SpecialVariantKind;
  /** 本題由 8 位學姐 Shuffle-Bag 派出嘅出題角色與最新相集立繪（確保圖文聲 100% 一致） */
  stageSenpaiId?: string;
  stageCharacterKey?: string;
  stagePhotoSrc?: string;
  warmupSec?: number;
  doubleAffection?: boolean;
  q3Spark?: Q3SparkData;
  finaleWhisper?: string;
  flashSec?: number;
  debate?: DebateChallenge;
  spotError?: SpotErrorChallenge;
}

export interface DailyQuizPlan {
  mode: 'new_plus_due' | 'new_plus_random' | 'first_new_only' | 'pure_review';
  newPoint: KnowledgePoint | null;
  items: DailyQuizItem[];
  dueReviewCount: number;
  randomReviewCount: number;
  learnedCount: number;
  totalPlayableCount: number;
}

const playableIdSet = new Set(playablePoints.map(p => p.id));

const Q3_TAUNT_LINES: Record<string, readonly string[]> = {
  senpai_gentle_yumi: ['呢題暗藏小伏位呀～答啱我即刻獎你心心！', '平時十個有七個中伏，你睇唔睇穿呀？'],
  senpai_strict_chloe: ['唓，前兩題當送分，呢題過到先算你醒！', '呢題考評局最愛陰人，唔准同我手震！'],
  senpai_speed_kiki: ['節奏加快啦！呢題一眼睇穿就封你做秒殺王！', '嚟料！敢唔敢唔用提示直接秒咗佢？'],
  senpai_night_mina: ['夜靜最易睇漏字眼…試下捉唔捉到個伏位。', '前兩題穩陣，呢題睇你清唔清概念。'],
  senpai_visual_sora: ['焦距校好未？呢題個角度陰好多人㗎～', '喺個腦畫返幅圖，睇你一唔一眼睇穿！'],
  senpai_system_rachel: ['壓力測試開始：呢題係常見漏洞位，小心。', '偵測到高頻陷阱，證明你系統零 bug。'],
  senpai_hype_tasha: ['爆點到！！呢球入樽即刻燃爆成個夜書房！', '熱晒身啦！呢題穩穩拿下佢！'],
  senpai_mind_vivi: ['Marker 喺度設咗局…我賭你睇得穿～', '細味一下呢句字眼，敢唔敢接招？'],
};

const Q3_COMBO_LINES: Record<string, readonly string[]> = {
  senpai_gentle_yumi: ['手感好順呀！呢題答啱額外 +5♥ 加成～'],
  senpai_strict_chloe: ['哼，Combo 火喉啱啱好，答啱額外 +5♥ 俾你！'],
  senpai_speed_kiki: ['連擊加速模式！呢題答啱即送 +5♥！'],
  senpai_night_mina: ['狀態唔錯。呢題觸發 Combo 加成，額外 +5♥。'],
  senpai_visual_sora: ['完美構圖連擊！呢題答啱加碼 +5♥～'],
  senpai_system_rachel: ['連擊效率達標，本題啟動 +5♥ 額外獎勵。'],
  senpai_hype_tasha: ['火熱 Combo！！呢題答啱狂加 +5♥！！'],
  senpai_mind_vivi: ['直覺連線上線中…答啱呢題額外 +5♥～'],
};

const FINALE_WHISPER_LINES: Record<string, string> = {
  senpai_gentle_yumi: '夜深啦…答埋呢最後一題，我有相片同獎券留俾你呀～',
  senpai_strict_chloe: '靜靜雞話你知…呢最後一題過埋，今日份獎券同相我親手派。',
  senpai_speed_kiki: '最後一球衝線！答完我哋即刻去小賣部開張～',
  senpai_night_mina: '枱燈仲暖…清埋呢最後一題，今晚就安心收隊啦。',
  senpai_visual_sora: '最後一張特寫定格！答埋呢題睇下今晩解到邊張相～',
  senpai_system_rachel: '最終檢核點。完成即刻結算今日獎券同 SM-2 紀錄。',
  senpai_hype_tasha: '終點線喺眼前！！轟埋呢最後一題攞齊獎券！',
  senpai_mind_vivi: '感應到今晚有特別緣分…答埋最後一題睇下邊個現身？',
};

function isPointLearned(
  pointId: string,
  completedSet: Set<string>,
  knowledgeStates: Record<string, UserKnowledgeState>
): boolean {
  if (completedSet.has(pointId)) return true;
  const st = knowledgeStates[pointId];
  return Boolean(st && st.srs.repetitions > 0);
}

function shuffleCopy<T>(arr: T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function readForcedVariants(): SpecialVariantKind[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FORCE_VARIANTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const valid = parsed.filter(
      (v): v is SpecialVariantKind => v === 'flash' || v === 'debate' || v === 'spot_error'
    );
    return valid.length > 0 ? valid.slice(0, 2) : null;
  } catch {
    return null;
  }
}

function readForcedQ3Spark(): Q3SparkKind | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FORCE_Q3_SPARK_STORAGE_KEY);
    if (raw === 'taunt' || raw === 'combo_boost') return raw;
    return null;
  } catch {
    return null;
  }
}

function buildFlashQuestion(q: PointQuestion, rng: () => number): PointQuestion {
  const correct = q.options.find(o => o.isCorrect);
  const wrongs = q.options.filter(o => !o.isCorrect);
  if (!correct || wrongs.length === 0) return q;
  const distractor = wrongs[Math.floor(rng() * wrongs.length)];
  const pair = rng() < 0.5 ? [correct, distractor] : [distractor, correct];
  const relettered: PointQuestionOption[] = pair.map((opt, idx) => ({
    ...opt,
    id: idx === 0 ? 'A' : 'B',
  }));
  return {
    ...q,
    expectedTimeSec: FLASH_DURATION_SEC,
    options: relettered,
  };
}

function buildDebateQuestion(debate: DebateChallenge, fallbackPoint: KnowledgePoint): PointQuestion {
  const senpaiA = roster.find(s => s.id === debate.senpaiA.senpaiId);
  const senpaiB = roster.find(s => s.id === debate.senpaiB.senpaiId);
  const nameA = senpaiA?.name ?? '學姐 A';
  const nameB = senpaiB?.name ?? '學姐 B';
  const pt = pointById[debate.pointId] ?? fallbackPoint;
  return {
    qId: `Q_${debate.id}`,
    nodeId: pt.id,
    pointIds: [pt.id],
    unit: pt.unitId,
    tier: 3,
    order: 900,
    expectedTimeSec: 18,
    stem: `雙學姐爭拗：${debate.topic} 你撐邊個？`,
    stemParts: {
      tone: '雙學姐爭拗：',
      body: debate.topic,
      ask: '你撐邊個？',
    },
    hint: debate.conceptNote,
    conceptNote: debate.conceptNote,
    senpaiId: debate.senpaiA.senpaiId,
    options: [
      {
        id: 'A',
        text: `撐 ${nameA}`,
        isCorrect: debate.winner === 'A',
        trapTag: debate.winner === 'A' ? undefined : 'DEBATE_WRONG_SIDE',
        roast: debate.winner === 'A' ? undefined : debate.wrongRoast,
      },
      {
        id: 'B',
        text: `撐 ${nameB}`,
        isCorrect: debate.winner === 'B',
        trapTag: debate.winner === 'B' ? undefined : 'DEBATE_WRONG_SIDE',
        roast: debate.winner === 'B' ? undefined : debate.wrongRoast,
      },
    ],
  };
}

function buildSpotErrorQuestion(spot: SpotErrorChallenge, fallbackPoint: KnowledgePoint): PointQuestion {
  const pt = pointById[spot.pointId] ?? fallbackPoint;
  return {
    qId: `Q_${spot.id}`,
    nodeId: pt.id,
    pointIds: [pt.id],
    unit: pt.unitId,
    tier: 3,
    order: 901,
    expectedTimeSec: 20,
    stem: spot.prompt,
    hint: spot.conceptNote,
    conceptNote: spot.conceptNote,
    senpaiId: spot.senpaiId,
    options: spot.steps.map(step => ({
      id: step.id,
      text: `${step.label}錯`,
      isCorrect: step.isWrongStep,
      trapTag: step.isWrongStep ? undefined : step.trapTag,
      roast: step.isWrongStep ? undefined : step.roast,
    })),
  };
}

function makeQ3Spark(senpaiId: string, rng: () => number): Q3SparkData {
  const forced = readForcedQ3Spark();
  const kind: Q3SparkKind = forced ?? (rng() < 0.5 ? 'taunt' : 'combo_boost');
  if (kind === 'taunt') {
    const pool = Q3_TAUNT_LINES[senpaiId] ?? Q3_TAUNT_LINES.senpai_gentle_yumi;
    const line = pool[Math.floor(rng() * pool.length)];
    return {
      kind: 'taunt',
      badge: '⚡ 學姐挑釁爆點',
      line,
      bonusAffection: 0,
    };
  }
  const pool = Q3_COMBO_LINES[senpaiId] ?? Q3_COMBO_LINES.senpai_gentle_yumi;
  return {
    kind: 'combo_boost',
    badge: `🔥 Combo 加成 +${Q3_COMBO_BONUS_AFFECTION}♥`,
    line: pool[0],
    bonusAffection: Q3_COMBO_BONUS_AFFECTION,
  };
}

export function getFinaleWhisper(senpaiId: string): string {
  return FINALE_WHISPER_LINES[senpaiId] ?? FINALE_WHISPER_LINES.senpai_gentle_yumi;
}

/**
 * 計算「今日抽問」固定 7 題節奏題單：
 * - Q1 暖機（必 T1–T2 易題，10 秒）
 * - Q2–3 新點（Q3 必落爆點：挑釁台詞或 Combo 加成）
 * - Q4–6 重溫（雙倍♥動畫提示＋隨機插入 ≤2 個保鮮花款，爭拗 ≤1 次）
 * - Q7 尾題爆點（私語台詞＋派券＋10% 神秘現身）
 */
export function buildDailyQuizSession(
  profile: UserProfile,
  completedPoints: string[],
  nowMs = Date.now(),
  rng: () => number = Math.random
): DailyQuizPlan {
  const completedSet = new Set(completedPoints);
  const states = profile.knowledgeStates;

  const learnedPoints: KnowledgePoint[] = [];
  const unlearnedPoints: KnowledgePoint[] = [];

  for (const pt of playablePoints) {
    if (isPointLearned(pt.id, completedSet, states)) {
      learnedPoints.push(pt);
    } else {
      unlearnedPoints.push(pt);
    }
  }

  // 1) 按 prereq 依賴挑選今日 1 個新知識點
  let newPoint: KnowledgePoint | null = null;
  if (unlearnedPoints.length > 0) {
    newPoint =
      unlearnedPoints.find(pt => {
        const playablePrereqs = (pt.prereq ?? []).filter(pid => playableIdSet.has(pid));
        return playablePrereqs.every(pid => isPointLearned(pid, completedSet, states));
      }) ?? unlearnedPoints[0];
  }

  const usedQIds = new Set<string>();
  const newPointQs = newPoint ? getQuestionsForPoint(newPoint.id) : [];

  // 2) Q1 暖機：必為 T1–T2 易題（優先從今日新點揀 T1/T2，否則從全庫易題池揀）
  let warmupPick: { question: PointQuestion; point: KnowledgePoint; role: DailyItemRole } | null = null;
  const newEasy = [...newPointQs].filter(q => q.tier <= 2).sort((a, b) => a.tier - b.tier);
  if (newPoint && newEasy.length > 0) {
    warmupPick = { question: newEasy[0], point: newPoint, role: 'new' };
    usedQIds.add(newEasy[0].qId);
  } else {
    const easyPool = allPackQuestions.filter(q => q.tier <= 2 && !usedQIds.has(q.qId));
    if (easyPool.length > 0) {
      const q = easyPool[Math.floor(rng() * Math.min(12, easyPool.length))];
      const pt = pointById[q.pointIds[0]] ?? newPoint ?? playablePoints[0];
      warmupPick = { question: q, point: pt, role: learnedPoints.length > 0 ? 'random_review' : 'new' };
      usedQIds.add(q.qId);
    }
  }

  // 收集關聯依賴 pointIds
  const relatedPointIds = new Set<string>();
  if (newPoint) {
    for (const pid of newPoint.prereq ?? []) relatedPointIds.add(pid);
    for (const q of newPointQs) {
      for (const pid of q.pointIds) {
        if (pid !== newPoint.id) relatedPointIds.add(pid);
      }
    }
  }

  // 3) Q2–Q3 新點題（2 題，優先取新點剩餘題目）
  const newSlotPicks: { question: PointQuestion; point: KnowledgePoint; role: DailyItemRole }[] = [];
  if (newPoint) {
    for (const q of newPointQs) {
      if (newSlotPicks.length >= 2) break;
      if (usedQIds.has(q.qId)) continue;
      usedQIds.add(q.qId);
      newSlotPicks.push({ question: q, point: newPoint, role: 'new' });
    }
  }

  // 4) 找出所有 SM-2 到期重溫點與已學點
  const duePoints = learnedPoints
    .filter(pt => {
      if (newPoint && pt.id === newPoint.id) return false;
      const st = states[pt.id];
      return Boolean(st && st.srs.nextReviewAt <= nowMs);
    })
    .sort((a, b) => {
      const relA = relatedPointIds.has(a.id) ? 0 : 1;
      const relB = relatedPointIds.has(b.id) ? 0 : 1;
      if (relA !== relB) return relA - relB;
      const stA = states[a.id];
      const stB = states[b.id];
      const diff = (stA?.srs.nextReviewAt ?? 0) - (stB?.srs.nextReviewAt ?? 0);
      if (diff !== 0) return diff;
      return (stA?.masteryScore ?? 0.3) - (stB?.masteryScore ?? 0.3);
    });

  const pickFromPoints = (
    points: KnowledgePoint[],
    targetCount: number,
    role: DailyItemRole
  ): { question: PointQuestion; point: KnowledgePoint; role: DailyItemRole }[] => {
    const picked: { question: PointQuestion; point: KnowledgePoint; role: DailyItemRole }[] = [];
    if (points.length === 0 || targetCount <= 0) return picked;

    for (const pt of points) {
      if (picked.length >= targetCount) break;
      const qs = getQuestionsForPoint(pt.id).filter(q => !usedQIds.has(q.qId));
      if (qs.length === 0) continue;
      const chosen = qs[Math.floor(rng() * qs.length)];
      usedQIds.add(chosen.qId);
      picked.push({ question: chosen, point: pt, role });
    }

    if (picked.length < targetCount) {
      for (const pt of points) {
        if (picked.length >= targetCount) break;
        const qs = shuffleCopy(
          getQuestionsForPoint(pt.id).filter(q => !usedQIds.has(q.qId)),
          rng
        );
        for (const chosen of qs) {
          if (picked.length >= targetCount) break;
          usedQIds.add(chosen.qId);
          picked.push({ question: chosen, point: pt, role });
        }
      }
    }
    return picked;
  };

  // 若為全基礎點已清（pure_review），Q2–Q3 亦從到期／已學點補齊
  const reviewableLearned = learnedPoints.filter(p => !newPoint || p.id !== newPoint.id);
  const relatedLearned = reviewableLearned.filter(p => relatedPointIds.has(p.id));
  const otherLearned = shuffleCopy(
    reviewableLearned.filter(p => !relatedPointIds.has(p.id)),
    rng
  );
  const orderedLearnedPool = [...shuffleCopy(relatedLearned, rng), ...otherLearned];

  // 新手未學滿其他點時，用相鄰基礎點補齊 Q4–Q7（保持固定 7 題）
  const adjacentFoundationPool = unlearnedPoints.filter(p => !newPoint || p.id !== newPoint.id);

  if (newSlotPicks.length < 2) {
    const need = 2 - newSlotPicks.length;
    const fill = pickFromPoints(
      duePoints.length > 0 ? duePoints : orderedLearnedPool.length > 0 ? orderedLearnedPool : adjacentFoundationPool,
      need,
      duePoints.length > 0 ? 'due_review' : 'random_review'
    );
    newSlotPicks.push(...fill);
  }

  // 5) Q4–Q6 重溫（3 題）+ Q7 尾題（1 題）= 共 4 題池
  const tailPicks: { question: PointQuestion; point: KnowledgePoint; role: DailyItemRole }[] = [];
  if (duePoints.length > 0) {
    tailPicks.push(...pickFromPoints(duePoints, 4, 'due_review'));
  }
  if (tailPicks.length < 4 && orderedLearnedPool.length > 0) {
    tailPicks.push(...pickFromPoints(orderedLearnedPool, 4 - tailPicks.length, 'random_review'));
  }
  if (tailPicks.length < 4 && adjacentFoundationPool.length > 0) {
    tailPicks.push(...pickFromPoints(adjacentFoundationPool, 4 - tailPicks.length, 'random_review'));
  }
  if (tailPicks.length < 4) {
    tailPicks.push(...pickFromPoints(playablePoints, 4 - tailPicks.length, 'random_review'));
  }

  // 6) 組裝 7 個基礎槽位
  const rawSlots: {
    pick: { question: PointQuestion; point: KnowledgePoint; role: DailyItemRole };
    slotKind: QuizSlotKind;
  }[] = [];

  if (warmupPick) rawSlots.push({ pick: warmupPick, slotKind: 'warmup' });
  if (newSlotPicks[0]) rawSlots.push({ pick: newSlotPicks[0], slotKind: 'new' });
  if (newSlotPicks[1]) rawSlots.push({ pick: newSlotPicks[1], slotKind: 'new_spark' });
  for (let i = 0; i < 3 && tailPicks[i]; i++) {
    rawSlots.push({ pick: tailPicks[i], slotKind: 'review' });
  }
  if (tailPicks[3]) {
    rawSlots.push({ pick: tailPicks[3], slotKind: 'finale' });
  }

  // 7) 決定 Q4–Q6（indices 3, 4, 5）嘅保鮮花款插入（每局 ≤2 個，爭拗 ≤1 次）
  const reviewIndices = rawSlots
    .map((s, idx) => (s.slotKind === 'review' ? idx : -1))
    .filter(idx => idx >= 0);

  const variantAssignments = new Map<number, SpecialVariantKind>();
  const forcedVariants = readForcedVariants();

  if (forcedVariants && reviewIndices.length > 0) {
    let debateUsed = false;
    let assigned = 0;
    for (let i = 0; i < forcedVariants.length && assigned < 2 && i < reviewIndices.length; i++) {
      const v = forcedVariants[i];
      if (v === 'debate' && debateUsed) continue;
      if (v === 'debate') debateUsed = true;
      variantAssignments.set(reviewIndices[i], v);
      assigned++;
    }
  } else if (reviewIndices.length >= 2) {
    // 正常遊玩：從三款保鮮花款隨機抽 2 款唔同花款插入 Q4–Q6（自然保證總數 ≤2、爭拗 ≤1）
    const chosenVariants = shuffleCopy<SpecialVariantKind>(['flash', 'debate', 'spot_error'], rng).slice(0, 2);
    const chosenSlots = shuffleCopy(reviewIndices, rng).slice(0, chosenVariants.length);
    chosenSlots.forEach((slotIdx, i) => {
      variantAssignments.set(slotIdx, chosenVariants[i]);
    });
  }

  // 預選不重複嘅 debate 與 spot_error 題目（只准同知識點，唔准隨機借數學題）
  const pickDebate = (pt: KnowledgePoint): DebateChallenge | undefined => {
    if (DEBATE_BANK.length === 0) return undefined;
    const samePoint = DEBATE_BANK.filter(d => d.pointId === pt.id);
    if (samePoint.length > 0) return samePoint[Math.floor(rng() * samePoint.length)];
    return undefined;
  };

  const pickSpotError = (pt: KnowledgePoint): SpotErrorChallenge | undefined => {
    if (SPOT_ERROR_BANK.length === 0) return undefined;
    const samePoint = SPOT_ERROR_BANK.filter(s => s.pointId === pt.id);
    if (samePoint.length > 0) return samePoint[Math.floor(rng() * samePoint.length)];
    return undefined;
  };

  const defaultSenpaiId = profile.selectedSenpaiId || activeSenpais[0].id;

  const items: DailyQuizItem[] = rawSlots.map(({ pick, slotKind }, idx) => {
    const slotNumber = idx + 1;
    const assignedVariant = variantAssignments.get(idx) ?? 'normal';
    const baseItem: DailyQuizItem = {
      question: pick.question,
      point: pick.point,
      role: pick.role,
      slotKind,
      slotNumber,
      variant: 'normal',
    };

    if (slotKind === 'warmup') {
      baseItem.warmupSec = WARMUP_TARGET_SEC;
    }

    if (slotKind === 'new_spark') {
      const sparkSenpaiId = pick.question.senpaiId ?? defaultSenpaiId;
      baseItem.q3Spark = makeQ3Spark(sparkSenpaiId, rng);
    }

    if (slotKind === 'review') {
      baseItem.doubleAffection = true;
      if (assignedVariant === 'flash') {
        baseItem.variant = 'flash';
        baseItem.flashSec = FLASH_DURATION_SEC;
        baseItem.question = buildFlashQuestion(pick.question, rng);
      } else if (assignedVariant === 'debate') {
        const debate = pickDebate(pick.point);
        if (debate) {
          baseItem.variant = 'debate';
          baseItem.debate = debate;
          baseItem.question = buildDebateQuestion(debate, pick.point);
          baseItem.point = pointById[debate.pointId] ?? pick.point;
        }
      } else if (assignedVariant === 'spot_error') {
        const spot = pickSpotError(pick.point);
        if (spot) {
          baseItem.variant = 'spot_error';
          baseItem.spotError = spot;
          baseItem.question = buildSpotErrorQuestion(spot, pick.point);
          baseItem.point = pointById[spot.pointId] ?? pick.point;
        }
      }
    }

    if (slotKind === 'finale') {
      baseItem.finaleWhisper = getFinaleWhisper(pick.question.senpaiId ?? defaultSenpaiId);
    }

    return baseItem;
  });

  const dueReviewCount = items.filter(i => i.role === 'due_review').length;
  const randomReviewCount = items.filter(i => i.role === 'random_review').length;

  let mode: DailyQuizPlan['mode'];
  if (!newPoint) {
    mode = 'pure_review';
  } else if (dueReviewCount > 0) {
    mode = 'new_plus_due';
  } else if (learnedPoints.length > 0) {
    mode = 'new_plus_random';
  } else {
    mode = 'first_new_only';
  }

  return {
    mode,
    newPoint,
    items,
    dueReviewCount,
    randomReviewCount,
    learnedCount: learnedPoints.length,
    totalPlayableCount: playablePoints.length,
  };
}

/** 完局派發獎券數（1–2 張）：首局必派 2 張；其後答對率 ≥ 80% 派 2 張，否則 1 張 */
export function calcSessionTickets(correctCount: number, totalCount: number, isFirstSession = false): 1 | 2 {
  if (isFirstSession) return FIRST_PACK_TICKETS;
  if (totalCount <= 0) return 1;
  return correctCount / totalCount >= 0.8 ? 2 : 1;
}

// ============================================================================
// 4. 答錯吐槽一句（嚴格 ≤18 字，照 trapTag 出）+ 解伏引導口吻
// ============================================================================

const TRAP_TAG_KEYWORD_ROASTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/LITERAL|MODERN_MEANING/i, '古今異義唔好照字面直譯！'],
  [/WORD_ORDER|VOICE|TYPE/i, '認準文言句式再還原語序！'],
  [/METHOD|GENRE|STRUCT/i, '手法同結構認實原文證據！'],
  [/OPPOSITE|REVERSE/i, '意思啱啱反轉咗，再睇真啲！'],
  [/MIXUP|MOOD|PRONOUN/i, '虛詞語氣要夾埋句尾字睇！'],
  [/POS|CONFUSED|COGNATE/i, '留意詞類活用，唔好硬套本義！'],
  [/TYPO|SHAPE|FILL/i, '睇準原文用字，咪手快寫錯！'],
  [/DEBATE/i, '站錯隊啦！睇真邊邊講得啱！'],
  [/SPOT/i, '呢步冇錯，再捕實邊步出事！'],
];

const SHORT_PERSONA_ROASTS: Record<string, readonly string[]> = {
  senpai_gentle_yumi: ['差少少咋，呢個伏位要記低！', '唔緊要，睇真個定義即刻明！'],
  senpai_strict_chloe: ['唓，又中考評局基本伏位？', '喂！呢步基本功唔准再錯！'],
  senpai_speed_kiki: ['Whoa 手快中伏啦，煞一煞掣！', '捉實個關鍵字，下題秒返佢！'],
  senpai_night_mina: ['停一秒睇清條件，唔好急。', '呢個細節好易漏，記低佢。'],
  senpai_visual_sora: ['構圖偏咗少少，換個角度睇！', '畫多筆草圖就一眼睇穿啦！'],
  senpai_system_rachel: ['偵測到概念漏洞，即刻補返！', '漏咗邊界條件，核對返規則。'],
  senpai_hype_tasha: ['炒粉唔緊要，食招秘笈再衝！', '差一腳咋，記住伏位下球掂！'],
  senpai_mind_vivi: ['中咗 Marker 設嘅陷阱呢～', '睇字眼唔好被帶偏呀！'],
};

const PERSONA_NOTE_LEAD: Record<string, string> = {
  senpai_gentle_yumi: 'Yumi 輕聲提你',
  senpai_strict_chloe: 'Chloe 劃紅線點醒',
  senpai_speed_kiki: 'Kiki 秒殺口訣',
  senpai_night_mina: 'Mina 深夜筆記',
  senpai_visual_sora: 'Sora 視覺解伏',
  senpai_system_rachel: 'Rachel 系統重點',
  senpai_hype_tasha: 'Tasha 打氣解伏',
  senpai_mind_vivi: 'Vivi 讀心拆招',
};

function clampRoast18(line: string): string {
  const clean = line.trim();
  if (clean.length <= 18) return clean;
  return clean.slice(0, 17) + '！';
}

/** 照 trapTag（優先取選項專屬 roast）輸出答錯吐槽一句，嚴格 ≤18 字 */
export function getTrapRoastLine(
  trapTag: string | undefined,
  senpaiId: string,
  optionRoast?: string,
  seed = 0
): string {
  if (optionRoast && optionRoast.trim().length > 0) {
    return clampRoast18(optionRoast);
  }
  if (trapTag) {
    for (const [re, roast] of TRAP_TAG_KEYWORD_ROASTS) {
      if (re.test(trapTag)) return clampRoast18(roast);
    }
  }
  const pool = SHORT_PERSONA_ROASTS[senpaiId] ?? SHORT_PERSONA_ROASTS.senpai_gentle_yumi;
  return clampRoast18(pool[Math.abs(seed) % pool.length]);
}

export function getPersonaComfortLine(senpaiId: string, seed = 0): string {
  return getTrapRoastLine(undefined, senpaiId, undefined, seed);
}

export function getConceptNoteLead(senpaiId: string): string {
  return PERSONA_NOTE_LEAD[senpaiId] ?? '學姐解伏重點';
}

// ============================================================================
// 5. 留低鉤：「下一張相差 N♥」進度計算 + 變臉提示
// ============================================================================

export interface NextPhotoHook {
  nextTitle: string;
  neededAffection: number;
  currentAffection: number;
  targetAffection: number;
  progressPct: number;
  unlockedCount: number;
  totalCount: number;
}

export function getNextPhotoHook(senpai: Senpai, progress: SenpaiProgress): NextPhotoHook | null {
  const unlockables = [...(senpai.unlockables ?? [])].sort(
    (a, b) => a.requiredAffection - b.requiredAffection
  );
  if (unlockables.length === 0) return null;
  const unlockedSet = new Set(progress.unlockedGalleryIds);
  const next = unlockables.find(u => !unlockedSet.has(u.gallery.id));
  if (!next) return null;

  const prevUnlocked = unlockables
    .filter(u => unlockedSet.has(u.gallery.id) && u.requiredAffection <= next.requiredAffection)
    .pop();
  const floorAff = prevUnlocked?.requiredAffection ?? 0;
  const span = Math.max(1, next.requiredAffection - floorAff);
  const progressPct = Math.max(
    4,
    Math.min(99, Math.round(((progress.affection - floorAff) / span) * 100))
  );
  const neededAffection = Math.max(1, next.requiredAffection - progress.affection);

  return {
    nextTitle: next.gallery.title,
    neededAffection,
    currentAffection: progress.affection,
    targetAffection: next.requiredAffection,
    progressPct,
    unlockedCount: unlockedSet.size,
    totalCount: unlockables.length,
  };
}

// ============================================================================
// 6. 每知識點一條 conceptNote（70 基礎點完整覆蓋 + 通用保底）
// ============================================================================

export const DEFAULT_CONCEPT_NOTE =
  '中文概念題唔使急，先捉緊字詞本義、上下文語境同作者用意（記住古今異義最易中伏），再對返選項逐個排走！';

export const POINT_CONCEPT_NOTES: Record<string, string> = {
  CHIN_U07_VOCAB_CONTENT: '古今異義靠上下文對舉捉（如「小學而大遺」小大對照）；「受業」用「受」，千祈唔好手快改「授」！',
  CHIN_U07_VOCAB_FUNC: '「其」「之」「庸」要先判語氣：推測、感嘆定反問；「恥學於師」嘅「恥」係意動＝以……為恥。',
  CHIN_U07_SYNTAX: '語譯前先認句式：者…也＝判斷、「之」夾賓語動詞＝前置要還原、「於」引施事者＝被動。',
  CHIN_U07_STRUCT: '篇章題先搵中心論點（開篇「古之學者必有師」），再睇三組對比點樣支撐論點。',
  CHIN_U07_RHETORIC: '手法題認準證據：兩類人對照＝對比、引孔子＝引用、舉孔子拜師＝舉例，唔好靠估。',
  CHIN_U07_THEME: '主旨題扣實「恥學於師」風氣；「聞道有先後，術業有專攻」＝師生關係相對，唔係師一定贏。',
};

export function getConceptNoteForQuestion(question: PointQuestion, pointId?: string): string {
  if (question.conceptNote && question.conceptNote.trim()) {
    return question.conceptNote.trim();
  }
  const pid = pointId ?? question.pointIds[0] ?? question.nodeId;
  if (pid && POINT_CONCEPT_NOTES[pid]) {
    return POINT_CONCEPT_NOTES[pid];
  }
  if (question.hint && question.hint.trim()) {
    return question.hint.trim();
  }
  return DEFAULT_CONCEPT_NOTE;
}

// ============================================================================
// 7. 偶發神秘現身（未出現過嘅學姐 10% 機會喺完局後現身）
// ============================================================================

export interface MysterySenpaiMeta {
  id: string;
  personaTag: string;
  personaLine: string;
  revealGreeting: string;
  accentColor: string;
}

export const MYSTERY_SENPAI_META: Record<string, MysterySenpaiMeta> = {
  senpai_night_mina: {
    id: 'senpai_night_mina',
    personaTag: '冷艷深夜系',
    personaLine: '深夜枱燈伴讀學姐 · 語氣平靜但一句點醒核心定義',
    revealGreeting: '咁夜仲搭緊車溫書呀？你份堅持幾令人欣賞——下次抽問，我都可以陪你清概念。',
    accentColor: '#A78BFA',
  },
  senpai_visual_sora: {
    id: 'senpai_visual_sora',
    personaTag: '名模視覺系',
    personaLine: '視覺圖解學姐 · 擅長用意象畫面一眼拆穿篇章結構伏位',
    revealGreeting: '哈囉！啱啱留意到你衝關嘅節奏幾有型～以後篇章意象題交俾我同你拆穿佢！',
    accentColor: '#38BDF8',
  },
  senpai_system_rachel: {
    id: 'senpai_system_rachel',
    personaTag: '智性系統系',
    personaLine: '系統整理學姐 · 用遺忘曲線同邏輯結構幫你清零漏洞',
    revealGreeting: '觀察到你嘅 SM-2 學習節奏非常穩定。我正式加入你嘅伴讀名單，幫你優化重溫效率。',
    accentColor: '#34D399',
  },
  senpai_hype_tasha: {
    id: 'senpai_hype_tasha',
    personaTag: '陽光熱血系',
    personaLine: '熱血打氣學姐 · 連擊衝刺幫你將搭車倦意一掃而空',
    revealGreeting: 'Yo！！見到你咁努力抽問清點，我忍唔住衝出嚟同你擊掌！之後一齊衝 5** 呀！',
    accentColor: '#FB923C',
  },
  senpai_mind_vivi: {
    id: 'senpai_mind_vivi',
    personaTag: '空靈讀心系',
    personaLine: '讀心拆招學姐 · 專門睇穿考評局 Marker 陷阱字眼',
    revealGreeting: '剛才感應到你避開咗幾個 Marker 伏位呢…既然咁有緣，以後由我同你拆穿出題人心思。',
    accentColor: '#F472B6',
  },
};

export const MYSTERY_REVEAL_CHANCE = 0.1;

/** 完局後 10% 機會從未出現過嘅學姐中抽出 1 位現身 */
export function rollMysteryReveal(
  revealedSenpais: Record<string, boolean>,
  rng: () => number = Math.random
): { senpai: Senpai; meta: MysterySenpaiMeta } | null {
  const unrevealed = upcomingSenpais.filter(s => !revealedSenpais[s.id]);
  if (unrevealed.length === 0) return null;
  let forceMystery = false;
  if (typeof window !== 'undefined') {
    try {
      forceMystery = window.localStorage.getItem(FORCE_MYSTERY_STORAGE_KEY) === '1';
    } catch {
      forceMystery = false;
    }
  }
  if (!forceMystery && rng() >= MYSTERY_REVEAL_CHANCE) return null;
  const senpai = unrevealed[Math.floor(rng() * unrevealed.length)];
  const meta = MYSTERY_SENPAI_META[senpai.id] ?? {
    id: senpai.id,
    personaTag: senpai.title,
    personaLine: senpai.specialty ?? '新登場伴讀學姐',
    revealGreeting: '你好呀！以後抽問清概念，就由我陪你一齊行啦～',
    accentColor: senpai.themeColor ?? '#F59E0B',
  };
  return { senpai, meta };
}

export function getCompanionSenpai(selectedId: string, revealedSenpais: Record<string, boolean>): Senpai {
  const selectable = getSelectableSenpais(revealedSenpais);
  return selectable.find(s => s.id === selectedId) ?? activeSenpais[0];
}
