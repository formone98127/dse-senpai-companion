// 遊戲數據層：載入 JSON 題庫／學姐名冊／台詞字典，並提供外觀路徑與台詞選取工具
import type { EngineResult, SenpaiMood } from './engine';
import rosterJson from '../../data/senpai_roster.json';
import dialoguesJson from '../../data/senpai_dialogues.json';
import packJson from '../../data/chin_packs/unit_07.json';

export interface GalleryUnlock {
  id: string;
  title: string;
  image: string;
  diary: string;
}
export interface Unlockable {
  unlockLevel: number;
  requiredAffection: number;
  gallery: GalleryUnlock;
  cheatSheetId?: string;
}
export interface Senpai {
  id: string;
  number: string;
  name: string;
  title: string;
  status: 'active' | 'coming_soon';
  themeColor?: string;
  badgeBg?: string;
  personality?: string;
  specialty?: string;
  catchphrase?: string;
  sprites?: Record<string, string>;
  unlockables?: Unlockable[];
}

// 統一處理靜態資源前綴（相容子路徑部署，避免出現 '//' 或重複／漏加 base）
export function assetPath(path: string): string {
  if (!path) return '';
  if (/^(?:[a-z]+:)?\/\//i.test(path) || path.startsWith('data:') || path.startsWith('blob:')) {
    return path;
  }
  const base = (import.meta.env.BASE_URL ?? '/').replace(/\/+$/, '');
  if (base && (path === base || path.startsWith(`${base}/`))) {
    return path;
  }
  const clean = path.replace(/^\/+/, '');
  return `${base}/${clean}`;
}

export const roster: Senpai[] = (rosterJson as { senpais: Senpai[] }).senpais.map(s => ({
  ...s,
  sprites: s.sprites
    ? Object.fromEntries(Object.entries(s.sprites).map(([k, v]) => [k, assetPath(v)]))
    : undefined,
  unlockables: s.unlockables?.map(u => ({
    ...u,
    gallery: { ...u.gallery, image: assetPath(u.gallery.image) },
  })),
}));
export const activeSenpais = roster.filter(s => s.status === 'active');
export const upcomingSenpais = roster.filter(s => s.status === 'coming_soon');

export interface Pack {
  knowledgeNode: {
    nodeId: string;
    topic: string;
    name: string;
    remedialMedia: { videoId: string; videoTitle: string; videoUrl: string; cheatSheetId: string };
  };
  questions: import('./engine').Question[];
  cheatSheets: CheatSheet[];
}
export interface CheatSheet {
  id: string;
  nodeId: string;
  title: string;
  subtitle: string;
  formulas: { label: string; content: string; latex?: string }[];
  trapNotes: string[];
}
const rawPack = packJson as unknown as Pack;
export const pack: Pack = {
  ...rawPack,
  knowledgeNode: {
    ...rawPack.knowledgeNode,
    remedialMedia: {
      ...rawPack.knowledgeNode.remedialMedia,
      videoUrl: assetPath(rawPack.knowledgeNode.remedialMedia.videoUrl),
    },
  },
};
export const questionsByNode = pack.questions;

interface DialogueSet {
  traps: Record<string, string>;
  moods: Record<string, string>;
  actions: Record<string, string>;
}
export const dialogues = dialoguesJson as unknown as Record<string, DialogueSet>;

// 真實 AI 立繪（.webp 832x1024，lustifyXL_v7 生成）與生活照（.webp 3:4）均已上線
export function spritePath(senpai: Senpai, mood: SenpaiMood | 'DEFAULT'): string {
  const raw = senpai.sprites?.[mood] ?? senpai.sprites?.['DEFAULT'] ?? '';
  return assetPath(raw);
}

