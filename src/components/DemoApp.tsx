import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import MathText from './MathText';
import RemedialModal from './RemedialModal';
import IntruderOverlay from './IntruderOverlay';
import RushMode, { RUSH_AFFECTION_PER_HIT } from './RushMode';
import RollingNumber from './RollingNumber';
import GalleryLightbox, { type LightboxPhoto } from './GalleryLightbox';
import FirstPhotoToast, { type FirstPhotoToastData } from './FirstPhotoToast';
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
  roster,
  activeSenpais,
  upcomingSenpais,
  dialogues,
  assetPath,
  spritePath,
  spriteObjectPosition,
  isCloseupSprite,
  galleryPath,
  getDialogue,
  pack,
  type GalleryUnlock,
  type Senpai,
} from '../lib/gameData';
import { deterministicShuffle } from '../lib/shuffle';
import { EARLY_BOOST_BONUS, EARLY_BOOST_CORRECT_LIMIT, applyEarlyAffectionBoost } from '../lib/earlyBoost';
import type { SenpaiMood, EngineResult, Tier } from '../lib/engine';
import demoJson from '../../data/demo_questions.json';

interface DemoQ {
  id: string;
  stem: string;
  hint: string;
  options: { id: string; text: string; isCorrect: boolean }[];
}
const QUESTIONS = (demoJson as { questions: DemoQ[] }).questions;

const STORE_KEY = 'dse_senpai_chin2_demo_v1';
const BET_STATS_KEY = 'dse_senpai_chin2_demo_bet_stats_v1';
const RUSH_PB_KEY = 'dse_senpai_chin2_demo_rush_pb_v1';
const ANSWER_AFFECTION = 15;
const DOUBLE_BET_WRONG_PENALTY = 4;
const SPAM_PENALTY = 2;
const SPAM_THRESHOLD_SEC = 2.5;
const DEFAULT_AFFECTION_GOAL = 600; // 單角色相冊最高解鎖門檻（各張門檻見 senpai_roster.json）
const QUESTIONS_PER_TURN = 2; // 每 2 題輪換下一位學姐
const REVEAL_CEREMONY_DELAY_MS = 2800; // 答啱即現身演出展示時間（可點擊提早繼續）
const INTRUDER_CHANCE = 0.35;
const INTRUDER_DURATION_MS = 3000;

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

// 暖塵粒子預設位置（答對觸發 ≤350ms 飄散）
const DUST_PARTICLES = [
  { left: '18%', bottom: '36%', size: 4, dx: '-6px', dx2: '-12px', delay: '0ms' },
  { left: '32%', bottom: '44%', size: 3, dx: '5px', dx2: '10px', delay: '30ms' },
  { left: '46%', bottom: '32%', size: 5, dx: '-3px', dx2: '-8px', delay: '15ms' },
  { left: '58%', bottom: '48%', size: 3, dx: '7px', dx2: '14px', delay: '45ms' },
  { left: '70%', bottom: '38%', size: 4, dx: '-5px', dx2: '-9px', delay: '20ms' },
  { left: '82%', bottom: '42%', size: 3, dx: '6px', dx2: '11px', delay: '50ms' },
  { left: '26%', bottom: '56%', size: 3, dx: '4px', dx2: '8px', delay: '35ms' },
  { left: '64%', bottom: '58%', size: 4, dx: '-4px', dx2: '-7px', delay: '10ms' },
] as const;

// 三位學姐實底圖（書架／圖書館／灰牆）夜讀色溫融合濾層
const SENPAI_NIGHT_TINT: Record<string, string> = {
  senpai_gentle_yumi: 'rgba(64, 40, 18, 0.16)',
  senpai_strict_chloe: 'rgba(24, 32, 62, 0.22)',
  senpai_speed_kiki: 'rgba(46, 30, 52, 0.20)',
};

// 全員輪流考次序：「2 張真圖 + 1 個剪影」輪插，覆蓋全部 8 位學姐，且同一學姐絕不連續兩輪出現（最小間隔 3 輪）
const ROTATION_IDS: string[] = [
  'senpai_gentle_yumi',   // 0 active
  'senpai_strict_chloe',  // 1 active
  'senpai_night_mina',    // 2 coming_soon (神秘突襲官)
  'senpai_speed_kiki',    // 3 active
  'senpai_gentle_yumi',   // 4 active
  'senpai_visual_sora',   // 5 coming_soon (神秘突襲官)
  'senpai_strict_chloe',  // 6 active
  'senpai_speed_kiki',    // 7 active
  'senpai_system_rachel', // 8 coming_soon (神秘突襲官)
  'senpai_gentle_yumi',   // 9 active
  'senpai_strict_chloe',  // 10 active
  'senpai_hype_tasha',    // 11 coming_soon (神秘突襲官)
  'senpai_speed_kiki',    // 12 active
  'senpai_strict_chloe',  // 13 active
  'senpai_mind_vivi',     // 14 coming_soon (神秘突襲官)
];

const ROTATION_SENPAIS: Senpai[] = ROTATION_IDS.map(
  id => roster.find(s => s.id === id) ?? activeSenpais[0]
);

export interface MysteryPersonaConfig {
  charKey: string; // 存於 localStorage revealed & 對接 /assets/sprites/{char}_default.webp
  mysteryHint: string; // 剪影未現身時顯示嘅 persona 提示一句
  personaTag: string; // 短風格標籤（名牌／現身卡）
  personaLine: string; // 現身卡 persona 一句介紹
  revealedIntro: string; // 現身後日常出場台詞
  accentColor: string; // 主題色
  fallbackSourceId: string; // 未有真圖時借用嘅 active 學姐立繪（同剪影底圖一致，現身即場順滑轉彩）
  fallbackMood: SenpaiMood | 'DEFAULT';
  fallbackFilter: string; // 區分色溫濾鏡
  fallbackTint: string; // 舞台夜讀融合色溫
}

// 5 位新學姐 persona 與 fallback 色溫設定（Mina 冷艷／Sora 名模／Rachel 智性／Tasha 陽光／Vivi 空靈）
const MYSTERY_PERSONAS: Record<string, MysteryPersonaConfig> = {
  senpai_night_mina: {
    charKey: 'mina',
    mysteryHint: '傳聞深夜溫書系，冷艷安靜但超溫柔…',
    personaTag: '冷艷深夜系',
    personaLine: '冷艷深夜伴讀學姐 · 陪你點起枱燈、靜心衝過每個夜晚',
    revealedIntro: '又係深夜溫書時間。開盞枱燈較好番茄鐘，呢 2 題我陪你靜靜搞掂。',
    accentColor: '#A78BFA',
    fallbackSourceId: 'senpai_strict_chloe',
    fallbackMood: 'DEFAULT',
    fallbackFilter: 'hue-rotate(24deg) saturate(1.18) brightness(0.96) contrast(1.06)',
    fallbackTint: 'rgba(76, 52, 148, 0.24)',
  },
  senpai_visual_sora: {
    charKey: 'sora',
    mysteryHint: '傳聞名模視覺系，一眼睇穿拋物線…',
    personaTag: '名模視覺系',
    personaLine: '名模級視覺圖解學姐 · 腦內畫草圖拆穿幾何同坐標伏位',
    revealedIntro: '鏡頭對準、思路拉闊！喺個腦畫返幅圖像草圖，呢 2 題一望即穿～',
    accentColor: '#38BDF8',
    fallbackSourceId: 'senpai_speed_kiki',
    fallbackMood: 'AMAZED_COMBO',
    fallbackFilter: 'hue-rotate(-28deg) saturate(1.24) brightness(1.02) contrast(1.06)',
    fallbackTint: 'rgba(14, 116, 144, 0.22)',
  },
  senpai_system_rachel: {
    charKey: 'rachel',
    mysteryHint: '傳聞智性整理系，公式條理零漏洞…',
    personaTag: '智性系統系',
    personaLine: '智性系統整理學姐 · 用遺忘曲線幫你砌出最強筆記庫',
    revealedIntro: '輪到我做系統檢測啦。拆清步驟、核對邊界條件，穩陣拿下呢 2 題。',
    accentColor: '#34D399',
    fallbackSourceId: 'senpai_strict_chloe',
    fallbackMood: 'HAPPY_SMILE',
    fallbackFilter: 'hue-rotate(106deg) saturate(0.96) brightness(0.98) contrast(1.05)',
    fallbackTint: 'rgba(16, 108, 84, 0.22)',
  },
  senpai_hype_tasha: {
    charKey: 'tasha',
    mysteryHint: '傳聞陽光打氣系，專醫溫書棄坑症…',
    personaTag: '陽光熱血系',
    personaLine: '陽光熱血打氣學姐 · 連擊衝刺幫你將倦意一拳打飛',
    revealedIntro: 'Yo！陽光戰友報到！手熱起上嚟咪停低，一齊衝爆呢 2 題啦 Let’s go！',
    accentColor: '#FB923C',
    fallbackSourceId: 'senpai_speed_kiki',
    fallbackMood: 'HAPPY_SMILE',
    fallbackFilter: 'sepia(0.26) hue-rotate(-14deg) saturate(1.36) brightness(1.04)',
    fallbackTint: 'rgba(180, 83, 9, 0.20)',
  },
  senpai_mind_vivi: {
    charKey: 'vivi',
    mysteryHint: '傳聞空靈讀心系，專門拆穿考評局心思…',
    personaTag: '空靈讀心系',
    personaLine: '空靈讀心術學姐 · 靜心一眼睇穿 Marker 陷阱字眼',
    revealedIntro: '深呼吸三秒…我睇穿咗出題人今次想陰你咩位，靜靜跟直覺做完呢 2 題。',
    accentColor: '#F472B6',
    fallbackSourceId: 'senpai_gentle_yumi',
    fallbackMood: 'AMAZED_COMBO',
    fallbackFilter: 'hue-rotate(-36deg) saturate(1.14) brightness(1.04) contrast(0.96)',
    fallbackTint: 'rgba(157, 23, 77, 0.20)',
  },
};

function charKeyFor(senpai: Senpai): string {
  return MYSTERY_PERSONAS[senpai.id]?.charKey ?? senpai.name.toLowerCase();
}

function isSenpaiRevealed(revealed: Record<string, boolean>, senpai: Senpai): boolean {
  if (senpai.status === 'active') return true;
  const key = charKeyFor(senpai);
  return Boolean(revealed[key] || revealed[senpai.id]);
}

/**
 * 預留新學姐真圖對接路徑：`/assets/sprites/{char}_default.webp`
 * （對應 `public/assets/sprites/mina_default.webp`、`sora_default.webp`、
 * `rachel_default.webp`、`tasha_default.webp`、`vivi_default.webp`）。
 * 日後只要將對應立繪放入 `public/assets/sprites/`，下方自動載入偵測就會即刻切換為真圖（免改 code）；
 * 現階段未有真圖時，自動退回彩色色溫濾鏡 fallback 姿勢圖＋名牌（唔再顯示黑剪影）。
 */
function reservedSpritePathFor(senpai: Senpai): string {
  const fromRoster = spritePath(senpai, 'DEFAULT');
  if (fromRoster) return fromRoster;
  return assetPath(`/assets/sprites/${charKeyFor(senpai)}_default.webp`);
}

interface MysteryDialogueSet {
  intro: string;
  correct: string;
  wrong: string;
  wrongLeave: string;
  bonus: string;
}

// 5 位神秘學姐專屬台詞（寫死於 DemoApp，不改 data/*.json）
const MYSTERY_DIALOGUES: Record<string, MysteryDialogueSet> = {
  senpai_night_mina: {
    intro: '噓…深夜神秘考驗開始。呢 2 題只要答啱 1 題我就現身見你，答完再送 🎁 獎券～',
    correct: '做得好穩呀，夜深人靜頭腦反而最清醒！保持住呢份平靜節奏繼續落去～',
    wrong: '唔緊要，深夜溫書最緊要唔好急躁。飲啖暖水再睇真啲正負號，仲有 1 題機會！',
    wrongLeave: '今次仲未認出我呢…我先匿返去溫書，下次輪到我答啱 1 題就會現身啦～',
    bonus: '呢份專注力好治癒！以後深夜溫書就等我陪你，張 🎁 獎券亦即刻歸你啦～',
  },
  senpai_visual_sora: {
    intro: '神秘學姐報到！試下喺個腦畫幅拋物線草圖，答啱 1 題即現身，答完送 🎁 獎券！',
    correct: '畫面感滿分！一畫到個圖像結構，條數即刻由複雜變簡單啦～',
    wrong: '哎呀爭少少！用螢光筆標低關鍵字眼同圖像位置，下題一眼睇穿就見到我！',
    wrongLeave: '今次鏡頭失焦少少～我繼續保持神秘先，下次輪到我答啱 1 題再正式見面！',
    bonus: '好靚嘅解題視野！已經幫你記低喺視覺筆記度，完成呢輪即拎 🎁 獎券！',
  },
  senpai_system_rachel: {
    intro: '神秘系統檢測啟動。拆清步驟答啱 1 題我就正式現身，完成 2 題再派 🎁 獎券。',
    correct: '邏輯零漏洞，步驟清晰到位。呢個知識點已經成功寫入你嘅長期記憶庫。',
    wrong: '偵測到微小誤差，先停一拍核對公式同邊界條件，仲有 1 題可以觸發現身。',
    wrongLeave: '檢測未達現身條件，資料暫時加密離場。下次輪到我答啱 1 題即刻解鎖。',
    bonus: '效率同準確率同步達標！整理完呢輪 2 題數據，🎁 獎券馬上入帳。',
  },
  senpai_hype_tasha: {
    intro: 'Yo！神秘戰友殺到！2 題入面答啱 1 題我就現身同你擊掌，答完再送 🎁 獎券！',
    correct: 'BOOM！就係呢股氣勢！你嘅手感已經燒起咗，完全停唔到落嚟呀！',
    wrong: '冇有怕！跌低即刻彈返起身先係真戰士，下題答啱即刻同你現身擊掌！',
    wrongLeave: '哈哈今次俾我繼續賣個關子！下次出場答啱 1 題就即刻衝出嚟幫你打氣！',
    bonus: '太燃啦！！全速衝刺過晒關卡，呢張 🎁 獎券你值得擁有！',
  },
  senpai_mind_vivi: {
    intro: '深呼吸三秒…神秘考驗開始。靜心答啱 1 題我就現身，完成 2 題收好 🎁 獎券。',
    correct: '心靜如水，一眼洞悉題意。當你完全專注嘅時候，考評局都呃唔到你。',
    wrong: '個心有少少浮躁咗喎…吸一口氣拉返注意力，下題答啱我就會喺你面前出現。',
    wrongLeave: '緣分差少少呢…我先化作剪影離場，下次輪到我再靜心答啱 1 題見面啦。',
    bonus: '純粹嘅專注狀態已經覺醒…完成呢 2 題考驗，收好你嘅 🎁 獎券啦。',
  },
};

