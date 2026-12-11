// 知識地圖與 20 單位題庫載入層（獨立於 gameData.ts 與 engine.ts）
import type { EngineResult, Question, QuestionOption, Tier } from './engine';
import { getDialogue, roster, type Senpai } from './gameData';
import coreMapJson from '../../data/chin_core_map.json';
import packsIndexJson from '../../data/packs/index.json';

export interface KnowledgePoint {
  id: string;
  cacg: string;
  name: string;
  nf: boolean;
  enrichment: boolean;
  levelTier?: 'core' | 'star';
  ks3_foundation?: boolean;
  notes?: string[];
  examples?: string[];
  prereq?: string[];
  unitId: string;
  unitNumber: number;
  unitName: string;
}

export interface KnowledgeUnit {
  id: string;
  unitNumber: number;
  cacgUnit?: number | string;
  name: string;
  category: string;
  paperScope?: string;
  hours?: number;
  enrichment: boolean;
  points: KnowledgePoint[];
}

export interface StemParts {
  tone: string;
  body: string;
  ask: string;
}

export interface PointQuestionOption extends QuestionOption {
  roast?: string;
}

export interface QuestionExcerpt {
  text: string;
  source?: string;
  highlightTarget?: string;
  isOriginalText?: boolean;
}

export interface PointQuestion extends Omit<Question, 'options'> {
  order: number;
  isBoss?: boolean;
  pointIds: string[];
  unit: string;
  senpaiId?: string | null;
  conceptNote?: string;
  stemParts?: StemParts;
  questionType?: string;
  passageId?: string | null;
  excerpt?: QuestionExcerpt;
  options: PointQuestionOption[];
}

interface RawPackFile {
  schemaVersion: string;
  unitNumber: number;
  unit: string;
  unitName: string;
  cacgUnit: number | string;
  enrichment: boolean;
  pointIds: string[];
  questions: PointQuestion[];
}

interface RawMapUnit {
  id: string;
  cacgUnit?: number | string;
  name: string;
  category: string;
  paperScope?: string;
  hours?: number;
  enrichment?: boolean;
  points: {
    id: string;
    cacg?: string;
    refCode?: string;
    name: string;
    levelTier?: 'core' | 'star';
    nf?: boolean;
    enrichment?: boolean;
    ks3_foundation?: boolean;
    notes?: string[];
    examples?: string[];
    prereq?: string[];
  }[];
}

// 載入所有中文科單位題庫 JSON
const packModules = import.meta.glob('../../data/chin_packs/unit_*.json', { eager: true }) as Record<
  string,
  { default: RawPackFile } | RawPackFile
>;

export const unitPacks: RawPackFile[] = Object.values(packModules)
  .map(m => ('default' in m ? m.default : m))
  .sort((a, b) => a.unitNumber - b.unitNumber);

export const packsIndex = packsIndexJson;

export const knowledgeUnits: KnowledgeUnit[] = (coreMapJson.units as RawMapUnit[]).map((u, idx) => {
  const unitNumber = idx + 1;
  return {
    id: u.id,
    unitNumber,
    cacgUnit: u.cacgUnit,
    name: u.name,
    category: u.category,
    paperScope: u.paperScope,
    hours: u.hours,
    enrichment: Boolean(u.enrichment),
    points: u.points.map(p => ({
      id: p.id,
      cacg: p.refCode ?? p.cacg ?? '',
      name: p.name,
      levelTier: p.levelTier,
      nf: Boolean(p.nf),
      enrichment: Boolean(p.enrichment),
      ks3_foundation: Boolean(p.ks3_foundation),
      notes: p.notes,
      examples: p.examples,
      prereq: p.prereq,
      unitId: u.id,
      unitNumber,
      unitName: u.name,
    })),
  };
});

export const allPoints: KnowledgePoint[] = knowledgeUnits.flatMap(u => u.points);

export const pointById: Record<string, KnowledgePoint> = Object.fromEntries(
  allPoints.map(p => [p.id, p])
);

export const allPackQuestions: PointQuestion[] = unitPacks
  .flatMap(p => p.questions)
  .sort((a, b) => (a.tier - b.tier) || ((a.order ?? 0) - (b.order ?? 0)));

const questionsByPrimaryPoint: Record<string, PointQuestion[]> = {};
const questionsByAnyPoint: Record<string, PointQuestion[]> = {};
const questionsByUnit: Record<string, PointQuestion[]> = {};

for (const q of allPackQuestions) {
  const primary = q.pointIds[0] ?? q.nodeId;
  (questionsByPrimaryPoint[primary] ??= []).push(q);
  for (const pid of q.pointIds) {
    (questionsByAnyPoint[pid] ??= []).push(q);
  }
  (questionsByUnit[q.unit] ??= []).push(q);
}

/** 取得該知識點的練習題（依 tier 與 order 由淺入深排序） */
export function getQuestionsForPoint(pointId: string): PointQuestion[] {
  const primary = questionsByPrimaryPoint[pointId] ?? [];
  const list = primary.length > 0 ? primary : (questionsByAnyPoint[pointId] ?? []);
  return [...list].sort((a, b) => (a.tier - b.tier) || ((a.order ?? 0) - (b.order ?? 0)));
}

