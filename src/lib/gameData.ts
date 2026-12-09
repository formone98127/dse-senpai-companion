// 遊戲數據層：載入 JSON 題庫／學姐名冊／台詞字典，並提供外觀路徑與台詞選取工具
import type { EngineResult, SenpaiMood } from './engine';
import rosterJson from '../../data/senpai_roster.json';
import dialoguesJson from '../../data/senpai_dialogues.json';
import packJson from '../../data/math_quad_03_pack.json';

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
  cheatSheetId: string;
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

export const roster = (rosterJson as { senpais: Senpai[] }).senpais;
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
  formulas: { label: string; latex: string }[];
  trapNotes: string[];
}
export const pack = packJson as unknown as Pack;
export const questionsByNode = pack.questions;

interface DialogueSet {
  traps: Record<string, string>;
  moods: Record<string, string>;
  actions: Record<string, string>;
}
export const dialogues = dialoguesJson as unknown as Record<string, DialogueSet>;

// 真實 AI 立繪已上線（.webp 600x800，lustifyXL_v7 生成）；生活照仍用佔位 .svg
export function spritePath(senpai: Senpai, mood: SenpaiMood | 'DEFAULT'): string {
  const raw = senpai.sprites?.[mood] ?? senpai.sprites?.['DEFAULT'] ?? '';
  return raw || raw.replace(/\.webp$/, '.svg');
}
export function galleryPath(image: string): string {
  return image.replace(/\.webp$/, '.svg');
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