function silhouetteSpriteFor(senpaiId: string): { src: string; pos: string } {
  const persona = MYSTERY_PERSONAS[senpaiId];
  const sourceId = persona?.fallbackSourceId ?? activeSenpais[0].id;
  const mood = persona?.fallbackMood ?? 'DEFAULT';
  const sourceSenpai = activeSenpais.find(s => s.id === sourceId) ?? activeSenpais[0];
  return {
    src: spritePath(sourceSenpai, mood),
    pos: spriteObjectPosition(sourceSenpai.id, mood),
  };
}

type BetMode = 'double' | 'eliminate' | null;

interface BetStats {
  betCount: number;
  betWins: number;
  betWinRate: number;
  eliminateCount: number;
  eliminateWins: number;
}

interface IntruderState {
  id: number;
  senpai: Senpai;
  line: string;
}

interface RushSummary {
  correctCount: number;
  affectionEarned: number;
  bestPb: number;
  isNewRecord: boolean;
  exitedEarly: boolean;
}

function loadBetStats(): BetStats {
  const empty: BetStats = { betCount: 0, betWins: 0, betWinRate: 0, eliminateCount: 0, eliminateWins: 0 };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(BET_STATS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<BetStats>;
      return {
        betCount: Number(p.betCount) || 0,
        betWins: Number(p.betWins) || 0,
        betWinRate: Number(p.betWinRate) || 0,
        eliminateCount: Number(p.eliminateCount) || 0,
        eliminateWins: Number(p.eliminateWins) || 0,
      };
    }
  } catch { /* ignore */ }
  return empty;
}

function recordBetStats(mode: Exclude<BetMode, null>, won: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const cur = loadBetStats();
    if (mode === 'double') {
      cur.betCount += 1;
      if (won) cur.betWins += 1;
      cur.betWinRate = cur.betCount > 0 ? Number((cur.betWins / cur.betCount).toFixed(4)) : 0;
    } else {
      cur.eliminateCount += 1;
      if (won) cur.eliminateWins += 1;
    }
    localStorage.setItem(BET_STATS_KEY, JSON.stringify(cur));
  } catch { /* ignore */ }
}

function loadRushPb(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(RUSH_PB_KEY);
    if (raw !== null) {
      const n = Number(raw);
      if (Number.isFinite(n) && n >= 0) return Math.floor(n);
    }
  } catch { /* ignore */ }
  return 0;
}

function saveRushPb(score: number): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(RUSH_PB_KEY, String(Math.max(0, Math.floor(score))));
  } catch { /* ignore */ }
}

interface DemoProfile {
  selectedSenpaiId: string; // 保留舊欄位兼容，唔再作揀人用途
  rotationIndex: number; // 全員輪流考目前位置（0 .. ROTATION_SENPAIS.length - 1）
  turnQuestionCount: number; // 當前學姐本輪已答題數（0 或 1，滿 2 題換人）
  raffleTickets: number; // 🎫 獎券累計（小賣部純搞笑互動用，零數值影響）
  canteenSpent: number; // 📒 溫書印仔簿：小賣部累積消費獎券數（10/25/45 解鎖稱號與打氣信）
  revealed: Record<string, boolean>; // 已現身神秘學姐 { mina: true, sora: true, ... }
  affection: Record<string, number>;
  unlocked: Record<string, string[]>;
  starredCheatSheets: string[];
  answered: string[];
  qIdx: number;
  combo: number;
  earlyCorrectCount: number; // UI 層前期好感加成：頭 3 題答啱額外 +10♥
  firstPhotoCelebrated: boolean; // 開局見相：是否已展示「📸 解鎖第一張相！」全屏儀式
}

interface RevealCeremony {
  senpai: Senpai;
  charKey: string;
  personaTag: string;
  personaLine: string;
  accentColor: string;
  silhouetteSrc: string;
  silhouettePos: string;
}

function defaultProfile(): DemoProfile {
  return {
    selectedSenpaiId: 'senpai_gentle_yumi',
    rotationIndex: 0,
    turnQuestionCount: 0,
    raffleTickets: 0,
    canteenSpent: 0,
    revealed: {},
    affection: {},
    unlocked: {},
    starredCheatSheets: [],
    answered: [],
    qIdx: 0,
    combo: 0,
    earlyCorrectCount: 0,
    firstPhotoCelebrated: false,
  };
}

function loadProfile(): DemoProfile {
  if (typeof window === 'undefined') return defaultProfile();
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DemoProfile>;
      const rotRaw = typeof parsed.rotationIndex === 'number' && Number.isFinite(parsed.rotationIndex) && parsed.rotationIndex >= 0
        ? Math.floor(parsed.rotationIndex) % ROTATION_SENPAIS.length
        : 0;
      const turnRaw = typeof parsed.turnQuestionCount === 'number' && Number.isFinite(parsed.turnQuestionCount) && parsed.turnQuestionCount >= 0
        ? Math.floor(parsed.turnQuestionCount) % QUESTIONS_PER_TURN
        : 0;
      const ticketsRaw = typeof parsed.raffleTickets === 'number' && Number.isFinite(parsed.raffleTickets) && parsed.raffleTickets >= 0
        ? Math.floor(parsed.raffleTickets)
        : 0;
      const canteenSpentRaw = typeof parsed.canteenSpent === 'number' && Number.isFinite(parsed.canteenSpent) && parsed.canteenSpent >= 0
        ? Math.floor(parsed.canteenSpent)
        : 0;
      const revealedRaw: Record<string, boolean> = {};
      if (parsed.revealed && typeof parsed.revealed === 'object') {
        for (const [k, v] of Object.entries(parsed.revealed)) {
          if (v === true) revealedRaw[k] = true;
        }
      }
      const earlyCorrectRaw =
        typeof parsed.earlyCorrectCount === 'number' && Number.isFinite(parsed.earlyCorrectCount) && parsed.earlyCorrectCount >= 0
          ? Math.floor(parsed.earlyCorrectCount)
          : 0;
      return {
        ...defaultProfile(),
        ...parsed,
        rotationIndex: rotRaw,
        turnQuestionCount: turnRaw,
        raffleTickets: ticketsRaw,
        canteenSpent: canteenSpentRaw,
        revealed: revealedRaw,
        starredCheatSheets: Array.isArray(parsed.starredCheatSheets) ? parsed.starredCheatSheets : [],
        earlyCorrectCount: earlyCorrectRaw,
        firstPhotoCelebrated: parsed.firstPhotoCelebrated === true,
      };
    }
  } catch { /* ignore */ }
  return defaultProfile();
}

type PendingAction =
  | { type: 'NEXT_QUESTION' }
  | { type: 'SET_TIER'; qId: string; tier: Tier }
  | { type: 'OPEN_REMEDIAL' }
  | { type: 'STAY' };

interface DemoFeedback {
  mood: SenpaiMood;
  line: string;
  isCorrect: boolean;
  selectedId: string;
  isSpam: boolean;
  pending: PendingAction;
}

interface Toast { id: number; text: string }
let toastSeq = 0;