/** 取得指定難度層級（L0–L4）全部題目（依 order 排序） */
export function getQuestionsForTier(tier: Tier): PointQuestion[] {
  return allPackQuestions
    .filter(q => q.tier === tier)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/** 取得該知識點於已解鎖最高難度內的練習題（避免硬推未解鎖深題） */
export function getQuestionsForPointUpToTier(pointId: string, maxTier: Tier): PointQuestion[] {
  const qs = getQuestionsForPoint(pointId);
  const allowed = qs.filter(q => q.tier <= maxTier);
  return allowed.length > 0 ? allowed : qs.slice(0, 3);
}

/** 取得該點或同單位指定 Tier 的補底／拆解題（供降維狀態機切換） */
export function getFallbackTierQuestion(pointId: string, targetTier: Tier): PointQuestion | null {
  const ptQs = getQuestionsForPoint(pointId);
  const direct = ptQs.find(q => q.tier === targetTier);
  if (direct) return direct;

  const pt = pointById[pointId];
  if (pt) {
    const unitTier = (questionsByUnit[pt.unitId] ?? []).find(q => q.tier === targetTier);
    if (unitTier) return unitTier;
  }
  // 最後保底：取該點最低難度題
  return [...ptQs].sort((a, b) => a.tier - b.tier)[0] ?? null;
}

export const playablePoints: KnowledgePoint[] = allPoints.filter(
  p => getQuestionsForPoint(p.id).length > 0
);

export const DEFAULT_POINT_ID = playablePoints[0]?.id ?? 'CHIN_U07_VOCAB_CONTENT';

// ============================================================================
// 完成知識點打勾紀錄 (localStorage)
// ============================================================================

// 中文漸進版（/dse-senpai-chin2）獨立存檔 key，避免與舊站衝突
export const COMPLETED_POINTS_STORAGE_KEY = 'dse_senpai_chin2_completed_points_v1';

export function loadCompletedPoints(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMPLETED_POINTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && Boolean(pointById[id]));
  } catch {
    return [];
  }
}

export function saveCompletedPoints(ids: string[]): void {
  if (typeof window === 'undefined') return;
  const unique = Array.from(new Set(ids));
  window.localStorage.setItem(COMPLETED_POINTS_STORAGE_KEY, JSON.stringify(unique));
}

// ============================================================================
// 8 位學姐查找與台詞保底（支援 Mina / Sora / Rachel / Tasha / Vivi 出場）
// ============================================================================

export function findSenpaiById(id?: string | null): Senpai | undefined {
  if (!id) return undefined;
  return roster.find(s => s.id === id);
}

const EXTRA_SENPAI_LINES: Record<string, { default: string; correct: string; amazed: string; wrong: string; spam: string }> = {
  senpai_night_mina: {
    default: '開盞枱燈靜心睇題，呢個文言重點我陪你慢慢搞掂。',
    correct: '嗯，步步穩陣，深夜溫書都有好回報。',
    amazed: '咁快就睇穿字詞本義？唔錯，你可以早少少瞓啦。',
    wrong: '唔使急，停一秒睇清楚原文上下文同加點字。',
    spam: '亂撳唔會幫你早啲收隊，靜返落嚟再睇題。',
  },
  senpai_visual_sora: {
    default: '鏡頭對準！喺個腦重現原文畫面，呢題一望即穿～',
    correct: '畫面感滿分！文意脈絡清晰到好似黃金比例咁靚！',
    amazed: '秒殺級視角！你簡直同我一樣一眼睇穿篇文結構！',
    wrong: '重睇一次引文先～焦點偏咗少少就會中伏㗎啦！',
    spam: '喂喂咪盲撳，對準焦距睇清題目先出手！',
  },
  senpai_system_rachel: {
    default: '按步驟拆清字義同句式，呢個知識點可以零失誤拿下。',
    correct: '邏輯嚴密，語境同答案完全吻合，已記入系統。',
    amazed: '判讀效率同準確率俱佳，接近 5** 標準表現。',
    wrong: '檢查返古今異義同句式標誌，錯誤往往藏喺小細節。',
    spam: '作答時間低於閾值，請冷靜審題避免無效猜測。',
  },
  senpai_hype_tasha: {
    default: 'Yo！熱好身就衝爆呢一關啦，Let’s go！',
    correct: 'Nice shot！！手感火熱咪停低，繼續連擊！',
    amazed: '神速全中！！呢個節奏簡直係全場 MVP 呀！',
    wrong: '唔緊要！當熱身失誤，深呼吸再上一定掂！',
    spam: '嘩慢少少慢少少！衝刺都要望清楚題目呀！',
  },
  senpai_mind_vivi: {
    default: '深呼吸…我已經睇穿出題人想喺邊度設伏，跟直覺細心睇。',
    correct: '果然冇令我失望，你都睇穿咗 Marker 嘅心思呢～',
    amazed: '心有靈犀呀…呢題咁快就避開晒所有陷阱！',
    wrong: '差一點點就避過個伏啦，再細味一下題幹字眼？',
    spam: '讀心術都幫唔到亂撳㗎，靜落嚟感受條題目先～',
  },
};

export function getAnySenpaiDialogue(senpaiId: string, result?: EngineResult): string {
  const fromBase = result
    ? getDialogue(senpaiId, result)
    : getDialogue(senpaiId, { senpaiMood: 'DEFAULT', nextAction: 'NEXT_QUESTION' } as EngineResult);
  if (fromBase) return fromBase;

  const extra = EXTRA_SENPAI_LINES[senpaiId];
  if (!extra) return '加油！細心睇清楚題目同每個選項嘅伏位呀～';
  if (!result) return extra.default;
  if (result.grade === 'SPAM') return extra.spam;
  if (!result.isCorrect) return extra.wrong;
  if (result.senpaiMood === 'AMAZED_COMBO') return extra.amazed;
  return extra.correct;
}