// 15 張立繪（3 學姐 × 5 基礎表情）於 390×844 手機舞台（~390×249）嘅逐張校準 object-position
export const SPRITE_OBJECT_POSITION: Record<string, string> = {
  // Yumi（溫柔補底型）
  'senpai_gentle_yumi:DEFAULT': '50% 6%',
  'senpai_gentle_yumi:HAPPY_SMILE': '50% 60%',
  'senpai_gentle_yumi:AMAZED_COMBO': '50% 22%',
  'senpai_gentle_yumi:TEASING_TRAP': '50% 30%',
  'senpai_gentle_yumi:WORRIED_BREAK': '50% 80%',

  // Chloe（毒舌學霸型）
  'senpai_strict_chloe:DEFAULT': '50% 56%',
  'senpai_strict_chloe:HAPPY_SMILE': '50% 10%',
  'senpai_strict_chloe:AMAZED_COMBO': '50% 24%',
  'senpai_strict_chloe:TEASING_TRAP': '50% 16%',
  'senpai_strict_chloe:WORRIED_BREAK': '50% 42%',

  // Kiki（實戰秒殺型）
  'senpai_speed_kiki:DEFAULT': '50% 36%',
  'senpai_speed_kiki:HAPPY_SMILE': '50% 44%',
  'senpai_speed_kiki:AMAZED_COMBO': '50% 50%',
  'senpai_speed_kiki:TEASING_TRAP': '50% 24%',
  'senpai_speed_kiki:WORRIED_BREAK': '50% 16%',
};

// 共用同一張立繪嘅派生表情對應回 5 張基礎表情
const MOOD_BASE_ALIAS: Partial<Record<SenpaiMood, SenpaiMood>> = {
  RELIEVED_SMILE: 'HAPPY_SMILE',
  ANNOYED_SPAM: 'TEASING_TRAP',
  ENCOURAGING_VID: 'WORRIED_BREAK',
};

// 超近景大頭立繪（五官垂直跨度 ~57% 超過舞台可見高度 ~52%），配柔焦背景縮放以完整露出五官同下巴
const CLOSEUP_SPRITE_KEYS = new Set<string>([
  'senpai_gentle_yumi:HAPPY_SMILE',
]);

function normalizeMood(mood: SenpaiMood | 'DEFAULT'): SenpaiMood | 'DEFAULT' {
  if (mood === 'DEFAULT') return 'DEFAULT';
  return MOOD_BASE_ALIAS[mood] ?? mood;
}

export function spriteObjectPosition(senpaiId: string, mood: SenpaiMood | 'DEFAULT'): string {
  const key = `${senpaiId}:${normalizeMood(mood)}`;
  return SPRITE_OBJECT_POSITION[key] ?? '50% 20%';
}

export function isCloseupSprite(senpaiId: string, mood: SenpaiMood | 'DEFAULT'): boolean {
  return CLOSEUP_SPRITE_KEYS.has(`${senpaiId}:${normalizeMood(mood)}`);
}

export function galleryPath(image: string): string {
  return assetPath(image);
}

export function getDialogue(senpaiId: string, result: EngineResult): string {
  const set = dialogues[senpaiId];
  if (!set) return '';
  if (result.triggeredTrapTag && !result.isCorrect) {
    const trapLine = set.traps[result.triggeredTrapTag];
    if (trapLine) return trapLine;
  }
  if (result.nextAction !== 'NEXT_QUESTION') {
    const actionLine = set.actions[result.nextAction];
    if (actionLine) return actionLine;
  }
  return set.moods[result.senpaiMood] ?? set.moods['DEFAULT'] ?? '';
}

export function moodLabel(mood: SenpaiMood | 'DEFAULT'): string {
  const map: Record<string, string> = {
    DEFAULT: '😊',
    HAPPY_SMILE: '😄',
    AMAZED_COMBO: '🤩',
    TEASING_TRAP: '😤',
    WORRIED_BREAK: '😟',
    ANNOYED_SPAM: '🙄',
    ENCOURAGING_VID: '📺',
    RELIEVED_SMILE: '😌',
  };
  return map[mood] ?? '😊';
}