export default function DemoApp() {
  const [profile, setProfile] = useState<DemoProfile>(() => loadProfile());
  const [screen, setScreen] = useState<'study' | 'gallery' | 'rush' | 'tickets'>('study');
  const [galleryTab, setGalleryTab] = useState<'photos' | 'notes'>('photos');
  const [starOnly, setStarOnly] = useState(false);
  const [tierByQ, setTierByQ] = useState<Record<string, Tier>>({});
  const [t3WrongStreak, setT3WrongStreak] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<DemoFeedback | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [spamLock, setSpamLock] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [floatText, setFloatText] = useState<{ id: number; delta: number; boosted: boolean } | null>(null);
  const [dustBurstId, setDustBurstId] = useState<number>(0);
  const [reveal, setReveal] = useState<GalleryUnlock | null>(null);
  const [firstPhotoToast, setFirstPhotoToast] = useState<FirstPhotoToastData | null>(null);
  const pendingAfterFirstPhotoRef = useRef<PendingAction | null>(null);
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [revealCeremony, setRevealCeremony] = useState<RevealCeremony | null>(null);
  // 🏪 學姐小賣部 Bottom Sheet + 搞笑台詞／emoji 彈出 + 30 張「考前一夜」打氣信
  const [canteenOpen, setCanteenOpen] = useState(false);
  const [examEveLetterOpen, setExamEveLetterOpen] = useState(false);
  const [canteenReaction, setCanteenReaction] = useState<{
    seq: number;
    senpaiId: string;
    emoji: string;
    itemName: string;
    line: string;
    mood: SenpaiMood;
    showEmoji: boolean;
  } | null>(null);
  const canteenSeqRef = useRef(0);
  const canteenEmojiTimerRef = useRef<number | null>(null);
  const canteenLineTimerRef = useRef<number | null>(null);
  const examLetterTimerRef = useRef<number | null>(null);
  // 自動偵測已放入 public/assets/sprites/{char}_default.webp 嘅真圖
  const [realSpritesReady, setRealSpritesReady] = useState<Record<string, boolean>>({});
  const probedSpritesRef = useRef<Set<string>>(new Set());

  // 翻卷舊卡暫留（240ms 左抽動畫）
  const [exitingQ, setExitingQ] = useState<{ key: string; stem: string } | null>(null);
  const prevQRef = useRef<DemoQ | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  // ★1 押注刪錯 state
  const [betMode, setBetMode] = useState<BetMode>(null);
  const [eliminatedIds, setEliminatedIds] = useState<string[]>([]);

  // ★3 狂熱快閃 state
  const [rushPb, setRushPb] = useState<number>(() => loadRushPb());
  const [rushRunId, setRushRunId] = useState(0);
  const [rushActive, setRushActive] = useState(false);
  const [rushSummary, setRushSummary] = useState<RushSummary | null>(null);
  const rushActiveRef = useRef(false);
  const rushScoreRef = useRef(0);
  const rushAffectionRef = useRef(0);

  // ★7 雙姐亂入 state
  const [intruder, setIntruder] = useState<IntruderState | null>(null);
  const intruderWrongStreakRef = useRef(0);
  const lastIntruderIdRef = useRef<string | null>(null);
  const intruderQueueRef = useRef<string[]>(
    (() => {
      const ids = activeSenpais.map(s => s.id);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      return ids;
    })()
  );
  const intruderTrapIdxRef = useRef(0);
  const intruderSeqRef = useRef(0);
  const intruderTimerRef = useRef<number | null>(null);

  const [questionOrder] = useState<number[]>(() => {
    // 洗牌但 D01 永遠第一（熱身）
    const rest = [...QUESTIONS.keys()].slice(1);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return [0, ...rest];
  });
  const qStartRef = useRef(performance.now());
  const feedbackTimer = useRef<number | null>(null);
  const floatSeq = useRef(0);
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const rotationIdx = profile.rotationIndex % ROTATION_SENPAIS.length;
  const senpai = ROTATION_SENPAIS[rotationIdx] ?? activeSenpais[0];
  const isUpcomingSlot = senpai.status === 'coming_soon';
  const isRevealed = isSenpaiRevealed(profile.revealed, senpai);
  const isUnrevealedMystery = isUpcomingSlot && !isRevealed;
  const isRevealedNewSenpai = isUpcomingSlot && isRevealed;
  const mysteryPersona = MYSTERY_PERSONAS[senpai.id];
  const currentCharKey = charKeyFor(senpai);
  const hasRealSprite = senpai.status === 'active' || Boolean(realSpritesReady[currentCharKey]);
  const silhouette = useMemo(() => silhouetteSpriteFor(senpai.id), [senpai.id]);
  const qIdx = profile.qIdx % QUESTIONS.length;
  const currentQ = QUESTIONS[questionOrder[qIdx]];
  const currentTier: Tier = tierByQ[currentQ.id] ?? 3;
  const affection = profile.affection[senpai.id] ?? 0;
  const totalAffection = useMemo(
    () => roster.reduce((sum, s) => sum + (profile.affection[s.id] ?? 0), 0),
    [profile.affection]
  );
  const gallerySenpais = useMemo(
    () =>
      roster.filter(
        s =>
          (s.status === 'active' || isSenpaiRevealed(profile.revealed, s)) &&
          (s.unlockables?.length ?? 0) > 0
      ),
    [profile.revealed]
  );
  const unlockedGalleryItems = useMemo<LightboxPhoto[]>(
    () =>
      gallerySenpais.flatMap(s => {
        const aff = profile.affection[s.id] ?? 0;
        const unlocked = profile.unlocked[s.id] ?? [];
        return (s.unlockables ?? [])
          .filter(u => aff >= u.requiredAffection || unlocked.includes(u.gallery.id))
          .map(u => ({
            id: u.gallery.id,
            title: u.gallery.title,
            image: u.gallery.image,
            diary: u.gallery.diary,
            senpaiName: s.name,
          }));
      }),
    [gallerySenpais, profile.affection, profile.unlocked]
  );
  const lightboxIndex = useMemo(
    () => (lightboxId ? unlockedGalleryItems.findIndex(item => item.id === lightboxId) : -1),
    [lightboxId, unlockedGalleryItems]
  );
  const totalUnlockedPhotos = unlockedGalleryItems.length;
  const totalActivePhotos = useMemo(
    () => gallerySenpais.reduce((sum, s) => sum + (s.unlockables?.length ?? 0), 0),
    [gallerySenpais]
  );
  const canteenTitle = useMemo(
    () => getUnlockedTitle(profile.canteenSpent),
    [profile.canteenSpent]
  );
  const activeCanteenReaction =
    canteenReaction && canteenReaction.senpaiId === senpai.id ? canteenReaction : null;
  const currentMood: SenpaiMood | 'DEFAULT' =
    feedback?.mood ?? activeCanteenReaction?.mood ?? 'DEFAULT';

  // 持久化進度與考前必睇收藏至 localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(profile));
    } catch { /* ignore */ }
  }, [profile]);

  // 偵測已現身新學姐嘅真圖 `/assets/sprites/{char}_default.webp` 是否已經放入 public
  // 日後真圖入咗 public/assets/sprites/ 就自動生效，免改 code
  useEffect(() => {
    for (const u of upcomingSenpais) {
      if (!isSenpaiRevealed(profile.revealed, u)) continue;
      const charKey = charKeyFor(u);
      if (probedSpritesRef.current.has(charKey)) continue;
      probedSpritesRef.current.add(charKey);
      const url = reservedSpritePathFor(u);
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) {
          setRealSpritesReady(prev => (prev[charKey] ? prev : { ...prev, [charKey]: true }));
        }
      };
      img.onerror = () => {
        // 真圖尚未入庫：繼續沿用彩色色溫濾鏡 fallback 姿勢圖＋名牌
      };
      img.src = url;
    }
  }, [profile.revealed]);

  // 翻卷微互動：記錄上一題作左抽退場 240ms
  useEffect(() => {
    const prev = prevQRef.current;
    if (prev && prev.id !== currentQ.id) {
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
      setExitingQ({ key: `${prev.id}-${Date.now()}`, stem: prev.stem });
      exitTimerRef.current = window.setTimeout(() => {
        setExitingQ(null);
        exitTimerRef.current = null;
      }, 240);
    }
    prevQRef.current = currentQ;
  }, [currentQ]);

  // 題目或 Tier 切換：重置計時與押注刪錯；Tier 1 自動展開提示
  useEffect(() => {
    qStartRef.current = performance.now();
    setShowHint(currentTier === 1);
    setBetMode(null);
    setEliminatedIds([]);
  }, [currentQ.id, currentTier]);

  // Preload 三位學姐 DEFAULT 立繪，確保 ★7 亂入零延遲彈出
  useEffect(() => {
    for (const s of activeSenpais) {
      const img = new Image();
      img.src = spritePath(s, 'DEFAULT');
    }
  }, []);

  // Preload 當前 active 學姐所有表情圖（0 延遲切換；剪影學姐無獨立立繪故跳過）
  useEffect(() => {
    if (senpai.status !== 'active') return;
    const moods = [
      'DEFAULT',
      'HAPPY_SMILE',
      'AMAZED_COMBO',
      'TEASING_TRAP',
      'WORRIED_BREAK',
      'ANNOYED_SPAM',
      'ENCOURAGING_VID',
      'RELIEVED_SMILE',
    ] as const;
    for (const m of moods) {
      const img = new Image();
      img.src = spritePath(senpai, m);
    }
  }, [senpai]);

  const pushToast = useCallback((text: string) => {
    const id = ++toastSeq;
    setToasts(ts => [...ts, { id, text }]);
    window.setTimeout(() => setToasts(ts => ts.filter(t => t.id !== id)), 4000);
  }, []);

  const checkUnlocks = useCallback((senpaiId: string, aff: number, already: string[]): GalleryUnlock[] => {
    // 支援全部 8 位學姐：日後新學姐加入 unlockables 生活照資料亦自動生效
    const s = roster.find(x => x.id === senpaiId);
    if (!s?.unlockables) return [];
    const newly: GalleryUnlock[] = [];
    for (const u of s.unlockables) {
      if (aff >= u.requiredAffection && !already.includes(u.gallery.id)) {
        newly.push(u.gallery);
      }
    }
    return newly;
  }, []);

  const applyPendingAction = useCallback((pending: PendingAction) => {
    if (feedbackTimer.current) {
      window.clearTimeout(feedbackTimer.current);
      feedbackTimer.current = null;
    }
    setFeedback(null);
    setRevealCeremony(null);
    qStartRef.current = performance.now();
    if (pending.type === 'NEXT_QUESTION') {
      setBetMode(null);
      setEliminatedIds([]);
      const cur = profileRef.current;
      const curRotIdx = cur.rotationIndex % ROTATION_SENPAIS.length;
      const curSenpai = ROTATION_SENPAIS[curRotIdx] ?? activeSenpais[0];
      const nextTurnCount = cur.turnQuestionCount + 1;
      const shouldRotate = nextTurnCount >= QUESTIONS_PER_TURN;
      const nextRotIdx = shouldRotate ? (curRotIdx + 1) % ROTATION_SENPAIS.length : curRotIdx;
      const earnedTicket = shouldRotate && curSenpai.status === 'coming_soon' ? 1 : 0;
      const nextTickets = cur.raffleTickets + earnedTicket;
      const departedUnrevealed =
        shouldRotate && curSenpai.status === 'coming_soon' && !isSenpaiRevealed(cur.revealed, curSenpai);
      const nextProfile: DemoProfile = {
        ...cur,
        qIdx: (cur.qIdx + 1) % QUESTIONS.length,
        rotationIndex: nextRotIdx,
        turnQuestionCount: shouldRotate ? 0 : nextTurnCount,
        raffleTickets: nextTickets,
      };
      profileRef.current = nextProfile;
      setProfile(nextProfile);
      if (departedUnrevealed) {
        pushToast('🌫️ 神秘學姐保持神秘離場…下次答啱 1 題即現身！');
        if (earnedTicket > 0) {
          pushToast(`🎁 完成神秘突襲！獲得 1 張獎券（共 ${nextTickets} 張）`);
        }
      } else if (earnedTicket > 0) {
        pushToast(`🎁 完成 ${curSenpai.name} 突襲考驗！獲得 1 張獎券（共 ${nextTickets} 張）`);
      }
      if (shouldRotate) {
        const incoming = ROTATION_SENPAIS[nextRotIdx];
        if (incoming) {
          setIntruder(intr => (intr?.senpai.id === incoming.id ? null : intr));
        }
      }
    } else if (pending.type === 'SET_TIER') {
      setBetMode(null);
      setEliminatedIds([]);
      setTierByQ(prev => ({ ...prev, [pending.qId]: pending.tier }));
    } else if (pending.type === 'OPEN_REMEDIAL') {
      setBetMode(null);
      setEliminatedIds([]);
      setModalOpen(true);
    }
  }, [pushToast]);

  const triggerIntruder = useCallback((currentSenpaiId: string) => {
    const queue = intruderQueueRef.current;
    // 優先選隊列最前、既唔係當前主學姐又唔係上一次亂入者；確保三位學姐輪流亂入
    let pickId = queue.find(id => id !== currentSenpaiId && id !== lastIntruderIdRef.current);
    if (!pickId) {
      pickId = queue.find(id => id !== currentSenpaiId);
    }
    if (!pickId) return;

    const picked = activeSenpais.find(s => s.id === pickId);
    if (!picked) return;

    // 將已選中嘅學姐移到隊尾
    intruderQueueRef.current = [...queue.filter(id => id !== pickId), pickId];
    lastIntruderIdRef.current = pickId;

    const line = teasingLineFor(picked.id, intruderTrapIdxRef.current++);
    const seq = ++intruderSeqRef.current;
    if (intruderTimerRef.current) {
      window.clearTimeout(intruderTimerRef.current);
    }
    setIntruder({ id: seq, senpai: picked, line });
    intruderTimerRef.current = window.setTimeout(() => {
      setIntruder(cur => (cur?.id === seq ? null : cur));
      intruderTimerRef.current = null;
    }, INTRUDER_DURATION_MS);
  }, []);

  const options = useMemo(
    () => deterministicShuffle(currentQ.options, currentQ.id),
    [currentQ]
  );

  const onSelectDoubleBet = useCallback(() => {
    if (betMode !== null || feedback || spamLock || modalOpen) return;
    setBetMode('double');
  }, [betMode, feedback, spamLock, modalOpen]);

  const onSelectEliminate = useCallback(() => {
    if (betMode !== null || feedback || spamLock || modalOpen) return;
    const wrongs = options.filter(o => !o.isCorrect);
    const shuffled = [...wrongs];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const toHide = shuffled.slice(0, 2).map(o => o.id);
    setEliminatedIds(toHide);
    setBetMode('eliminate');
  }, [betMode, feedback, spamLock, modalOpen, options]);

  const onAnswer = useCallback((optionId: string) => {
    if (feedback || spamLock || modalOpen || canteenOpen || examEveLetterOpen || firstPhotoToast) return;
    setCanteenReaction(null);
    const timeSpent = (performance.now() - qStartRef.current) / 1000;
    const opt = currentQ.options.find(o => o.id === optionId);
    if (!opt) return;
    const spam = !opt.isCorrect && timeSpent < SPAM_THRESHOLD_SEC;
    const activeBet = betMode;

    if (activeBet) {
      recordBetStats(activeBet, opt.isCorrect);
    }

    let mood: SenpaiMood;
    let line: string;
    let delta = 0;
    let boosted = false;
    let pending: PendingAction;
    let triggeredReveal = false;
    let triggeredFirstPhotoToast = false;

    if (opt.isCorrect) {
      setT3WrongStreak(0);
      intruderWrongStreakRef.current = 0;
      setDustBurstId(id => id + 1);

      // 神秘學姐答啱任何 1 題 → 即時現身並永久加入輪流考名單
      triggeredReveal = isUnrevealedMystery;
      const nextRevealed = triggeredReveal
        ? { ...profile.revealed, [currentCharKey]: true }
        : profile.revealed;

      if (currentTier === 1 && !triggeredReveal) {
        mood = 'RELIEVED_SMILE';
        delta = 5;
        line = dialogueFor(senpai.id, mood, 'NEXT_QUESTION', profile.turnQuestionCount);
        pending = { type: 'SET_TIER', qId: currentQ.id, tier: 2 };
      } else if (currentTier === 2 && !triggeredReveal) {
        mood = 'HAPPY_SMILE';
        delta = 10;
        line = dialogueFor(senpai.id, mood, 'RETRY_TIER_3', profile.turnQuestionCount);
        pending = { type: 'SET_TIER', qId: currentQ.id, tier: 3 };
      } else {
        mood = timeSpent <= 5 ? 'AMAZED_COMBO' : 'HAPPY_SMILE';
        delta = ANSWER_AFFECTION;
        line = dialogueFor(senpai.id, mood, 'NEXT_QUESTION', profile.turnQuestionCount);
        pending = { type: 'NEXT_QUESTION' };
      }
      if (activeBet === 'double') {
        delta *= 2;
      }

      // UI 層前期好感加成：頭 3 題答啱額外 +10♥
      const earlyBoost = applyEarlyAffectionBoost(delta, true, profile.earlyCorrectCount);
      delta = earlyBoost.effectiveDelta;
      boosted = earlyBoost.boosted;

      const aff = Math.max(0, (profile.affection[senpai.id] ?? 0) + delta);
      const already = profile.unlocked[senpai.id] ?? [];
      const hadAnyUnlockedBefore = Object.values(profile.unlocked).some(ids => ids.length > 0);
      const shouldCelebrateFirstPhoto = !hadAnyUnlockedBefore && !profile.firstPhotoCelebrated;

      let newlyList = isRevealed || triggeredReveal ? checkUnlocks(senpai.id, aff, already) : [];
      // 開局見相保底：全新玩家第一次答啱必解鎖第一張相
      if (
        shouldCelebrateFirstPhoto &&
        newlyList.length === 0 &&
        (isRevealed || triggeredReveal) &&
        senpai.unlockables &&
        senpai.unlockables.length > 0
      ) {
        const firstUnlock = senpai.unlockables[0].gallery;
        if (!already.includes(firstUnlock.id)) {
          newlyList = [firstUnlock];
        }
      }
      const nextUnlocked = newlyList.length > 0 ? [...already, ...newlyList.map(g => g.id)] : already;
      triggeredFirstPhotoToast = shouldCelebrateFirstPhoto && newlyList.length > 0;

      const newProfile: DemoProfile = {
        ...profile,
        revealed: nextRevealed,
        affection: { ...profile.affection, [senpai.id]: aff },
        unlocked: { ...profile.unlocked, [senpai.id]: nextUnlocked },
        combo: profile.combo + 1,
        earlyCorrectCount: earlyBoost.nextCorrectCount,
        firstPhotoCelebrated: profile.firstPhotoCelebrated || triggeredFirstPhotoToast,
      };
      if (triggeredReveal) {
        try {
          localStorage.setItem(STORE_KEY, JSON.stringify(newProfile));
        } catch { /* ignore */ }
        setRevealCeremony({
          senpai,
          charKey: currentCharKey,
          personaTag: mysteryPersona?.personaTag ?? senpai.title,
          personaLine: mysteryPersona?.personaLine ?? senpai.specialty ?? senpai.title,
          accentColor: mysteryPersona?.accentColor ?? '#FFB85C',
          silhouetteSrc: silhouette.src,
          silhouettePos: silhouette.pos,
        });
        pushToast(`✨ ${senpai.name} 加入伴讀行列！`);
      }
      if (triggeredFirstPhotoToast) {
        const firstNew = newlyList[0];
        pendingAfterFirstPhotoRef.current = pending;
        setFirstPhotoToast({
          senpaiName: senpai.name,
          accentColor: mysteryPersona?.accentColor ?? senpai.themeColor ?? '#FFB85C',
          photo: firstNew,
          affectionDelta: delta,
          boosted,
          extraUnlockedCount: Math.max(0, newlyList.length - 1),
        });
      } else if (newlyList.length > 0) {
        const firstNew = newlyList[0];
        pushToast(
          newlyList.length > 1
            ? `📸 解鎖「${firstNew.title}」等 ${newlyList.length} 張！`
            : `📸 解鎖「${firstNew.title}」！`
        );
        window.setTimeout(() => setReveal(firstNew), 1200);
      }
      profileRef.current = newProfile;
      setProfile(newProfile);
    } else {
      if (spam) {
        delta = activeBet === 'double' ? -DOUBLE_BET_WRONG_PENALTY : -SPAM_PENALTY;
        setSpamLock(true);
        window.setTimeout(() => setSpamLock(false), 1500);
      } else if (activeBet === 'double') {
        delta = -DOUBLE_BET_WRONG_PENALTY;
      }

      // ★7 雙姐亂入：非 SPAM 答錯 35% 機率觸發；連錯 2 題保證亂入（只由 3 位 active 學姐抽）
      if (!spam) {
        const nextWrong = intruderWrongStreakRef.current + 1;
        if (nextWrong >= 2 || Math.random() < INTRUDER_CHANCE) {
          intruderWrongStreakRef.current = 0;
          triggerIntruder(senpai.id);
        } else {
          intruderWrongStreakRef.current = nextWrong;
        }
      }

      if (isUnrevealedMystery) {
        // 剪影學姐每輪固定出 2 題；答錯即前進至下一題，2 題都錯則保持神秘離場（唔落 Tier 2 滯留）
        mood = spam ? 'ANNOYED_SPAM' : 'TEASING_TRAP';
        const isLastQOfTurn = profile.turnQuestionCount >= QUESTIONS_PER_TURN - 1;
        line = dialogueFor(senpai.id, mood, 'NEXT_QUESTION', profile.turnQuestionCount, isLastQOfTurn);
        pending = { type: 'NEXT_QUESTION' };
      } else if (currentTier === 3) {
        const nextStreak = t3WrongStreak + 1;
        if (nextStreak >= 2) {
          setT3WrongStreak(0);
          mood = spam ? 'ANNOYED_SPAM' : 'WORRIED_BREAK';
          line = spam
            ? dialogueFor(senpai.id, 'ANNOYED_SPAM', 'NEXT_QUESTION', profile.turnQuestionCount)
            : dialogueFor(senpai.id, 'WORRIED_BREAK', 'ENTER_TIER_2_BREAKDOWN', profile.turnQuestionCount);
          pending = { type: 'SET_TIER', qId: currentQ.id, tier: 2 };
        } else {
          setT3WrongStreak(nextStreak);
          mood = spam ? 'ANNOYED_SPAM' : 'TEASING_TRAP';
          line = spam
            ? dialogueFor(senpai.id, 'ANNOYED_SPAM', 'NEXT_QUESTION', profile.turnQuestionCount)
            : dialogueFor(senpai.id, 'WORRIED_BREAK', 'NEXT_QUESTION', profile.turnQuestionCount);
          pending = { type: 'NEXT_QUESTION' };
        }
      } else if (currentTier === 2) {
        mood = spam ? 'ANNOYED_SPAM' : 'ENCOURAGING_VID';
        line = spam
          ? dialogueFor(senpai.id, 'ANNOYED_SPAM', 'NEXT_QUESTION', profile.turnQuestionCount)
          : dialogueFor(senpai.id, 'ENCOURAGING_VID', 'WATCH_REMEDIAL_VIDEO', profile.turnQuestionCount);
        pending = { type: 'OPEN_REMEDIAL' };
      } else {
        mood = spam ? 'ANNOYED_SPAM' : 'WORRIED_BREAK';
        line = spam
          ? dialogueFor(senpai.id, 'ANNOYED_SPAM', 'NEXT_QUESTION', profile.turnQuestionCount)
          : dialogueFor(senpai.id, 'WORRIED_BREAK', 'NEXT_QUESTION', profile.turnQuestionCount);
        pending = { type: 'STAY' };
      }

      const aff = Math.max(0, (profile.affection[senpai.id] ?? 0) + delta);
      const nextProfile: DemoProfile = {
        ...profile,
        affection: { ...profile.affection, [senpai.id]: aff },
        combo: 0,
      };
      profileRef.current = nextProfile;
      setProfile(nextProfile);
    }

    if (delta !== 0) {
      const id = ++floatSeq.current;
      setFloatText({ id, delta, boosted });
      window.setTimeout(() => setFloatText(f => (f?.id === id ? null : f)), 1200);
    }

    setFeedback({ mood, line, isCorrect: opt.isCorrect, selectedId: optionId, isSpam: spam, pending });
    if (!triggeredFirstPhotoToast) {
      const delay = triggeredReveal ? REVEAL_CEREMONY_DELAY_MS : spam ? 1800 : 1400;
      feedbackTimer.current = window.setTimeout(() => applyPendingAction(pending), delay);
    }
  }, [feedback, spamLock, modalOpen, canteenOpen, examEveLetterOpen, firstPhotoToast, currentQ, currentTier, t3WrongStreak, profile, senpai, isRevealed, isUnrevealedMystery, currentCharKey, mysteryPersona, silhouette, betMode, applyPendingAction, pushToast, checkUnlocks, triggerIntruder]);

  const dismissFirstPhotoToast = useCallback(() => {
    setFirstPhotoToast(null);
    const pending = pendingAfterFirstPhotoRef.current;
    pendingAfterFirstPhotoRef.current = null;
    if (pending) {
      applyPendingAction(pending);
    }
  }, [applyPendingAction]);

  // ★3 狂熱快閃：答對即時 +2 好感（頭 3 題答啱額外 +10 = +12），且照用每 2 題輪換次序（神秘學姐答啱同樣即刻現身）
  const onRushAnswer = useCallback((isCorrect: boolean) => {
    const cur = profileRef.current;
    const curRotIdx = cur.rotationIndex % ROTATION_SENPAIS.length;
    const curSenpai = ROTATION_SENPAIS[curRotIdx] ?? activeSenpais[0];
    const sid = curSenpai.id;
    const wasRevealed = isSenpaiRevealed(cur.revealed, curSenpai);

    let nextAff = cur.affection[sid] ?? 0;
    let nextUnlocked = cur.unlocked[sid] ?? [];
    let nextRevealed = cur.revealed;
    let nextEarlyCorrectCount = cur.earlyCorrectCount;
    let nextFirstPhotoCelebrated = cur.firstPhotoCelebrated;
    let justRevealed = false;

    if (isCorrect) {
      rushScoreRef.current += 1;
      const earlyBoost = applyEarlyAffectionBoost(RUSH_AFFECTION_PER_HIT, true, cur.earlyCorrectCount);
      const rushDelta = earlyBoost.effectiveDelta;
      nextEarlyCorrectCount = earlyBoost.nextCorrectCount;
      rushAffectionRef.current += rushDelta;
      nextAff = Math.max(0, nextAff + rushDelta);
      if (curSenpai.status === 'coming_soon' && !wasRevealed) {
        const key = charKeyFor(curSenpai);
        nextRevealed = { ...cur.revealed, [key]: true };
        justRevealed = true;
        pushToast(`✨ ${curSenpai.name} 加入伴讀行列！`);
      }
      const hadAnyUnlockedBefore = Object.values(cur.unlocked).some(ids => ids.length > 0);
      const shouldCelebrateFirstPhoto = !hadAnyUnlockedBefore && !cur.firstPhotoCelebrated;
      let newlyList = checkUnlocks(sid, nextAff, nextUnlocked);
      if (shouldCelebrateFirstPhoto && newlyList.length === 0 && curSenpai.unlockables?.[0]) {
        const firstUnlock = curSenpai.unlockables[0].gallery;
        if (!nextUnlocked.includes(firstUnlock.id)) {
          newlyList = [firstUnlock];
        }
      }
      if (newlyList.length > 0) {
        nextUnlocked = [...nextUnlocked, ...newlyList.map(g => g.id)];
        if (shouldCelebrateFirstPhoto) {
          nextFirstPhotoCelebrated = true;
          setFirstPhotoToast({
            senpaiName: curSenpai.name,
            accentColor: curSenpai.themeColor ?? '#FFB85C',
            photo: newlyList[0],
            affectionDelta: rushDelta,
            boosted: earlyBoost.boosted,
            extraUnlockedCount: Math.max(0, newlyList.length - 1),
          });
        } else {
          pushToast(
            newlyList.length > 1
              ? `📸 解鎖「${newlyList[0].title}」等 ${newlyList.length} 張！`
              : `📸 解鎖「${newlyList[0].title}」！`
          );
        }
      }
    }

    const nextTurnCount = cur.turnQuestionCount + 1;
    const shouldRotate = nextTurnCount >= QUESTIONS_PER_TURN;
    const nextRotIdx = shouldRotate ? (curRotIdx + 1) % ROTATION_SENPAIS.length : curRotIdx;
    const earnedTicket = shouldRotate && curSenpai.status === 'coming_soon' ? 1 : 0;
    const nextTickets = cur.raffleTickets + earnedTicket;
    const departedUnrevealed =
      shouldRotate && curSenpai.status === 'coming_soon' && !wasRevealed && !justRevealed;

    const nextProfile: DemoProfile = {
      ...cur,
      revealed: nextRevealed,
      affection: { ...cur.affection, [sid]: nextAff },
      unlocked: { ...cur.unlocked, [sid]: nextUnlocked },
      rotationIndex: nextRotIdx,
      turnQuestionCount: shouldRotate ? 0 : nextTurnCount,
      raffleTickets: nextTickets,
      earlyCorrectCount: nextEarlyCorrectCount,
      firstPhotoCelebrated: nextFirstPhotoCelebrated,
    };
    profileRef.current = nextProfile;
    setProfile(nextProfile);
    if (justRevealed) {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(nextProfile));
      } catch { /* ignore */ }
    }

    if (departedUnrevealed) {
      pushToast('🌫️ 神秘學姐保持神秘離場…下次答啱 1 題即現身！');
      if (earnedTicket > 0) {
        pushToast(`🎁 完成神秘突襲！獲得 1 張獎券（共 ${nextTickets} 張）`);
      }
    } else if (earnedTicket > 0) {
      pushToast(`🎁 完成 ${curSenpai.name} 突襲考驗！獲得 1 張獎券（共 ${nextTickets} 張）`);
    }
  }, [checkUnlocks, pushToast]);

  const settleRush = useCallback((correctCount: number, exitedEarly: boolean) => {
    if (!rushActiveRef.current) return;
    rushActiveRef.current = false;
    setRushActive(false);
    const prevPb = loadRushPb();
    const isNewRecord = correctCount > 0 && correctCount > prevPb;
    const bestPb = isNewRecord ? correctCount : prevPb;
    if (isNewRecord) {
      saveRushPb(bestPb);
    }
    setRushPb(bestPb);
    setRushSummary({
      correctCount,
      affectionEarned: rushAffectionRef.current,
      bestPb,
      isNewRecord,
      exitedEarly,
    });
  }, []);

  const startRushRound = useCallback(() => {
    setRushSummary(null);
    rushScoreRef.current = 0;
    rushAffectionRef.current = 0;
    rushActiveRef.current = true;
    setRushActive(true);
    setRushRunId(r => r + 1);
    setScreen('rush');
  }, []);

  const onSwitchScreen = useCallback((next: 'study' | 'gallery' | 'rush' | 'tickets', subTab?: 'photos' | 'notes') => {
    if (subTab) setGalleryTab(subTab);
    if (next === screen && !subTab) return;
    if (feedbackTimer.current) {
      window.clearTimeout(feedbackTimer.current);
      feedbackTimer.current = null;
      setFeedback(null);
      setRevealCeremony(null);
    }
    if (screen === 'rush' && next !== 'rush' && rushActiveRef.current) {
      settleRush(rushScoreRef.current, true);
      setScreen(next);
      return;
    }
    if (next === 'rush') {
      if (intruderTimerRef.current) {
        window.clearTimeout(intruderTimerRef.current);
        intruderTimerRef.current = null;
      }
      setIntruder(null);
      setModalOpen(false);
      startRushRound();
      return;
    }
    setRushSummary(null);
    setScreen(next);
  }, [screen, settleRush, startRushRound]);

  const skipFeedback = useCallback(() => {
    if (!feedback || modalOpen) return;
    if (feedbackTimer.current) {
      window.clearTimeout(feedbackTimer.current);
      feedbackTimer.current = null;
    }
    applyPendingAction(feedback.pending);
  }, [feedback, modalOpen, applyPendingAction]);

  const onToggleStar = useCallback((sheetId: string) => {
    setProfile(p => {
      const exists = p.starredCheatSheets.includes(sheetId);
      const starredCheatSheets = exists
        ? p.starredCheatSheets.filter(id => id !== sheetId)
        : [...p.starredCheatSheets, sheetId];
      return { ...p, starredCheatSheets };
    });
  }, []);

  // 🏪 學姐小賣部購買（純搞笑：扣對應 1/2/3 張券＋計入溫書印仔簿，好感度／解鎖／題目完全不變）
  const onBuyCanteenItem = useCallback((item: CanteenItem) => {
    const cur = profileRef.current;
    if (cur.raffleTickets < item.cost) {
      pushToast(`券唔夠喎（需要 ${item.cost} 張）～去搵神秘學姐啦`);
      return;
    }

    const curRotIdx = cur.rotationIndex % ROTATION_SENPAIS.length;
    const curSenpai = ROTATION_SENPAIS[curRotIdx] ?? activeSenpais[0];
    const curUnrevealed =
      curSenpai.status === 'coming_soon' && !isSenpaiRevealed(cur.revealed, curSenpai);

    const prevSpent = cur.canteenSpent;
    const nextSpent = prevSpent + item.cost;
    const nextTickets = cur.raffleTickets - item.cost;

    const nextProfile: DemoProfile = {
      ...cur,
      raffleTickets: nextTickets,
      canteenSpent: nextSpent,
    };
    profileRef.current = nextProfile;
    setProfile(nextProfile);
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(nextProfile));
    } catch { /* ignore */ }

    const line = getCanteenDialogue(curSenpai.id, item.id, curUnrevealed);
    const seq = ++canteenSeqRef.current;

    if (canteenEmojiTimerRef.current) window.clearTimeout(canteenEmojiTimerRef.current);
    if (canteenLineTimerRef.current) window.clearTimeout(canteenLineTimerRef.current);

    setCanteenOpen(false);
    setCanteenReaction({
      seq,
      senpaiId: curSenpai.id,
      emoji: item.emoji,
      itemName: item.name,
      line,
      mood: item.mood,
      showEmoji: true,
    });

    if (screen !== 'study') {
      const speaker = curUnrevealed ? '❓ 神秘學姐' : curSenpai.name;
      pushToast(`${item.emoji} ${speaker}：${line}`);
    }

    canteenEmojiTimerRef.current = window.setTimeout(() => {
      setCanteenReaction(r => (r && r.seq === seq ? { ...r, showEmoji: false } : r));
      canteenEmojiTimerRef.current = null;
    }, 2200);

    canteenLineTimerRef.current = window.setTimeout(() => {
      setCanteenReaction(r => (r && r.seq === seq ? null : r));
      canteenLineTimerRef.current = null;
    }, 8000);

    // 📒 溫書印仔簿里程碑（10 / 25 / 45）
    const prevTitle = getUnlockedTitle(prevSpent);
    const nextTitle = getUnlockedTitle(nextSpent);
    if (nextTitle && nextTitle.threshold !== prevTitle?.threshold) {
      pushToast(`🏅 解鎖稱號「${nextTitle.title}」！`);
    }
    if (prevSpent < EXAM_EVE_LETTER_THRESHOLD && nextSpent >= EXAM_EVE_LETTER_THRESHOLD) {
      if (examLetterTimerRef.current) window.clearTimeout(examLetterTimerRef.current);
      examLetterTimerRef.current = window.setTimeout(() => {
        setExamEveLetterOpen(true);
        examLetterTimerRef.current = null;
      }, 1100);
    }
  }, [pushToast, screen]);

  useEffect(() => () => {
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    if (intruderTimerRef.current) window.clearTimeout(intruderTimerRef.current);
    if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    if (canteenEmojiTimerRef.current) window.clearTimeout(canteenEmojiTimerRef.current);
    if (canteenLineTimerRef.current) window.clearTimeout(canteenLineTimerRef.current);
    if (examLetterTimerRef.current) window.clearTimeout(examLetterTimerRef.current);
  }, []);

  const onReset = () => {
    if (window.confirm('重設 demo 進度？')) {
      localStorage.removeItem(STORE_KEY);
      window.location.reload();
    }
  };

  const activeGoal = useMemo(() => {
    const thresholds = (senpai.unlockables ?? [])
      .map(u => u.requiredAffection)
      .sort((a, b) => a - b);
    return thresholds.find(t => t > affection) ?? thresholds[thresholds.length - 1] ?? DEFAULT_AFFECTION_GOAL;
  }, [senpai, affection]);
  const affPct = isUnrevealedMystery
    ? 0
    : Math.min(100, (affection / activeGoal) * 100);
  const visibleOptions = useMemo(
    () => (eliminatedIds.length > 0 ? options.filter(o => !eliminatedIds.includes(o.id)) : options),
    [options, eliminatedIds]
  );
  const filteredNotes = pack.cheatSheets.filter(n =>
    starOnly ? profile.starredCheatSheets.includes(n.id) : true
  );
  const nightTint = isRevealedNewSenpai
    ? (mysteryPersona?.fallbackTint ?? 'rgba(20, 18, 26, 0.25)')
    : (SENPAI_NIGHT_TINT[senpai.id] ?? 'rgba(20, 18, 26, 0.25)');
  const senpaiAccentColor = isUnrevealedMystery
    ? '#818CF8'
    : (mysteryPersona?.accentColor ?? senpai.themeColor ?? '#FFB85C');

  return (
    <div
      className={`night-study-root relative mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-[#14121A] text-[#F8F4EC] ${
        feedback && !modalOpen && !canteenOpen && !examEveLetterOpen && !firstPhotoToast ? 'cursor-pointer' : ''
      }`}
      onClick={feedback && !modalOpen && !canteenOpen && !examEveLetterOpen && !firstPhotoToast ? skipFeedback : undefined}
    >
      {/* 景深書枱底層（暖光斑 bokeh，純 radial-gradient 零 CSS blur） */}
      <div className="desk-bokeh-layer" aria-hidden="true">
        <div className="desk-bokeh-orb desk-bokeh-orb--1" />
        <div className="desk-bokeh-orb desk-bokeh-orb--2" />
        <div className="desk-bokeh-orb desk-bokeh-orb--3" />
      </div>

      {/* Toasts（高於 Bottom Sheet 與全屏卡片，確保券唔夠 toast 清晰可見） */}
      <div className="pointer-events-none absolute inset-x-0 top-[44px] z-[70] flex flex-col items-center gap-1 px-4">
        {toasts.map(t => (
          <div
            key={t.id}
            className="toast-enter rounded-full border border-[#FFB85C]/40 bg-[#1A1622]/95 px-3 py-1 text-center text-[11px] font-bold text-[#FAF4E8] shadow-lg"
          >
            {t.text}
          </div>
        ))}
      </div>

      {screen === 'study' ? (
        <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* 2. 學姐舞台（含頂浮 7% 空間；clamp(210px,42dvh,350px)；全幅去圓角） */}
          <section
            data-testid="stage-section"
            data-senpai-id={senpai.id}
            data-senpai-status={senpai.status}
            data-revealed={isRevealed ? 'true' : 'false'}
            className="relative h-[clamp(210px,42dvh,350px)] w-full shrink-0 overflow-hidden bg-[#14121A]"
          >
            {/* 1. 頂浮 7%：absolute 疊頂毛玻璃無框單行（名·稱號·進度·♥·🎫） */}
            <header className="night-top-hud absolute inset-x-0 top-0 z-20 flex h-11 items-center justify-between gap-1 px-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden text-xs">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: senpaiAccentColor }}
                />
                <span
                  data-testid="current-senpai-banner"
                  data-senpai-id={senpai.id}
                  data-senpai-status={senpai.status}
                  data-revealed={isRevealed ? 'true' : 'false'}
                  className={`truncate font-bold tracking-tight ${
                    isUnrevealedMystery ? 'text-indigo-200' : 'text-[#FAF4E8]'
                  }`}
                >
                  {isUnrevealedMystery ? '❓ 神秘學姐' : senpai.name}
                </span>
                {canteenTitle && (
                  <span
                    data-testid="canteen-title-badge"
                    title={`溫書印仔簿稱號（累積消費 ${profile.canteenSpent} 張券）`}
                    className="shrink-0 rounded-full border border-[#FFB85C]/55 bg-[#FFB85C]/20 px-1.5 py-0.5 text-[9px] font-black leading-none text-[#FFD79A]"
                  >
                    {canteenTitle.title}
                  </span>
                )}
                <span className="shrink-0 text-[#F8F4EC]/35">·</span>
                <span
                  data-testid="turn-progress"
                  className="shrink-0 text-[11px] font-semibold tabular-nums text-[#F8F4EC]/80"
                >
                  {profile.turnQuestionCount + 1}/{QUESTIONS_PER_TURN}
                </span>
                <span className="shrink-0 text-[#F8F4EC]/35">·</span>
                <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[#F8F4EC]/70">
                  {qIdx + 1}/{QUESTIONS.length}
                </span>
                {profile.combo >= 2 && (
                  <span className="shrink-0 text-[10px] font-black text-[#FFB85C]">
                    🔥{profile.combo}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <div className="flex items-baseline gap-1">
                  <span data-testid="affection-value" className="text-xs font-extrabold text-rose-300">
                    ♥<RollingNumber value={affection} />
                  </span>
                  <span
                    data-testid="total-affection"
                    className="text-[10px] font-medium text-[#F8F4EC]/55"
                    title="全體總好感"
                  >
                    總<RollingNumber value={totalAffection} />
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="raffle-tickets"
                  onClick={e => { e.stopPropagation(); setCanteenOpen(true); }}
                  className="ticket-stub inline-flex items-center gap-0.5 px-2 py-1 text-[10px] font-black leading-none tabular-nums active:scale-[0.98]"
                  title="開啟學姐小賣部"
                >
                  <span className="[filter:drop-shadow(0_1px_1px_rgba(20,18,26,0.85))]">🎫</span>
                  <span>×{profile.raffleTickets}</span>
                </button>
                <button
                  type="button"
                  onClick={e => { e.stopPropagation(); onReset(); }}
                  title="重設進度"
                  className="px-0.5 text-xs font-bold text-[#F8F4EC]/50 transition-transform hover:text-[#FFB85C] active:scale-[0.98]"
                >
                  ↺
                </button>
              </div>

              {/* 頂列底邊極細好感進度線 */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-white/10">
                <div
                  className={`h-full transition-[width] duration-300 ${
                    isUnrevealedMystery ? 'bg-indigo-400' : 'bg-[#FFB85C]'
                  }`}
                  style={{ width: `${affPct}%` }}
                />
              </div>
            </header>

            {/* 學姐立繪層（切學姐 scale(1.03→1) 320ms 淡入） */}
            <div key={`${senpai.id}-${rotationIdx}`} className="stage-fade absolute inset-0">
              {isUnrevealedMystery ? (
                <div className="mystery-silhouette-wrap absolute inset-0 bg-[#141222]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-1/2 h-60 w-60 -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(99,102,241,0.34) 0%, rgba(99,102,241,0.10) 50%, transparent 74%)',
                    }}
                  />
                  <img
                    data-testid="silhouette-img"
                    src={silhouette.src}
                    alt="神秘學姐剪影"
                    className="sprite-img mystery-silhouette absolute inset-0 h-full w-full"
                    style={{ objectPosition: silhouette.pos, filter: 'brightness(0) contrast(1.2)' }}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 select-none text-5xl font-black text-[#FFB85C]/90 drop-shadow"
                  >
                    ?
                  </span>
                </div>
              ) : isRevealedNewSenpai ? (
                hasRealSprite ? (
                  /* 真圖已放入 public/assets/sprites/{char}_default.webp → 自動生效 */
                  <img
                    key={`${senpai.id}-real`}
                    data-testid="revealed-sprite-img"
                    src={reservedSpritePathFor(senpai)}
                    alt={senpai.name}
                    className={`sprite-img absolute inset-0 h-full w-full ${
                      revealCeremony ? 'reveal-color-in' : ''
                    }`}
                    style={{ objectPosition: '50% 20%' }}
                  />
                ) : (
                  /* 未有真圖 fallback：彩色 active 姿勢圖 + 專屬色溫濾鏡（唔再黑剪影） */
                  <img
                    key={`${senpai.id}-fallback`}
                    data-testid="revealed-fallback-img"
                    src={silhouette.src}
                    alt={senpai.name}
                    className={`sprite-img absolute inset-0 h-full w-full ${
                      revealCeremony ? 'reveal-color-in' : ''
                    }`}
                    style={{
                      objectPosition: silhouette.pos,
                      filter: mysteryPersona?.fallbackFilter ?? 'hue-rotate(24deg) saturate(1.15)',
                    }}
                  />
                )
              ) : (() => {
                const src = spritePath(senpai, currentMood);
                const pos = spriteObjectPosition(senpai.id, currentMood);
                const closeup = isCloseupSprite(senpai.id, currentMood);
                return closeup ? (
                  <>
                    <div aria-hidden="true" className="sprite-closeup-night-bg" />
                    <img
                      key={`${senpai.id}-${currentMood}`}
                      src={src}
                      alt={senpai.name}
                      className="sprite-closeup-fg"
                      style={{ objectPosition: pos }}
                    />
                  </>
                ) : (
                  <img
                    key={`${senpai.id}-${currentMood}`}
                    src={src}
                    alt={senpai.name}
                    className="sprite-img absolute inset-0 h-full w-full"
                    style={{ objectPosition: pos }}
                  />
                );
              })()}
            </div>

            {/* 學姐背景融合色溫濾層（320ms 緩變） */}
            {!isUnrevealedMystery && (
              <div
                aria-hidden="true"
                className="stage-temp-tint pointer-events-none absolute inset-0 z-[1]"
                style={{ backgroundColor: nightTint }}
              />
            )}

            {/* 右上 45° 暖燈斜照（soft-light） + 連擊 ≥3 燈增亮 */}
            <div aria-hidden="true" className="stage-warm-lamp pointer-events-none absolute inset-0 z-[2]" />
            <div
              aria-hidden="true"
              className={`stage-warm-lamp-boost pointer-events-none absolute inset-0 z-[2] ${
                profile.combo >= 3 ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* 暗角 inset 0 0 40px #14121AC8 + 上下柔化 */}
            <div aria-hidden="true" className="stage-vignette pointer-events-none absolute inset-0 z-[3]" />

            {/* 答對暖塵飄粒子 */}
            {dustBurstId > 0 && (
              <div key={dustBurstId} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[9]">
                {DUST_PARTICLES.map((p, i) => (
                  <span
                    key={i}
                    className="warm-dust"
                    style={{
                      left: p.left,
                      bottom: p.bottom,
                      width: `${p.size}px`,
                      height: `${p.size}px`,
                      animationDelay: p.delay,
                      ['--dx' as string]: p.dx,
                      ['--dx2' as string]: p.dx2,
                    }}
                  />
                ))}
              </div>
            )}

            {/* 剪影學姐（未現身）標記＋persona 提示（位於頂列下方） */}
            {isUnrevealedMystery && (
              <div className="pointer-events-none absolute left-3 top-12 z-10 flex max-w-[82%] flex-col items-start gap-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    data-testid="mystery-badge"
                    className="rounded-sm border border-indigo-400/55 bg-[#14121A]/90 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-indigo-100"
                  >
                    ❓ 神秘學姐
                  </span>
                  <span className="rounded-sm border border-[#FFB85C]/45 bg-[#14121A]/85 px-1.5 py-0.5 text-[10px] font-bold text-[#FFD79A]">
                    答啱 1 題即現身 · 🎁獎券
                  </span>
                </div>
                {mysteryPersona && (
                  <span
                    data-testid="mystery-persona-hint"
                    className="rounded-sm border border-white/15 bg-[#14121A]/82 px-2 py-0.5 text-[10px] font-medium text-[#F8F4EC]/90"
                  >
                    「{mysteryPersona.mysteryHint}」
                  </span>
                )}
              </div>
            )}

            {/* 已現身新學姐（未有真圖 fallback）彩色舞台名牌（左下肩位，唔遮面亦唔撞頂部 toast） */}
            {isRevealedNewSenpai && !hasRealSprite && !revealCeremony && (
              <div
                data-testid="revealed-nameplate"
                className="revealed-nameplate pointer-events-none absolute bottom-[72px] left-3 z-[8] flex items-center gap-2 rounded-lg border px-2.5 py-1.5"
                style={{ borderColor: `${senpaiAccentColor}80` }}
              >
                <span
                  aria-hidden="true"
                  className="h-6 w-1 shrink-0 rounded-full"
                  style={{ backgroundColor: senpaiAccentColor }}
                />
                <div className="min-w-0 leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black tracking-tight text-[#FAF4E8]">
                      {senpai.name}
                    </span>
                    {mysteryPersona && (
                      <span
                        className="rounded-xs px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-[#14121A]"
                        style={{ backgroundColor: senpaiAccentColor }}
                      >
                        {mysteryPersona.personaTag}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[9px] font-medium text-[#F8F4EC]/70">
                    {senpai.title} · 已加入輪流考
                  </p>
                </div>
              </div>
            )}

            {/* 神秘學姐「答啱即現身」演出層：白光閃 + 剪影淡出 + Persona 卡彈出 */}
            {revealCeremony && (
              <div
                data-testid="reveal-ceremony"
                className="pointer-events-none absolute inset-0 z-[15] overflow-hidden"
              >
                {/* 剪影淡出層 */}
                <img
                  aria-hidden="true"
                  src={revealCeremony.silhouetteSrc}
                  alt=""
                  className="sprite-img mystery-silhouette reveal-silhouette-fade absolute inset-0 h-full w-full"
                  style={{ objectPosition: revealCeremony.silhouettePos, filter: 'brightness(0) contrast(1.2)' }}
                />
                {/* 白光閃層 */}
                <div aria-hidden="true" className="reveal-white-flash absolute inset-0 z-[1]" />
                {/* Persona 現身卡 */}
                <div className="absolute inset-x-4 bottom-[66px] top-[52px] z-[2] flex items-center justify-center">
                  <div
                    data-testid="reveal-persona-card"
                    className="reveal-card-enter w-full max-w-[300px] rounded-2xl border bg-[#14121A]/92 px-4 py-3 text-center shadow-[0_14px_34px_rgba(0,0,0,0.72)]"
                    style={{ borderColor: `${revealCeremony.accentColor}B3` }}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="rounded-full bg-[#FFB85C]/20 px-2 py-0.5 text-[10px] font-black text-[#FFD79A]">
                        ✨ 神秘學姐現身
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-black text-[#14121A]"
                        style={{ backgroundColor: revealCeremony.accentColor }}
                      >
                        {revealCeremony.personaTag}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-center gap-1.5">
                      <span className="text-xl font-black tracking-tight text-[#FAF4E8]">
                        {revealCeremony.senpai.name}
                      </span>
                      <span className="text-[11px] font-semibold text-[#F8F4EC]/70">
                        {revealCeremony.senpai.title}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#F8F4EC]/90">
                      {revealCeremony.personaLine}
                    </p>
                    <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#FFB85C] px-3 py-0.5 text-[11px] font-black text-[#14121A]">
                      ✨ 正式加入輪流考！
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 3. IM 私訊風對話氣泡 + 右側彈簧拍立得亂入（bottom-4 避開下方 -mt-3 試卷） */}
            <div className="pointer-events-none absolute inset-x-3 bottom-4 z-10 flex flex-col items-end gap-1.5">
              {intruder && <IntruderOverlay key={intruder.id} senpai={intruder.senpai} line={intruder.line} />}
              <div
                data-testid="main-dialogue-bubble"
                data-canteen-dialogue={!feedback && activeCanteenReaction ? 'true' : 'false'}
                data-canteen-item={!feedback && activeCanteenReaction ? activeCanteenReaction.itemName : ''}
                className={`im-bubble pointer-events-auto flex w-full items-end justify-between gap-2 rounded-2xl rounded-bl-sm px-3 py-1.5 ${
                  feedback?.isSpam || spamLock ? 'spam-jitter' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  {!feedback && activeCanteenReaction && (
                    <div className="mb-0.5 flex items-center gap-1.5 text-[10px] font-black text-[#FFD79A]">
                      <span>{isUnrevealedMystery ? '❓ 神秘學姐' : senpai.name}</span>
                      <span className="rounded-full bg-[#FFB85C]/20 px-1.5 py-0.2 text-[9px] font-bold text-[#FFD79A]">
                        {activeCanteenReaction.emoji} {activeCanteenReaction.itemName}
                      </span>
                    </div>
                  )}
                  <p
                    className={`${
                      !feedback && activeCanteenReaction ? 'line-clamp-3' : 'line-clamp-2'
                    } text-xs leading-snug text-[#F8F4EC]`}
                  >
                    <MathText
                      text={
                        feedback?.line ??
                        activeCanteenReaction?.line ??
                        defaultLine(senpai.id, isRevealed)
                      }
                    />
                  </p>
                </div>
                <span className="shrink-0 text-[9px] leading-none tabular-nums text-[#FFB85C]/85">
                  23:47 ✓✓
                </span>
              </div>
            </div>

            {/* 🏪 小賣部購買後彈出貨品 emoji 大圖（純 CSS/emoji，短暫顯示） */}
            {activeCanteenReaction?.showEmoji && (
              <CanteenEmojiPop
                emoji={activeCanteenReaction.emoji}
                itemName={activeCanteenReaction.itemName}
                popKey={activeCanteenReaction.seq}
              />
            )}

            {/* 前期好感加成徽章（頭 3 題答啱 +10♥） */}
            {profile.earlyCorrectCount < EARLY_BOOST_CORRECT_LIMIT && !isUnrevealedMystery && (
              <div
                data-testid="early-boost-badge"
                className="pointer-events-none absolute left-3 top-12 z-10 rounded-full border border-[#FFB85C]/50 bg-[#14121A]/85 px-2.5 py-0.5 text-[10px] font-black text-[#FFD79A] shadow"
              >
                ⚡ 新手+{EARLY_BOOST_BONUS}♥ · 剩 {EARLY_BOOST_CORRECT_LIMIT - profile.earlyCorrectCount} 題
              </div>
            )}

            {/* 好感度飄字 */}
            {floatText && (
              <span
                key={floatText.id}
                data-testid="affection-float"
                className={`night-affection-float pointer-events-none absolute right-4 top-12 z-20 text-base font-black drop-shadow ${
                  floatText.delta > 0 ? 'text-[#FFB85C]' : 'text-rose-400'
                }`}
              >
                {floatText.delta > 0
                  ? `+${floatText.delta} ♥${floatText.boosted ? ` (+${EARLY_BOOST_BONUS})` : ''}`
                  : `${floatText.delta} ♥`}
              </span>
            )}
          </section>

          {/* 4. 試卷 24%（-mt-3 壓上舞台）：米紙 #FAF4E8 + feTurbulence + 橫格≤.06 + -0.4deg 微斜 + 深影 */}
          <section className="relative z-10 -mt-3 flex min-h-0 flex-[1_1_25%] flex-col overflow-hidden px-3 pb-1 pt-0.5">
            <div className="relative flex min-h-0 flex-1 flex-col">
              {/* 舊卡左抽（240ms） */}
              {exitingQ && (
                <div
                  key={exitingQ.key}
                  aria-hidden="true"
                  className="exam-paper paper-draw-out pointer-events-none absolute inset-0 z-0 flex flex-col overflow-hidden rounded-xl px-3.5 py-2.5"
                >
                  <div className="relative z-[1] line-clamp-3 text-[15px] leading-relaxed text-[#18161F]">
                    <MathText text={exitingQ.stem} />
                  </div>
                </div>
              )}

              {/* 當前試卷（新卡右落 260ms） */}
              <div
                key={currentQ.id}
                data-testid="question-card"
                className={`exam-paper paper-drop-in relative z-[1] flex min-h-[82px] flex-1 flex-col overflow-hidden rounded-xl px-3.5 py-2 ${
                  betMode === 'double' ? 'ring-1 ring-[#E11D48]/60' : ''
                }`}
              >
                {/* 試卷頂行：左 Tier 膠帶 / 右 印章風押注＋刪錯＋提示 */}
                <div className="relative z-[1] mb-1 flex shrink-0 items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {currentTier === 2 ? (
                      <span className="mint-tape shrink-0">【起手式拆解】</span>
                    ) : currentTier === 1 ? (
                      <span className="sky-tape shrink-0">【概念確認】</span>
                    ) : (
                      <span className="truncate text-[11px] font-bold tracking-wide text-[#57534E]">
                        Tier 3 · 標準題
                      </span>
                    )}
                    {betMode === 'double' && (
                      <span
                        data-testid="bet-active-badge"
                        className="shrink-0 rounded-xs bg-[#E11D48] px-1.5 py-0.5 text-[9px] font-black leading-none text-[#FAF4E8]"
                      >
                        已押×2
                      </span>
                    )}
                    {currentTier === 3 && t3WrongStreak === 1 && (
                      <span className="shrink-0 rounded-xs bg-amber-200/85 px-1.5 py-0.5 text-[9px] font-bold leading-none text-[#92400E]">
                        再錯1次拆解
                      </span>
                    )}
                  </div>

                  {/* 押注印章掣縮右上 + 刪錯印章 + 提示 */}
                  <div
                    className="flex shrink-0 items-center gap-1.5"
                    onClick={e => e.stopPropagation()}
                  >
                    {!(betMode !== null && feedback) && (
                      <div data-testid="bet-row" className="flex items-center gap-1.5">
                        <button
                          type="button"
                          data-testid="bet-double-btn"
                          disabled={betMode !== null || !!feedback || spamLock || modalOpen}
                          onClick={onSelectDoubleBet}
                          className={`bet-stamp rounded-xs px-1.5 py-0.5 text-[10px] font-black leading-none active:scale-[0.98] ${
                            betMode === 'double'
                              ? 'bet-stamp--active'
                              : betMode === 'eliminate' || !!feedback || spamLock || modalOpen
                                ? 'opacity-40'
                                : ''
                          }`}
                        >
                          {betMode === 'double' ? '押×2✓' : '押×2'}
                        </button>
                        <button
                          type="button"
                          data-testid="bet-eliminate-btn"
                          disabled={betMode !== null || !!feedback || spamLock || modalOpen}
                          onClick={onSelectEliminate}
                          className={`elim-stamp rounded-xs px-1.5 py-0.5 text-[10px] font-black leading-none active:scale-[0.98] ${
                            betMode === 'eliminate'
                              ? 'elim-stamp--active'
                              : betMode === 'double' || !!feedback || spamLock || modalOpen
                                ? 'opacity-40'
                                : ''
                          }`}
                        >
                          {betMode === 'eliminate' ? '刪2✓' : '✂刪錯'}
                        </button>
                      </div>
                    )}
                    {currentTier !== 2 && (
                      <button
                        type="button"
                        onClick={e => { e.stopPropagation(); setShowHint(v => !v); }}
                        className="rounded-xs border border-[#92400E]/30 bg-[#FEF3C7]/80 px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#78350F] active:scale-[0.98]"
                      >
                        💡
                      </button>
                    )}
                  </div>
                </div>

                {/* 題幹（overflow-x-auto 保護 KaTeX，文字對比 >12:1，對齊 24px 紙格線） */}
                <div className="relative z-[1] min-h-0 flex-1 overflow-x-auto overflow-y-auto pt-0.5 text-[15.5px] font-medium leading-[24px] text-[#18161F]">
                  <MathText text={currentQ.stem} />
                </div>

                {currentTier === 2 && (
                  <div className="relative z-[1] mt-1 max-h-12 shrink-0 overflow-x-auto overflow-y-auto rounded-md border border-dashed border-emerald-700/35 bg-emerald-100/75 px-2 py-1 text-[11px] leading-snug text-[#064E3B]">
                    🪜 <span className="font-bold">起手提示：</span>
                    <MathText text={currentQ.hint} />
                  </div>
                )}

                {currentTier !== 2 && showHint && (
                  <div className="relative z-[1] mt-1 max-h-12 shrink-0 overflow-x-auto overflow-y-auto rounded-md border border-amber-700/25 bg-amber-100/80 px-2 py-1 text-[11px] leading-snug text-[#451A03]">
                    💡 <MathText text={currentQ.hint} />
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 5. 選項 24%：3 條紙列 + 左圈 A/B/C + 選中掃螢光筆 + 答錯紅劃線 */}
          <section className="relative z-10 flex min-h-0 flex-[1_1_25%] flex-col justify-center gap-2 overflow-hidden px-3 pb-2 pt-1">
            {visibleOptions.map((o, idx) => {
              const isSel = feedback?.selectedId === o.id;
              const isCorrectReveal = !!feedback && o.isCorrect;
              const isWrongSelected = !!feedback && isSel && !o.isCorrect;
              return (
                <button
                  key={o.id}
                  type="button"
                  data-testid="study-option"
                  data-correct={o.isCorrect ? 'true' : 'false'}
                  disabled={!!feedback || spamLock || modalOpen}
                  onClick={e => { e.stopPropagation(); onAnswer(o.id); }}
                  className={`paper-option flex min-h-[44px] max-h-[58px] flex-1 items-center gap-2.5 rounded-lg px-3 py-1.5 text-left ${
                    isCorrectReveal ? 'paper-option--highlight border-[#059669]/60' : ''
                  } ${isWrongSelected ? 'paper-option--wrong border-[#E11D48]/60' : ''} ${
                    betMode === 'double' && !feedback ? 'border-[#E11D48]/50' : ''
                  } ${spamLock ? 'spam-jitter opacity-55' : ''}`}
                >
                  <span
                    className={`relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] text-xs font-extrabold ${
                      isCorrectReveal
                        ? 'border-[#059669] bg-[#059669] text-[#FAF4E8]'
                        : isWrongSelected
                          ? 'border-[#E11D48] text-[#E11D48]'
                          : 'border-[#18161F]/55 text-[#18161F]'
                    }`}
                  >
                    {OPTION_LETTERS[idx] ?? idx + 1}
                  </span>
                  <div className="relative z-[1] min-w-0 flex-1 overflow-x-auto text-[15px] font-semibold leading-tight text-[#18161F]">
                    <MathText text={o.text} />
                  </div>
                </button>
              );
            })}
            {spamLock && (
              <p className="shrink-0 text-center text-[10px] font-bold text-rose-400">
                ⏳ 亂撳鎖定 1.5 秒…學姐睇緊你
              </p>
            )}
          </section>
        </div>
      ) : screen === 'rush' ? (
        <RushMode
          runId={rushRunId}
          questions={QUESTIONS}
          senpai={senpai}
          isRevealed={isRevealed}
          revealedSprite={
            isRevealedNewSenpai
              ? {
                  src: hasRealSprite ? reservedSpritePathFor(senpai) : silhouette.src,
                  pos: hasRealSprite ? '50% 20%' : silhouette.pos,
                  filter: hasRealSprite ? undefined : mysteryPersona?.fallbackFilter,
                  tint: mysteryPersona?.fallbackTint,
                  isFallback: !hasRealSprite,
                  accentColor: senpaiAccentColor,
                  personaTag: mysteryPersona?.personaTag ?? senpai.title,
                }
              : undefined
          }
          rotationKey={`${senpai.id}-${rotationIdx}`}
          turnQuestionCount={profile.turnQuestionCount}
          questionsPerTurn={QUESTIONS_PER_TURN}
          silhouetteSrc={silhouette.src}
          silhouettePos={silhouette.pos}
          affection={affection}
          totalAffection={totalAffection}
          pb={rushPb}
          active={rushActive}
          onAnswer={onRushAnswer}
          onTimeUp={count => settleRush(count, false)}
        />
      ) : screen === 'tickets' ? (
        /* 獎券票根頁：鋸齒票根風 + 抽獎券 + 總好感 + 神秘學姐現身圖鑑 */
        <section className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-3 pt-4">
          <div className="mb-3 flex shrink-0 items-center justify-between">
            <div>
              <h2 className="text-base font-black tracking-tight text-[#FAF4E8]">🎟 深夜獎券袋</h2>
              <p className="text-[11px] text-[#F8F4EC]/60">神秘輪次完成 2 題獲獎券（盲盒獎勵，唔係解鎖門檻）</p>
            </div>
            <button
              type="button"
              onClick={onReset}
              className="rounded-lg border border-white/15 bg-[#1A1622] px-2.5 py-1 text-[11px] font-bold text-[#F8F4EC]/70 active:scale-[0.98]"
            >
              ↺ 重設進度
            </button>
          </div>

          <div className="ticket-stub-card mb-4 shrink-0 px-5 py-4">
            <div className="flex items-center justify-between border-b border-dashed border-[#18161F]/20 pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#78350F]">
                  SENPAI CANTEEN TICKETS
                </p>
                <p className="mt-0.5 text-2xl font-black text-[#18161F]">
                  🎫 ×<RollingNumber value={profile.raffleTickets} />
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold text-[#57534E]">溫書印仔簿</p>
                <p className="text-sm font-black text-[#92400E]">
                  {canteenTitle ? `🏅 ${canteenTitle.title}` : `已消費 ${profile.canteenSpent} 張`}
                </p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-[11px] leading-snug text-[#44403C]">
                憑券去學姐小賣部買 12 款港味小食同限定貨品（平 1／中 2／貴 3 券），聽學姐搞笑對白（零數值影響）
              </p>
              <button
                type="button"
                data-testid="open-canteen-from-tickets"
                onClick={() => setCanteenOpen(true)}
                className="shrink-0 rounded-lg bg-[#1A1622] px-3.5 py-2 text-xs font-black text-[#FFB85C] shadow transition active:scale-[0.98]"
              >
                🏪 學姐小賣部
              </button>
            </div>
          </div>

          <h3 className="mb-2 shrink-0 text-xs font-bold text-[#FFB85C]/90">
            ✨ 神秘學姐現身圖鑑（輪到時答啱 1 題即現身）
          </h3>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
            {upcomingSenpais.map(u => {
              const uRevealed = isSenpaiRevealed(profile.revealed, u);
              const uAff = profile.affection[u.id] ?? 0;
              const uPersona = MYSTERY_PERSONAS[u.id];
              return (
                <div
                  key={u.id}
                  data-testid={`mystery-roster-${charKeyFor(u)}`}
                  data-revealed={uRevealed ? 'true' : 'false'}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#1A1622]/90 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: uRevealed ? (uPersona?.accentColor ?? '#FFB85C') : '#6366F1' }}
                      />
                      <span className="truncate font-bold text-[#FAF4E8]">
                        {uRevealed ? u.name : '❓ 神秘學姐'}
                      </span>
                      {uRevealed && uPersona && (
                        <span
                          className="shrink-0 rounded-xs px-1.5 py-0.5 text-[9px] font-black leading-none text-[#14121A]"
                          style={{ backgroundColor: uPersona.accentColor }}
                        >
                          {uPersona.personaTag}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[10px] text-[#F8F4EC]/65">
                      {uRevealed
                        ? (uPersona?.personaLine ?? u.specialty)
                        : `「${uPersona?.mysteryHint ?? '傳聞中嘅神秘學姐…'}」`}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    {uRevealed ? (
                      <>
                        <div className="text-[10px] font-extrabold text-[#FFB85C]">✨ 已加入</div>
                        <div className="text-[10px] font-bold tabular-nums text-rose-300">{uAff} ♥</div>
                      </>
                    ) : (
                      <span className="rounded-full border border-indigo-400/40 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-200">
                        答啱1題現身
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        /* 圖鑑頁：生活照 + 手寫秘笈 */
        <section className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 items-center gap-2 px-4 pb-2 pt-3">
            <button
              type="button"
              onClick={() => setGalleryTab('photos')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition active:scale-[0.98] ${
                galleryTab === 'photos'
                  ? 'bg-[#FFB85C] text-[#14121A]'
                  : 'border border-white/15 bg-[#1A1622] text-[#F8F4EC]/75'
              }`}
            >
              📸 生活照
            </button>
            <button
              type="button"
              onClick={() => setGalleryTab('notes')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition active:scale-[0.98] ${
                galleryTab === 'notes'
                  ? 'bg-[#FFB85C] text-[#14121A]'
                  : 'border border-white/15 bg-[#1A1622] text-[#F8F4EC]/75'
              }`}
            >
              📝 手寫秘笈
            </button>
            {galleryTab === 'notes' && (
              <button
                type="button"
                onClick={() => setStarOnly(v => !v)}
                className={`ml-auto rounded-full px-3 py-1.5 text-xs font-bold transition active:scale-[0.98] ${
                  starOnly
                    ? 'bg-[#E11D48] text-[#FAF4E8]'
                    : 'border border-rose-400/40 bg-[#1A1622] text-rose-300'
                }`}
              >
                ⭐ 考前必睇 ({profile.starredCheatSheets.length})
              </button>
            )}
          </div>

          <div data-testid="gallery-scroll-area" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-1">
            {galleryTab === 'photos' ? (
              <>
                {gallerySenpais.map(s => {
                  const aff = profile.affection[s.id] ?? 0;
                  const unlocked = profile.unlocked[s.id] ?? [];
                  const unlockables = s.unlockables ?? [];
                  const openCount = unlockables.filter(
                    u => aff >= u.requiredAffection || unlocked.includes(u.gallery.id)
                  ).length;
                  return (
                    <div key={s.id} className="mb-5">
                      <div className="mb-2 flex items-baseline justify-between">
                        <h3 className="text-sm font-bold text-[#FAF4E8]">
                          {s.name} <span className="text-xs font-normal text-[#FFB85C]">{aff} ♥</span>
                        </h3>
                        <span className="text-[11px] font-semibold tabular-nums text-[#F8F4EC]/60">
                          {openCount}/{unlockables.length}
                        </span>
                      </div>
                      <div data-testid={`gallery-grid-${s.id}`} className="grid grid-cols-3 gap-2">
                        {unlockables.map(u => {
                          const g = u.gallery;
                          const isOpen = aff >= u.requiredAffection || unlocked.includes(g.id);
                          return (
                            <button
                              key={g.id}
                              type="button"
                              data-testid="gallery-card"
                              data-unlocked={isOpen ? 'true' : 'false'}
                              disabled={!isOpen}
                              onClick={() => setLightboxId(g.id)}
                              className="relative overflow-hidden rounded-xl border border-white/15 bg-[#1A1622] active:scale-[0.98]"
                              style={{ aspectRatio: '3 / 4' }}
                            >
                              <img
                                src={galleryPath(g.image)}
                                alt={g.title}
                                loading="lazy"
                                decoding="async"
                                className={`h-full w-full object-cover ${
                                  isOpen ? '' : 'scale-110 blur-md brightness-[0.35]'
                                }`}
                              />
                              {!isOpen && (
                                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-[#14121A]/30 px-1 text-center">
                                  <span className="text-base leading-none">🔒</span>
                                  <span className="rounded-full bg-[#14121A]/80 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#FFB85C]">
                                    {u.requiredAffection} ♥
                                  </span>
                                </div>
                              )}
                              <div className="absolute inset-x-0 bottom-0 bg-[#14121A]/80 px-1.5 py-1 text-left">
                                <p className="truncate text-[10px] font-bold text-[#FAF4E8]">{g.title}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {/* 已現身但生活照尚未入庫嘅新學姐：照常顯示獨立好感度線 */}
                {upcomingSenpais
                  .filter(u => isSenpaiRevealed(profile.revealed, u) && (u.unlockables?.length ?? 0) === 0)
                  .map(u => {
                    const uAff = profile.affection[u.id] ?? 0;
                    const uPersona = MYSTERY_PERSONAS[u.id];
                    return (
                      <div
                        key={u.id}
                        className="mb-3 flex items-center justify-between rounded-xl border border-white/10 bg-[#1A1622]/90 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: uPersona?.accentColor ?? '#FFB85C' }}
                            />
                            <span className="text-sm font-bold text-[#FAF4E8]">{u.name}</span>
                            <span className="text-xs font-semibold text-[#FFB85C]">{uAff} ♥</span>
                          </div>
                          <p className="mt-0.5 text-[10px] text-[#F8F4EC]/60">
                            ✨ 已加入伴讀行列 · 生活照籌備中
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[10px] font-bold text-[#F8F4EC]/70">
                          {uPersona?.personaTag ?? u.title}
                        </span>
                      </div>
                    );
                  })}
              </>
            ) : (
              <div className="space-y-3">
                {filteredNotes.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#FFB85C]/35 bg-[#1A1622]/90 p-6 text-center text-xs text-[#F8F4EC]/70">
                    仲未標記「⭐ 考前必睇」秘笈，取消篩選並撳卡片右上角收藏啦～
                  </div>
                ) : (
                  filteredNotes.map(sheet => {
                    const starred = profile.starredCheatSheets.includes(sheet.id);
                    return (
                      <article
                        key={sheet.id}
                        className="exam-paper relative rounded-xl p-3"
                      >
                        <div className="relative z-[1] mb-2 flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <h3 className="text-sm font-bold text-[#18161F]">
                              <MathText text={sheet.title} />
                            </h3>
                            <p className="text-[10px] text-[#57534E]">{sheet.subtitle}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleStar(sheet.id)}
                            aria-pressed={starred}
                            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold transition active:scale-[0.98] ${
                              starred
                                ? 'bg-[#D97706] text-[#FAF4E8]'
                                : 'border border-[#D97706]/40 bg-[#FAF4E8] text-[#92400E]'
                            }`}
                          >
                            {starred ? '⭐ 考前必睇' : '☆ 考前必睇'}
                          </button>
                        </div>

                        <ul className="relative z-[1] space-y-1.5">
                          {sheet.formulas.map(f => (
                            <li
                              key={f.label}
                              className="flex items-baseline gap-2 rounded bg-white/70 px-2 py-1"
                            >
                              <span className="w-[46%] shrink-0 text-[11px] leading-tight text-[#292524]">
                                <MathText text={f.label} />
                              </span>
                              <span className="overflow-x-auto text-sm text-[#18161F]">
                                <MathText text={`$${f.latex}$`} className="hl-marker" />
                              </span>
                            </li>
                          ))}
                        </ul>

                        <ul className="relative z-[1] mt-2 space-y-1.5">
                          {sheet.trapNotes.map((t, i) => (
                            <li
                              key={i}
                              className="trap-sticky rounded-md px-2 py-1.5 text-[11px] leading-snug text-[#991B1B]"
                            >
                              <MathText text={t} />
                            </li>
                          ))}
                        </ul>
                      </article>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 6. 底列 8%：#1A1622 深筆袋色，頂虛線縫邊，5 tabs 縮細 */}
      <nav className="pencil-case-nav relative z-20 flex h-[56px] shrink-0 items-stretch px-1">
        {(
          [
            {
              key: 'study',
              testId: 'nav-tab-study',
              icon: '📖',
              label: '溫習',
              active: screen === 'study',
              onClick: () => onSwitchScreen('study'),
            },
            {
              key: 'rush',
              testId: 'nav-tab-rush',
              icon: '⚡',
              label: '快閃',
              active: screen === 'rush',
              onClick: () => onSwitchScreen('rush'),
            },
            {
              key: 'gallery',
              testId: 'nav-tab-gallery',
              icon: '📸',
              label: `相冊 ${totalUnlockedPhotos}/${totalActivePhotos}`,
              active: screen === 'gallery' && galleryTab === 'photos',
              onClick: () => onSwitchScreen('gallery', 'photos'),
            },
            {
              key: 'notes',
              testId: 'nav-tab-notes',
              icon: '📝',
              label: '秘笈',
              active: screen === 'gallery' && galleryTab === 'notes',
              onClick: () => onSwitchScreen('gallery', 'notes'),
            },
            {
              key: 'tickets',
              testId: 'nav-tab-tickets',
              icon: '🎟',
              label: `獎券×${profile.raffleTickets}`,
              active: screen === 'tickets',
              onClick: () => onSwitchScreen('tickets'),
            },
          ] as const
        ).map(tab => (
          <button
            key={tab.key}
            type="button"
            data-testid={tab.testId}
            onClick={e => { e.stopPropagation(); tab.onClick(); }}
            className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 transition-transform active:scale-[0.98] ${
              tab.active
                ? tab.key === 'rush'
                  ? 'text-[#FFB85C]'
                  : 'text-[#FFB85C]'
                : 'text-[#A097B3]'
            }`}
          >
            {tab.active && (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[2px] w-7 rounded-full bg-[#FFB85C]"
              />
            )}
            <span className="text-sm leading-none">{tab.icon}</span>
            <span className="text-[10px] font-bold leading-none tracking-tight">{tab.label}</span>
          </button>
        ))}
      </nav>

      {/* ★3 狂熱快閃結算 Modal */}
      {rushSummary && (
        <div
          data-testid="rush-summary"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0910]/85 p-6"
          onClick={e => e.stopPropagation()}
        >
          <div
            className={`exam-paper w-full max-w-xs rounded-2xl p-5 text-center ${
              rushSummary.isNewRecord ? 'pb-shake ring-2 ring-[#FFB85C]' : ''
            }`}
          >
            <div className="relative z-[1]">
              {rushSummary.isNewRecord && (
                <div
                  data-testid="rush-new-record"
                  className="mb-2 inline-block rounded-xs bg-[#E11D48] px-3 py-0.5 text-xs font-black text-[#FAF4E8]"
                >
                  🏆 新紀錄
                </div>
              )}
              <h3 className="text-lg font-black text-[#18161F]">
                {rushSummary.exitedEarly ? '⚡ 快閃提前結算' : '⚡ 30 秒快閃完結！'}
              </h3>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-emerald-700/20 bg-emerald-50/90 p-3">
                  <p className="text-[11px] font-bold text-[#065F46]">本輪答對</p>
                  <p data-testid="rush-summary-score" className="mt-0.5 text-2xl font-black text-[#064E3B]">
                    {rushSummary.correctCount}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-700/20 bg-amber-50/90 p-3">
                  <p className="text-[11px] font-bold text-[#92400E]">最佳紀錄 PB</p>
                  <p data-testid="rush-summary-pb" className="mt-0.5 text-2xl font-black text-[#78350F]">
                    {rushSummary.bestPb}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs font-bold text-[#BE123C]">
                已即時入帳 +{rushSummary.affectionEarned} ♥ 好感度
              </p>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  data-testid="rush-retry-btn"
                  onClick={startRushRound}
                  className="flex-1 rounded-xl bg-[#1A1622] py-2.5 text-xs font-black text-[#FFB85C] shadow active:scale-[0.98]"
                >
                  ⚡ 再嚟一局
                </button>
                <button
                  type="button"
                  data-testid="rush-close-btn"
                  onClick={() => {
                    setRushSummary(null);
                    if (screen === 'rush') setScreen('study');
                  }}
                  className="flex-1 rounded-xl border border-[#18161F]/20 bg-white/80 py-2.5 text-xs font-bold text-[#18161F] active:scale-[0.98]"
                >
                  {screen === 'rush' ? '返回溫習' : '確定'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 急救動畫 Bottom Sheet Modal（僅於溫習頁顯示） */}
      {screen === 'study' && modalOpen && (
        <RemedialModal
          title="急救：拆解呢條伏位"
          onDone={() => {
            setModalOpen(false);
            setSpamLock(false);
            setTierByQ(prev => ({ ...prev, [currentQ.id]: 1 }));
            setShowHint(true);
            qStartRef.current = performance.now();
          }}
        />
      )}

      {/* 解鎖大圖 reveal */}
      {reveal && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B0910]/90 p-6"
          onClick={() => setReveal(null)}
        >
          <p className="mb-3 text-sm font-bold text-[#FFB85C]">🎉 解鎖新生活照！</p>
          <img src={galleryPath(reveal.image)} alt={reveal.title} className="max-h-[55%] w-auto rounded-xl border-4 border-[#FAF4E8] shadow-2xl" />
          <h3 className="mt-4 text-base font-bold text-[#FAF4E8]">{reveal.title}</h3>
          <p className="mt-2 max-w-xs text-center text-sm leading-relaxed text-[#F8F4EC]/85">📖 {reveal.diary}</p>
          <button
            type="button"
            className="mt-5 rounded-full border border-[#FFB85C]/40 bg-[#1A1622] px-6 py-2 text-sm text-[#FAF4E8] active:scale-[0.98]"
            onClick={() => setReveal(null)}
          >
            收埋
          </button>
        </div>
      )}

      {/* 📸 開局見相：全新玩家首次答啱全屏儀式感 toast */}
      {firstPhotoToast && (
        <FirstPhotoToast data={firstPhotoToast} onClose={dismissFirstPhotoToast} />
      )}

      {/* 非溫習頁購買小賣部貨品時，同樣於畫面中央彈出 emoji 大圖 */}
      {screen !== 'study' && canteenReaction?.showEmoji && (
        <CanteenEmojiPop
          emoji={canteenReaction.emoji}
          itemName={canteenReaction.itemName}
          popKey={canteenReaction.seq}
        />
      )}

      {/* 🏪 學姐小賣部 Bottom Sheet（純搞笑，零數值影響） */}
      <SenpaiCanteenSheet
        open={canteenOpen}
        senpai={senpai}
        isUnrevealedMystery={isUnrevealedMystery}
        tickets={profile.raffleTickets}
        spent={profile.canteenSpent}
        onBuy={onBuyCanteenItem}
        onOpenLetter={() => {
          setCanteenOpen(false);
          setExamEveLetterOpen(true);
        }}
        onClose={() => setCanteenOpen(false)}
      />

      {/* 💌 累積消費 45 張解鎖：「考前一夜」全屏溫馨打氣信 */}
      <ExamEveLetterModal
        open={examEveLetterOpen}
        onClose={() => setExamEveLetterOpen(false)}
      />

      {/* 燈箱：全屏預覽＋左右滑動／chevron 切換＋Esc 關閉 */}
      {lightboxIndex >= 0 && (
        <GalleryLightbox
          items={unlockedGalleryItems}
          index={lightboxIndex}
          onIndexChange={nextIdx => {
            const next = unlockedGalleryItems[nextIdx];
            if (next) setLightboxId(next.id);
          }}
          onClose={() => setLightboxId(null)}
        />
      )}
    </div>
  );
}

/** 取得對應學姐嘅情緒／動作台詞（active 沿用正式版 dialogue 字典；coming_soon 用神秘學姐台詞池） */
function dialogueFor(
  senpaiId: string,
  mood: SenpaiMood,
  nextAction: EngineResult['nextAction'] = 'NEXT_QUESTION',
  turnQuestionCount = 0,
  isMysteryLastWrong = false
): string {
  const mystery = MYSTERY_DIALOGUES[senpaiId];
  if (mystery) {
    const isCorrectMood =
      mood === 'HAPPY_SMILE' || mood === 'AMAZED_COMBO' || mood === 'RELIEVED_SMILE';
    if (isCorrectMood) {
      if (mood === 'AMAZED_COMBO' || turnQuestionCount >= QUESTIONS_PER_TURN - 1) {
        return mystery.bonus;
      }
      return mystery.correct;
    }
    return isMysteryLastWrong ? mystery.wrongLeave : mystery.wrong;
  }
  const fake = {
    senpaiMood: mood,
    triggeredTrapTag: undefined,
    isCorrect: mood === 'HAPPY_SMILE' || mood === 'AMAZED_COMBO' || mood === 'RELIEVED_SMILE',
    nextAction,
  } as unknown as EngineResult;
  return getDialogue(senpaiId, fake);
}

function defaultLine(senpaiId: string, isRevealed = false): string {
  const persona = MYSTERY_PERSONAS[senpaiId];
  if (persona && isRevealed) return persona.revealedIntro;
  const mystery = MYSTERY_DIALOGUES[senpaiId];
  if (mystery) return mystery.intro;
  const fake = {
    senpaiMood: 'DEFAULT',
    triggeredTrapTag: undefined,
    isCorrect: true,
    nextAction: 'NEXT_QUESTION',
  } as unknown as EngineResult;
  return getDialogue(senpaiId, fake);
}

/** 取得亂入學姐嘅現有 dialogues 挑機台詞（TEASING_TRAP mood） */
function teasingLineFor(senpaiId: string, index: number): string {
  const trapKeys = Object.keys(dialogues[senpaiId]?.traps ?? {});
  const trapTag = trapKeys.length > 0 ? trapKeys[index % trapKeys.length] : undefined;
  const fake = {
    senpaiMood: 'TEASING_TRAP' as SenpaiMood,
    triggeredTrapTag: trapTag,
    isCorrect: false,
    nextAction: 'NEXT_QUESTION' as const,
  } as unknown as EngineResult;
  return getDialogue(senpaiId, fake);
}
