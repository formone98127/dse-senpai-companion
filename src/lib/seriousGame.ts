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
import specialModesJson from '../../data/special_modes.json';

// ============================================================================
// 1. 認真版專屬遊戲進度存檔（獨立 key，與 /demo 互不干擾）
// ============================================================================

export const PROFILE_STORAGE_KEY = 'dse_senpai_companion_profile_v1';
export const SERIOUS_META_STORAGE_KEY = 'dse_senpai_serious_meta_v1';
export const FORCE_VARIANTS_STORAGE_KEY = 'dse_senpai_force_variants_v1';
export const FORCE_Q3_SPARK_STORAGE_KEY = 'dse_senpai_force_q3_spark_v1';
export const FORCE_MYSTERY_STORAGE_KEY = 'dse_senpai_force_mystery_v1';

export const DAILY_SESSION_SIZE = 7;
export const WARMUP_TARGET_SEC = 10;
export const FLASH_DURATION_SEC = 8;
export const FLASH_BONUS_AFFECTION = 2;
export const DEBATE_BONUS_AFFECTION = 3;
export const Q3_COMBO_BONUS_AFFECTION = 5;
export const FIRST_PACK_MIN_PHOTOS = 2;
export const FIRST_PACK_TICKETS = 2;

export interface SeriousMetaState {
  raffleTickets: number;
  canteenSpent: number;
  revealedSenpais: Record<string, boolean>;
  dailySessionsCompleted: number;
  lastSessionDate?: string;
  earlyCorrectCount: number;
  firstPhotoCelebrated: boolean;
  firstPackGranted: boolean;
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
    };
  } catch {
    return createDefaultSeriousMeta();
  }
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
export type QuizSlotKind = 'warmup' | 'new' | 'new_spark' | 'review' | 'finale';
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

  // 預選不重複嘅 debate 與 spot_error 題目
  const pickDebate = (pt: KnowledgePoint): DebateChallenge | undefined => {
    if (DEBATE_BANK.length === 0) return undefined;
    const samePoint = DEBATE_BANK.filter(d => d.pointId === pt.id);
    if (samePoint.length > 0) return samePoint[Math.floor(rng() * samePoint.length)];
    return DEBATE_BANK[Math.floor(rng() * DEBATE_BANK.length)];
  };

  const pickSpotError = (pt: KnowledgePoint): SpotErrorChallenge | undefined => {
    if (SPOT_ERROR_BANK.length === 0) return undefined;
    const samePoint = SPOT_ERROR_BANK.filter(s => s.pointId === pt.id);
    if (samePoint.length > 0) return samePoint[Math.floor(rng() * samePoint.length)];
    return SPOT_ERROR_BANK[Math.floor(rng() * SPOT_ERROR_BANK.length)];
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
  [/SIGN|FLIP|NEG|MINUS/i, '正負號又反轉漏睇啦！'],
  [/ZERO|DIV|DENOM/i, '小心除以零會漏根呀！'],
  [/BRACKET|EXPAND|MIDDLE/i, '拆括號漏咗中間項啦！'],
  [/VERTEX|AXIS|SHIFT/i, '頂點式括號內要反號呀！'],
  [/DELTA|DISC|ROOT/i, '判別式符號睇清楚啲！'],
  [/FACTOR|REM/i, '令除式等於零先代數！'],
  [/DIRECT|INVERSE|PARTIAL|JOINT|VAR/i, '變分常數同關係撈亂咗！'],
  [/SLOPE|PERP|PAR|LINE|INCLIN/i, '斜率公式同符號記漏啦！'],
  [/ARC|CHORD|CIRCLE|CYCLIC|SEMI|ANG/i, '圓定理對準同一段弧呀！'],
  [/LOCUS|DIST/i, '畫幅草圖睇清軌跡兩邊！'],
  [/TRIG|CAST|QUADRANT|SIN|COS|TAN/i, '用 CAST 睇齊兩個象限！'],
  [/SORT|MEDIAN|IQR|RANGE|SD|VAR|BOX/i, '離差數據要先由細排到大！'],
  [/SAMPLE|MISUSE|AXIS|SURVEY|BIAS/i, '睇穿統計圖截軸陷阱呀！'],
  [/COUNTER|PROOF|MODEL|DOMAIN/i, '搵一個反例就推翻到啦！'],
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
  '做概念題唔使急住狂計，先捉緊定義、符號方向同埋隱含條件（例如分母／最高次項係數唔可以係 $0$）就唔會中伏！';

export const POINT_CONCEPT_NOTES: Record<string, string> = {
  MATH_QUAD_SOLVE_FACTOR: '因式法一定要右邊等於 $0$ 先用零積性質，千祈唔可以兩邊約走含 $x$ 嘅公因式（會漏根）！',
  MATH_QUAD_BUILD_FROM_ROOTS: '已知兩根 $\\alpha, \\beta$，方程必寫成 $k(x - \\alpha)(x - \\beta) = 0$（$k \\ne 0$），括號內符號同根相反！',
  MATH_QUAD_SOLVE_GRAPH: '二次方程 $ax^2 + bx + c = 0$ 嘅實根就係拋物線 $y = ax^2 + bx + c$ 同 $x$ 軸交點嘅 $x$ 坐標。',
  MATH_QUAD_SOLVE_FORMULA: '套二次公式前必先整理成標準式 $ax^2 + bx + c = 0$，負係數代入一定要加括號！',
  MATH_QUAD_DISCRIMINANT_NATURE: '判別式 $\\Delta = b^2 - 4ac$：$>0$ 兩相異實根、$=0$ 一重根、$<0$ 沒有實根（唔好漏講「實」字）。',
  MATH_QUAD_DISCRIMINANT_PARAM: '見到「二次方程有實根」，除咗寫 $\\Delta \\ge 0$，仲要檢查 $x^2$ 係數唔可以等於 $0$！',
  MATH_QUAD_WORD_PROB: '應用題解出兩個根之後，一定要用現實條件（長度／時間／人數 $>0$）檢驗並捨去不合理解。',
  MATH_QUAD_NUM_SYSTEM: '有理數可寫成分數（包括循環小數）；不循環無限小數（如 $\\pi, \\sqrt{2}$）先係無理數。',
  MATH_FUNC_CONCEPT: '函數定義核心：每個輸入 $x$ 只可對應「唯一一個」輸出 $y$（垂直線測試最多一個交點）。',
  MATH_FUNC_NOTATION_EVAL: '圖像經過點 $(a, b)$ 就直接等於 $f(a) = b$；代入負數到 $f(x)$ 記住幫整個負數加括號。',
  MATH_FUNC_QUAD_OPEN_INTERCEPT: '拋物線 $y = ax^2 + bx + c$：$a$ 定開口方向，$c$ 係 $y$ 截距，$\\Delta$ 定同 $x$ 軸有幾多個交點。',
  MATH_FUNC_QUAD_VERTEX_AXIS: '頂點式 $y = a(x - h)^2 + k$ 嘅頂點係 $(h, k)$、對稱軸係 $x = h$——記住 $h$ 要反號、$k$ 唔反號！',
  MATH_FUNC_QUAD_GRAPH_EXTREMUM: '開口向上（$a>0$）喺頂點取極小值；開口向下（$a<0$）喺頂點取極大值，極值係頂點嘅 $y$ 坐標！',
  MATH_POLY_DIV: '除法算式 $P(x) = D(x)Q(x) + R(x)$ 中，餘式次數必嚴格低於除式次數，排列同補零項好關鍵。',
  MATH_POLY_REM_THM: '餘式定理：$f(x)$ 除以 $ax - b$ 嘅餘數就係 $f\\left(\\frac{b}{a}\\right)$，令除式等於 $0$ 即搵到代入值！',
  MATH_POLY_REM_QUAD_DIV: '除以二次式時，餘式最多係一次式 $Ax + B$，可以設商式同代入除式嘅根消走 $Q(x)$！',
  MATH_POLY_FACTOR_THM: '因式定理係餘式定理特例：$ax - b$ 係因式 $\\iff f\\left(\\frac{b}{a}\\right) = 0$（餘數為零）。',
  MATH_POLY_FACTOR_CUBIC: '立方和差口訣：$a^3 \\pm b^3 = (a \\pm b)(a^2 \\mp ab + b^2)$，記住中間項係 $\\mp ab$ 唔係 $2ab$！',
  MATH_VAR_DIRECT: '正變 $y = kx$ 係「同比例倍增」：兩個量嘅比值 $\\frac{y}{x} = k$ 保持常數，唔係加固定常數。',
  MATH_VAR_INVERSE: '反變 $y = \\frac{k}{x}$ 係「積為常數」$xy = k$：$x$ 變 $2$ 倍，$y$ 就變一半！',
  MATH_VAR_GRAPH: '正變圖像係過原點 $(0, 0)$ 嘅直線；反變圖像係唔會掂到兩條坐標軸嘅雙曲線。',
  MATH_VAR_JOINT: '聯變只需設「一個」總常數 $k$（如 $z = kxy$），千祈唔好每個變量各設一個 $k$！',
  MATH_VAR_PARTIAL: '部分變係兩部分相加，必須設「兩個獨立非零常數」$k_1, k_2$，例如 $y = k_1 + k_2 x$！',
  MATH_INEQLP_COMP_AND: '「和（AND）」係取交集（重疊部分），兩個條件要同時滿足先算解。',
  MATH_INEQLP_COMP_OR: '「或（OR）」係取聯集（合併全部），只要滿足其中一邊就成立。',
  MATH_INEQLP_TRIANGLE: '三角形三邊必滿足「兩邊之和 $>$ 第三邊」，即第三邊長度嚴格夾喺「兩邊之差」同「兩邊之和」之間。',
  MATH_INEQLP_QUAD_GRAPH: '解二次不等式先令 $x^2$ 係數為正（開口向上）：$>0$ 取兩側（大過大、細過細），$<0$ 取中間！',
  MATH_GRAPH_COMPARE_F: '辨識圖像靠三大特徵：直線（一次）、拋物線（二次）、波浪週期（三角）同水平線（常值）。',
  MATH_GRAPH_SOLVE_EQ: '用圖像解 $f(x) = k$ 就係畫水平線 $y = k$，讀出佢同曲線交點嘅 $x$ 坐標！',
  MATH_GRAPH_SOLVE_INEQ: '解 $f(x) \\ge k$ 睇曲線位於 $y = k$「上方連線上」嘅 $x$ 區間；嚴格 $>$ 就唔包交點！',
  MATH_LINE_EQUATION_FIND: '求直線方程只要搵齊「一點＋斜率」或「斜率＋$y$ 截距」，代入點斜式或斜截式最穩陣。',
  MATH_LINE_FEATURES: '把一般式 $Ax + By + C = 0$ 化為 $y = mx + c$，一眼讀晒斜率 $m = -\\frac{A}{B}$ 同 $y$ 截距 $c$！',
  MATH_LINE_PAR_PERP: '平行線斜率相等（$m_1 = m_2$）；垂直線斜率相乘等於 $-1$（口訣：倒數加負號）！',
  MATH_LINE_INCLINATION: '斜率 $m = \\tan \\theta$（$\\theta$ 係同正 $x$ 軸逆時針夾角）：銳角斜率正、鈍角斜率負、$90^\\circ$ 無定義。',
  MATH_LINE_INTERSECT: '比較兩直線斜率同截距：斜率唔同唯一交點；斜率同但截距唔同就平行無解；兩樣都同就重合無限解！',
  MATH_CIRCPROP_CHORD_BISECT: '圓心垂直於弦必平分弦；反過嚟連去弦中點亦垂直於弦（前提：條弦唔係直徑！）。',
  MATH_CIRCPROP_CHORD_DIST: '同圓內「弦越長、離圓心越近」；等長弦必同圓心等距，反之亦然。',
  MATH_CIRCPROP_ARC_CHORD: '同圓或等圓入面，弧長、圓心角、圓周角成正比；等弧對等弦，但留意「弧變兩倍，弦唔會變兩倍」！',
  MATH_CIRCPROP_ANG_CENTER: '圓心角等於同弧所對圓周角嘅兩倍——記住要對準「同一段弧」，優弧對應嘅係反角圓心角！',
  MATH_CIRCPROP_ANG_SAME_SEG: '同弓形內嘅圓周角一定相等，而且弧長比例直接等於所對圓周角比例！',
  MATH_CIRCPROP_ANG_SEMICIRC: '見到直徑即刻諗「半圓上圓周角 $= 90^\\circ$」；反之直角圓周角所對嘅弦必係直徑！',
  MATH_CIRCPROP_CYCLIC_PROP: '圓內接四邊形兩大武器：對角之和 $= 180^\\circ$、外角 $=$ 內對角（四隻頂點必須全喺圓周上！）。',
  MATH_LOCUS_CONCEPT: '軌跡係「所有滿足指定幾何條件嘅點所組成嘅集合（路徑）」，唔係單單一兩點。',
  MATH_LOCUS_DESC_POINT: '與一定點等距嘅軌跡係「圓」；與兩定點等距嘅軌跡係「垂直平分線」！',
  MATH_LOCUS_DESC_LINE: '與一直線等距嘅軌跡係「兩條平行線」；與兩相交直線等距係「兩條互相垂直嘅角平分線」！',
  MATH_LOCUS_EQ_LINE: '設動點 $P(x, y)$ 再把幾何條件（如 $PA = PB$）寫成距離公式平方化簡，就會出到軌跡方程。',
  MATH_LOCUS_EQ_CIRC_PARAB: '距離定點常數出圓方程；到定點與定直線等距出拋物線——記住設 $P(x, y)$ 後兩邊平方去根號。',
  MATH_CIRCEQ_STD_GEN: '圓嘅標準式 $(x - h)^2 + (y - k)^2 = r^2$：圓心 $(h, k)$ 記得反號，右邊係 $r^2$ 唔係 $r$！',
  MATH_CIRCEQ_THREE_PTS: '不共線三點可唯一確定一個圓；切於兩坐標軸時，圓心到兩軸距離都等於半徑 $r$。',
  MATH_CIRCEQ_FEATURES: '讀一般式圓心前，必先確保 $x^2, y^2$ 係數都係 $1$！再睇 $PG$ 同 $r$ 比較圓內／圓上／圓外。',
  MATH_TRIG_ANY_ANGLE: '用 CAST 口訣睇四象限正負號：I 全正、II 只 $\\sin$ 正、III 只 $\\tan$ 正、IV 只 $\\cos$ 正。',
  MATH_TRIG_REDUCE_ID: '化簡三角角口訣：「奇變偶不變，符號看象限」（$90^\\circ, 270^\\circ$ 變函數名，$180^\\circ, 360^\\circ$ 唔變）。',
  MATH_TRIG_FUNC_GRAPH: '$\\sin x, \\cos x$ 永遠夾喺 $[-1, 1]$ 之間、週期 $360^\\circ$；留意負係數會令極大極小值反轉！',
  MATH_TRIG_EQ_BASIC: '解 $0^\\circ$ 至 $360^\\circ$ 三角方程要先由正負號定出「兩個象限」，千祈唔好只寫參考角一個解！',
  MATH_DISP_CONCEPT: '離差量度數據「分散程度」，同平均值高低無關；全部數據相同時，所有離差度量都等於 $0$。',
  MATH_DISP_RANGE_IQR_UNGRP: '搵分佈域同四分位數之前，第一步必定係把數據「由小至大排序」，而且離差永不為負！',
  MATH_DISP_RANGE_IQR_GRP: '從累積頻數曲線讀 $Q_1, Q_3$ 要用總頻數 $N$ 嘅 $25\\%$ 同 $75\\%$ 位置，再相減得 $\\text{IQR} = Q_3 - Q_1$。',
  MATH_DISP_BOXPLOT: '框線圖五數順序係「最小、$Q_1$、中位數、$Q_3$、最大」：箱嘅闊度就係 $\\text{IQR}$，全長係分佈域！',
  MATH_DISP_SD_VAR_UNGRP: '方差等於標準差嘅平方（$\\text{Var} = \\sigma^2$），標準差同原數據同單位，而且 $0 < \\sigma < 1$ 時方差反而較細！',
  MATH_DISP_SD_VAR_GRP: '分組數據用「組中點」代表全組計算標準差，得出嘅只係「估計值（近似值）」而非精確值。',
  MATH_DISP_COMPARE_CHOICE: '數據含極端值時，用四分位數間距（IQR）最穩陣，因為分佈域同標準差都會俾極端值拉歪！',
  MATH_DISP_EFFECT_INSERT_DEL: '喺數據集加一個等於平均值嘅數，分佈域不變而標準差會變細；刪去極端值會令離差收細。',
  MATH_STATUSE_SAMPLING: '概率抽樣確保每個個體都有已知非零中選機會；方便抽樣或網上自願投票屬於非概率抽樣，易有偏差！',
  MATH_STATUSE_QUESTIONNAIRE: '問卷選項一定要「互斥（唔重疊）」兼「窮盡（無遺漏）」，題目字眼亦唔可以帶有引導性。',
  MATH_STATUSE_MISUSE: '睇穿誤導統計圖兩大招：檢查「縱軸有冇截斷（唔由 $0$ 開始）」同埋「圖形邊長放大令面積變平方倍」！',
  MATH_STATUSE_EVAL_REPORT: '評估調查報告要睇清：樣本大細、抽樣方式係咪隨機、回應率同機構有冇利益衝突，唔好淨睇標題數字！',
  MATH_ADVAPP_SURVEY_GRAPH: '解讀生活圖像捉實兩軸意義同「斜率＝變化率」：水平線代表唔變，下窄上闊注水斜率會先陡後緩！',
  MATH_ADVINQ_MODELING_FORMULATE: '數學建模第一步係先作合理簡化假設並清晰界定變量同條件，而唔係一開始就追求完美細節。',
  MATH_ADVINQ_MODELING_VALIDATE: '建模計完數唔算完：必須檢驗模型嘅有效定義域同現實限制（例如唔可能無限降溫到負數），有偏差要修正參數。',
  MATH_ADVINQ_CONJECTURE_COMM: '試幾個特例只係「歸納猜想」，搵到「一個反例」就足以推翻命題，要嚴格證明先算成立！',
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
    personaLine: '視覺圖解學姐 · 擅長用草圖一眼拆穿幾何同坐標伏位',
    revealGreeting: '哈囉！啱啱留意到你清概念嘅速度幾有型～以後圖像題交俾我同你畫穿佢！',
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
