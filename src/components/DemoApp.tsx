import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import MathText from './MathText';
import RemedialModal from './RemedialModal';
import IntruderOverlay from './IntruderOverlay';
import RushMode, { RUSH_AFFECTION_PER_HIT } from './RushMode';
import {
  roster,
  activeSenpais,
  dialogues,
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
import type { SenpaiMood, EngineResult, Tier } from '../lib/engine';
import demoJson from '../../data/demo_questions.json';

interface DemoQ {
  id: string;
  stem: string;
  hint: string;
  options: { id: string; text: string; isCorrect: boolean }[];
}
const QUESTIONS = (demoJson as { questions: DemoQ[] }).questions;

const STORE_KEY = 'dse_senpai_demo_v1';
const BET_STATS_KEY = 'dse_senpai_demo_bet_stats_v1';
const RUSH_PB_KEY = 'dse_senpai_demo_rush_pb_v1';
const ANSWER_AFFECTION = 20;
const DOUBLE_BET_WRONG_PENALTY = 4;
const SPAM_PENALTY = 2;
const SPAM_THRESHOLD_SEC = 2.5;
const UNLOCK_AT = [25, 150]; // 單角色生活照解鎖門檻：Lv2 = 25 ♥ / Lv4 = 150 ♥
const MYSTERY_TOAST_AT = 50; // 剪影學姐好感度達 50 觸發預告 toast
const QUESTIONS_PER_TURN = 2; // 每 2 題輪換下一位學姐
const INTRUDER_CHANCE = 0.35;
const INTRUDER_DURATION_MS = 2000;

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

// 5 位剪影學姐借用 active 立繪作黑影底圖（確保預載 0 延遲、輪廓各有分別）
const SILHOUETTE_SOURCE_ID: Record<string, string> = {
  senpai_night_mina: 'senpai_gentle_yumi',
  senpai_visual_sora: 'senpai_strict_chloe',
  senpai_system_rachel: 'senpai_speed_kiki',
  senpai_hype_tasha: 'senpai_gentle_yumi',
  senpai_mind_vivi: 'senpai_strict_chloe',
};

interface MysteryDialogueSet {
  intro: string;
  correct: string;
  wrong: string;
  bonus: string;
}

// 5 位神秘突襲官專屬 4 句台詞（寫死於 DemoApp，不改 data/*.json）
const MYSTERY_DIALOGUES: Record<string, MysteryDialogueSet> = {
  senpai_night_mina: {
    intro: '噓…深夜突襲考驗開始。開盞枱燈較好番茄鐘，陪我靜靜做完呢 2 題，答完送你 🎁 獎券～',
    correct: '做得好穩呀，夜深人靜頭腦反而最清醒！保持住呢份平靜節奏繼續落去～',
    wrong: '唔緊要，深夜溫書最緊要唔好急躁。飲啖暖水再睇真啲正負號，你可以㗎。',
    bonus: '呢份專注力好治癒！過埋我呢輪 2 題突襲，張 🎁 獎券即刻歸你啦～',
  },
  senpai_visual_sora: {
    intro: '神秘突襲官報到！試下喺個腦入面畫幅拋物線草圖，睇穿呢 2 題就拎走 🎁 獎券！',
    correct: '畫面感滿分！一畫到個圖像結構，條數即刻由複雜變簡單啦～',
    wrong: '哎呀爭少少！用螢光筆標低關鍵字眼同圖像位置，下次一眼就睇穿伏位！',
    bonus: '好靚嘅解題視野！已經幫你記低喺視覺筆記度，完成突襲即拎 🎁 獎券！',
  },
  senpai_system_rachel: {
    intro: '系統突襲檢測啟動。拆清步驟、對齊條件，穩陣完成呢 2 題我就派發 🎁 獎券。',
    correct: '邏輯零漏洞，步驟清晰到位。呢個知識點已經成功寫入你嘅長期記憶庫。',
    wrong: '偵測到微小誤差，先停一拍核對公式同邊界條件，修正系統就唔會再中伏。',
    bonus: '效率同準確率同步達標！整理完呢輪 2 題數據，🎁 獎券馬上入帳。',
  },
  senpai_hype_tasha: {
    intro: 'Yo！熱血突襲官殺到！唔好俾倦意打敗，衝埋呢 2 題即拎 🎁 獎券，Let’s go！',
    correct: 'BOOM！就係呢股氣勢！你嘅手感已經燒起咗，完全停唔到落嚟呀！',
    wrong: '冇有怕！跌低即刻彈返起身先係真戰士，下題幫你攞返雙倍威風！',
    bonus: '太燃啦！！全速衝刺過晒突襲關卡，呢張 🎁 獎券你值得擁有！',
  },
  senpai_mind_vivi: {
    intro: '深呼吸三秒，放空雜念…神秘突襲開始。靜心感受題目背後嘅考點，完成 2 題拎 🎁 獎券。',
    correct: '心靜如水，一眼洞悉題意。當你完全專注嘅時候，考評局都呃唔到你。',
    wrong: '個心有少少浮躁咗喎…先吸一口氣，將注意力拉返去題目字眼，再試一次。',
    bonus: '純粹嘅專注狀態已經覺醒…完成呢 2 題冥想突襲，收好你嘅 🎁 獎券啦。',
  },
};

function silhouetteSpriteFor(senpaiId: string): { src: string; pos: string } {
  const sourceId = SILHOUETTE_SOURCE_ID[senpaiId] ?? activeSenpais[0].id;
  const sourceSenpai = activeSenpais.find(s => s.id === sourceId) ?? activeSenpais[0];
  return {
    src: spritePath(sourceSenpai, 'DEFAULT'),
    pos: spriteObjectPosition(sourceSenpai.id, 'DEFAULT'),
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
  raffleTickets: number; // 🎁 獎券累計（完成神秘突襲官 2 題獲得）
  mysteryMilestoneToasted: string[]; // 已觸發過「50♥ 即將正式登場」toast 嘅剪影學姐
  affection: Record<string, number>;
  unlocked: Record<string, string[]>;
  starredCheatSheets: string[];
  answered: string[];
  qIdx: number;
  combo: number;
}

function defaultProfile(): DemoProfile {
  return {
    selectedSenpaiId: 'senpai_gentle_yumi',
    rotationIndex: 0,
    turnQuestionCount: 0,
    raffleTickets: 0,
    mysteryMilestoneToasted: [],
    affection: {},
    unlocked: {},
    starredCheatSheets: [],
    answered: [],
    qIdx: 0,
    combo: 0,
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
      return {
        ...defaultProfile(),
        ...parsed,
        rotationIndex: rotRaw,
        turnQuestionCount: turnRaw,
        raffleTickets: ticketsRaw,
        mysteryMilestoneToasted: Array.isArray(parsed.mysteryMilestoneToasted) ? parsed.mysteryMilestoneToasted : [],
        starredCheatSheets: Array.isArray(parsed.starredCheatSheets) ? parsed.starredCheatSheets : [],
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
  const [screen, setScreen] = useState<'study' | 'gallery' | 'rush'>('study');
  const [galleryTab, setGalleryTab] = useState<'photos' | 'notes'>('photos');
  const [starOnly, setStarOnly] = useState(false);
  const [tierByQ, setTierByQ] = useState<Record<string, Tier>>({});
  const [t3WrongStreak, setT3WrongStreak] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<DemoFeedback | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [spamLock, setSpamLock] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [floatText, setFloatText] = useState<{ id: number; delta: number } | null>(null);
  const [reveal, setReveal] = useState<GalleryUnlock | null>(null);
  const [lightbox, setLightbox] = useState<GalleryUnlock | null>(null);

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
  const isMysterySenpai = senpai.status === 'coming_soon';
  const silhouette = useMemo(() => silhouetteSpriteFor(senpai.id), [senpai.id]);
  const qIdx = profile.qIdx % QUESTIONS.length;
  const currentQ = QUESTIONS[questionOrder[qIdx]];
  const currentTier: Tier = tierByQ[currentQ.id] ?? 3;
  const affection = profile.affection[senpai.id] ?? 0;
  const totalAffection = useMemo(
    () => roster.reduce((sum, s) => sum + (profile.affection[s.id] ?? 0), 0),
    [profile.affection]
  );
  const totalUnlockedPhotos = useMemo(
    () => activeSenpais.reduce((sum, s) => sum + (profile.unlocked[s.id]?.length ?? 0), 0),
    [profile.unlocked]
  );
  const totalActivePhotos = useMemo(
    () => activeSenpais.reduce((sum, s) => sum + (s.unlockables?.length ?? 0), 0),
    []
  );
  const currentMood: SenpaiMood | 'DEFAULT' = feedback?.mood ?? 'DEFAULT';

  // 持久化進度與考前必睇收藏至 localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(profile));
    } catch { /* ignore */ }
  }, [profile]);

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

  const checkUnlock = useCallback((senpaiId: string, aff: number, already: string[]): GalleryUnlock | null => {
    const s = activeSenpais.find(x => x.id === senpaiId);
    if (!s?.unlockables) return null;
    for (let i = 0; i < UNLOCK_AT.length; i++) {
      const u = s.unlockables[i];
      if (aff >= UNLOCK_AT[i] && u && !already.includes(u.gallery.id)) {
        return u.gallery;
      }
    }
    return null;
  }, []);

  const applyPendingAction = useCallback((pending: PendingAction) => {
    if (feedbackTimer.current) {
      window.clearTimeout(feedbackTimer.current);
      feedbackTimer.current = null;
    }
    setFeedback(null);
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
      const nextProfile: DemoProfile = {
        ...cur,
        qIdx: (cur.qIdx + 1) % QUESTIONS.length,
        rotationIndex: nextRotIdx,
        turnQuestionCount: shouldRotate ? 0 : nextTurnCount,
        raffleTickets: nextTickets,
      };
      profileRef.current = nextProfile;
      setProfile(nextProfile);
      if (earnedTicket > 0) {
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
    if (feedback || spamLock || modalOpen) return;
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
    let pending: PendingAction;

    if (opt.isCorrect) {
      setT3WrongStreak(0);
      intruderWrongStreakRef.current = 0;
      if (currentTier === 1) {
        mood = 'RELIEVED_SMILE';
        delta = 5;
        line = dialogueFor(senpai.id, mood, 'NEXT_QUESTION', profile.turnQuestionCount);
        pending = { type: 'SET_TIER', qId: currentQ.id, tier: 2 };
      } else if (currentTier === 2) {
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

      const aff = Math.max(0, (profile.affection[senpai.id] ?? 0) + delta);
      const already = profile.unlocked[senpai.id] ?? [];
      const newly = senpai.status === 'active' ? checkUnlock(senpai.id, aff, already) : null;
      const nextUnlocked = newly ? [...already, newly.id] : already;

      let nextMysteryToasted = profile.mysteryMilestoneToasted;
      if (
        senpai.status === 'coming_soon' &&
        aff >= MYSTERY_TOAST_AT &&
        !nextMysteryToasted.includes(senpai.id)
      ) {
        nextMysteryToasted = [...nextMysteryToasted, senpai.id];
        pushToast(`${senpai.name} 即將正式登場！敬請期待`);
      }

      const newProfile: DemoProfile = {
        ...profile,
        affection: { ...profile.affection, [senpai.id]: aff },
        unlocked: { ...profile.unlocked, [senpai.id]: nextUnlocked },
        mysteryMilestoneToasted: nextMysteryToasted,
        combo: profile.combo + 1,
      };
      if (newly) {
        pushToast(`📸 解鎖「${newly.title}」！`);
        window.setTimeout(() => setReveal(newly), 1200);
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

      if (currentTier === 3) {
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
      setFloatText({ id, delta });
      window.setTimeout(() => setFloatText(f => (f?.id === id ? null : f)), 1500);
    }

    setFeedback({ mood, line, isCorrect: opt.isCorrect, selectedId: optionId, isSpam: spam, pending });
    const delay = spam ? 1800 : 1400;
    feedbackTimer.current = window.setTimeout(() => applyPendingAction(pending), delay);
  }, [feedback, spamLock, modalOpen, currentQ, currentTier, t3WrongStreak, profile, senpai, betMode, applyPendingAction, pushToast, checkUnlock, triggerIntruder]);

  // ★3 狂熱快閃：答對即時 +2 好感，且照用每 2 題輪換次序
  const onRushAnswer = useCallback((isCorrect: boolean) => {
    const cur = profileRef.current;
    const curRotIdx = cur.rotationIndex % ROTATION_SENPAIS.length;
    const curSenpai = ROTATION_SENPAIS[curRotIdx] ?? activeSenpais[0];
    const sid = curSenpai.id;

    let nextAff = cur.affection[sid] ?? 0;
    let nextUnlocked = cur.unlocked[sid] ?? [];
    let nextMysteryToasted = cur.mysteryMilestoneToasted;

    if (isCorrect) {
      rushScoreRef.current += 1;
      nextAff = Math.max(0, nextAff + RUSH_AFFECTION_PER_HIT);
      if (curSenpai.status === 'active') {
        const newly = checkUnlock(sid, nextAff, nextUnlocked);
        if (newly) {
          nextUnlocked = [...nextUnlocked, newly.id];
          pushToast(`📸 解鎖「${newly.title}」！`);
        }
      } else if (nextAff >= MYSTERY_TOAST_AT && !nextMysteryToasted.includes(sid)) {
        nextMysteryToasted = [...nextMysteryToasted, sid];
        pushToast(`${curSenpai.name} 即將正式登場！敬請期待`);
      }
    }

    const nextTurnCount = cur.turnQuestionCount + 1;
    const shouldRotate = nextTurnCount >= QUESTIONS_PER_TURN;
    const nextRotIdx = shouldRotate ? (curRotIdx + 1) % ROTATION_SENPAIS.length : curRotIdx;
    const earnedTicket = shouldRotate && curSenpai.status === 'coming_soon' ? 1 : 0;
    const nextTickets = cur.raffleTickets + earnedTicket;

    const nextProfile: DemoProfile = {
      ...cur,
      affection: { ...cur.affection, [sid]: nextAff },
      unlocked: { ...cur.unlocked, [sid]: nextUnlocked },
      mysteryMilestoneToasted: nextMysteryToasted,
      rotationIndex: nextRotIdx,
      turnQuestionCount: shouldRotate ? 0 : nextTurnCount,
      raffleTickets: nextTickets,
    };
    profileRef.current = nextProfile;
    setProfile(nextProfile);

    if (earnedTicket > 0) {
      pushToast(`🎁 完成 ${curSenpai.name} 突襲考驗！獲得 1 張獎券（共 ${nextTickets} 張）`);
    }
  }, [checkUnlock, pushToast]);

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
      affectionEarned: correctCount * RUSH_AFFECTION_PER_HIT,
      bestPb,
      isNewRecord,
      exitedEarly,
    });
  }, []);

  const startRushRound = useCallback(() => {
    setRushSummary(null);
    rushScoreRef.current = 0;
    rushActiveRef.current = true;
    setRushActive(true);
    setRushRunId(r => r + 1);
    setScreen('rush');
  }, []);

  const onSwitchScreen = useCallback((next: 'study' | 'gallery' | 'rush') => {
    if (next === screen) return;
    if (feedbackTimer.current) {
      window.clearTimeout(feedbackTimer.current);
      feedbackTimer.current = null;
      setFeedback(null);
    }
    if (screen === 'rush' && rushActiveRef.current) {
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

  useEffect(() => () => {
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    if (intruderTimerRef.current) window.clearTimeout(intruderTimerRef.current);
  }, []);

  const onReset = () => {
    if (window.confirm('重設 demo 進度？')) {
      localStorage.removeItem(STORE_KEY);
      window.location.reload();
    }
  };

  const affPct = isMysterySenpai
    ? Math.min(100, (affection / MYSTERY_TOAST_AT) * 100)
    : Math.min(100, (affection / UNLOCK_AT[1]) * 100);
  const visibleOptions = useMemo(
    () => (eliminatedIds.length > 0 ? options.filter(o => !eliminatedIds.includes(o.id)) : options),
    [options, eliminatedIds]
  );
  const longOptions = visibleOptions.some(o => o.text.replace(/\$/g, '').length > 10);
  const nextUnlock = isMysterySenpai ? undefined : UNLOCK_AT.find(th => affection < th);
  const stageBg = isMysterySenpai
    ? 'linear-gradient(180deg, #E0E7FF 0%, #EDE9FE 52%, #fdf8f3 100%)'
    : `linear-gradient(180deg, ${senpai.badgeBg ?? '#FEF3C7'} 0%, #fdf8f3 100%)`;

  const cardBorderCls =
    betMode === 'double'
      ? 'border-2 border-rose-500 ring-2 ring-rose-200'
      : currentTier === 2
        ? 'border-2 border-dashed border-emerald-400'
        : currentTier === 1
          ? 'border-2 border-sky-300'
          : 'border border-gray-200';

  const filteredNotes = pack.cheatSheets.filter(n =>
    starOnly ? profile.starredCheatSheets.includes(n.id) : true
  );

  return (
    <div
      className={`relative mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-[#fdf8f3] ${feedback && !modalOpen ? 'cursor-pointer' : ''}`}
      onClick={feedback && !modalOpen ? skipFeedback : undefined}
    >
      {/* Toasts */}
      <div className="pointer-events-none absolute inset-x-0 top-16 z-40 flex flex-col items-center gap-1.5 px-4">
        {toasts.map(t => (
          <div key={t.id} className="toast-enter rounded-full bg-gray-900/85 px-4 py-2 text-center text-xs font-bold text-white shadow-lg">
            {t.text}
          </div>
        ))}
      </div>

      {screen === 'study' ? (
        <>
          {/* 頂部狀態列：全員輪流考主考官 + 全體總好感共池 + 獎券 + 單角好感度 */}
          <header className="flex shrink-0 flex-col justify-center gap-1 px-2.5 py-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  data-testid="current-senpai-banner"
                  data-senpai-id={senpai.id}
                  data-senpai-status={senpai.status}
                  style={
                    isMysterySenpai
                      ? undefined
                      : { backgroundColor: senpai.themeColor ?? '#F59E0B', color: '#ffffff' }
                  }
                  className={`truncate rounded-full px-2.5 py-0.5 text-xs font-black shadow-xs ${
                    isMysterySenpai ? 'bg-gray-900 text-amber-300' : ''
                  }`}
                >
                  👤 依家考你：{senpai.name} 學姐
                </span>
                <span
                  data-testid="turn-progress"
                  className="shrink-0 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-gray-600 shadow-xs"
                >
                  {profile.turnQuestionCount + 1}/{QUESTIONS_PER_TURN}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <span className="text-[11px] font-bold text-gray-700">
                  {qIdx + 1}/{QUESTIONS.length}
                </span>
                {profile.combo >= 2 && (
                  <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-600">
                    🔥{profile.combo}
                  </span>
                )}
                <button
                  type="button"
                  onClick={e => { e.stopPropagation(); onReset(); }}
                  title="重設進度"
                  className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-gray-500 shadow-xs"
                >
                  ↺
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] leading-tight">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  data-testid="total-affection"
                  className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 font-bold text-rose-600"
                >
                  💞 全體總好感 {totalAffection} ♥
                </span>
                <span
                  data-testid="raffle-tickets"
                  className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800"
                >
                  🎁 ×{profile.raffleTickets}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {nextUnlock !== undefined ? (
                  <span className="hidden text-[10px] font-bold text-amber-600 min-[380px]:inline">
                    再 {nextUnlock - affection}♥ 解鎖
                  </span>
                ) : isMysterySenpai ? (
                  <span className="text-[10px] font-bold text-indigo-600">
                    神秘突襲
                  </span>
                ) : null}
                <div className="flex w-16 flex-col items-end">
                  <span data-testid="affection-value" className="font-bold text-rose-500">
                    {affection} ♥
                  </span>
                  <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-rose-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isMysterySenpai ? 'bg-indigo-500' : 'bg-rose-400'
                      }`}
                      style={{ width: `${affPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </header>

          {/* 主答題區（剩餘 100dvh 空間，絕不超出視口） */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* 學姐舞台（視口主角，預留空間給題目卡＋押注掣＋選項，確保 375×812 / 390×844 零捲動） */}
            <section
              data-testid="stage-section"
              data-senpai-id={senpai.id}
              data-senpai-status={senpai.status}
              className="relative min-h-[150px] flex-[2_1_38dvh] max-h-[41dvh] overflow-hidden rounded-t-3xl"
              style={{ background: stageBg }}
            >
              <div key={`${senpai.id}-${rotationIdx}`} className="stage-fade absolute inset-0">
                {isMysterySenpai ? (
                  <div className="mystery-silhouette-wrap absolute inset-0">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-300/40 blur-2xl"
                    />
                    <img
                      data-testid="silhouette-img"
                      src={silhouette.src}
                      alt={`${senpai.name}（神秘突襲官）`}
                      className="sprite-img mystery-silhouette absolute inset-0 h-full w-full"
                      style={{ objectPosition: silhouette.pos, filter: 'brightness(0) contrast(1.2)' }}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 select-none text-5xl font-black text-amber-300/85 drop-shadow"
                    >
                      ?
                    </span>
                  </div>
                ) : (() => {
                  const src = spritePath(senpai, currentMood);
                  const pos = spriteObjectPosition(senpai.id, currentMood);
                  const closeup = isCloseupSprite(senpai.id, currentMood);
                  return closeup ? (
                    <>
                      <img
                        key={`${senpai.id}-${currentMood}-bg`}
                        src={src}
                        alt=""
                        aria-hidden="true"
                        className="sprite-closeup-bg"
                        style={{ objectPosition: pos }}
                      />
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
              {isMysterySenpai && (
                <div className="pointer-events-none absolute left-3 top-2.5 z-10 flex flex-col items-start gap-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      data-testid="silhouette-question-mark"
                      className="flex h-6 w-6 items-center justify-center rounded-full border border-amber-300/70 bg-gray-900/90 text-xs font-black text-amber-300 shadow"
                    >
                      ?
                    </span>
                    <span
                      data-testid="coming-soon-badge"
                      className="rounded-full border border-indigo-300/60 bg-gray-900/85 px-2.5 py-0.5 text-[10px] font-black tracking-wide text-white shadow"
                    >
                      🕶️ 神秘突襲官 · Coming Soon
                    </span>
                  </div>
                  <span className="rounded-full bg-amber-100/95 px-2 py-0.5 text-[10px] font-bold text-amber-900 shadow-xs">
                    🎁 答完 2 題送 1 張獎券（{profile.turnQuestionCount}/{QUESTIONS_PER_TURN}）
                  </span>
                </div>
              )}
              {/* 底部容器：★7 雙姐亂入 overlay 永遠喺主氣泡正上方右對齊，絕不遮擋主氣泡字或主學姐面 */}
              <div className="pointer-events-none absolute inset-x-3 bottom-1.5 z-10 flex flex-col items-end gap-1.5">
                {intruder && <IntruderOverlay key={intruder.id} senpai={intruder.senpai} line={intruder.line} />}
                <div
                  data-testid="main-dialogue-bubble"
                  className={`pointer-events-auto w-full rounded-2xl bg-white/92 px-3 py-1.5 shadow backdrop-blur-xs ${feedback?.isSpam ? 'shake' : ''}`}
                >
                  <p className="text-xs leading-snug text-gray-800">
                    <MathText text={feedback?.line ?? defaultLine(senpai.id)} />
                  </p>
                </div>
              </div>
              {floatText && (
                <span
                  key={floatText.id}
                  data-testid="affection-float"
                  className={`affection-float absolute right-5 top-4 text-lg font-black ${floatText.delta > 0 ? 'text-rose-500' : 'text-gray-500'}`}
                >
                  {floatText.delta > 0 ? `+${floatText.delta} ♥` : `${floatText.delta} ♥`}
                </span>
              )}
            </section>

            {/* 題目卡（內容自適應高度：min-h-[82px]、最多 34% 高、內部可滾動） */}
            <section className="flex max-h-[34%] min-h-0 shrink-0 flex-col px-3 pb-1 pt-1.5">
              <div
                data-testid="question-card"
                className={`flex min-h-[82px] max-h-full flex-col overflow-hidden rounded-2xl bg-white p-2.5 shadow transition-colors ${cardBorderCls}`}
              >
                <div className="mb-1 flex shrink-0 items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {currentTier === 2 ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-600">
                        【起手式拆解】
                      </span>
                    ) : currentTier === 1 ? (
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-600">
                        【概念確認】
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-gray-500">Tier 3 · 標準題</span>
                    )}
                    {betMode === 'double' && (
                      <span
                        data-testid="bet-active-badge"
                        className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-black text-white shadow-xs"
                      >
                        已押注 ×2
                      </span>
                    )}
                    {currentTier === 3 && t3WrongStreak === 1 && (
                      <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                        再錯 1 次啟動拆解
                      </span>
                    )}
                  </div>
                  {currentTier !== 2 && (
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); setShowHint(v => !v); }}
                      className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-700"
                    >
                      💡 提示
                    </button>
                  )}
                </div>

                <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto text-[15px] leading-relaxed text-gray-900">
                  <MathText text={currentQ.stem} />
                </div>

                {currentTier === 2 && (
                  <div className="mt-1 max-h-14 shrink-0 overflow-y-auto rounded-xl border border-dashed border-emerald-300 bg-emerald-50/80 px-2.5 py-1 text-xs leading-snug text-emerald-800">
                    🪜 <span className="font-bold">起手提示：</span>
                    <MathText text={currentQ.hint} />
                  </div>
                )}

                {currentTier !== 2 && showHint && (
                  <div className="mt-1 max-h-14 shrink-0 overflow-y-auto rounded-xl bg-amber-50 px-2.5 py-1 text-xs leading-snug text-amber-800">
                    💡 <MathText text={currentQ.hint} />
                  </div>
                )}
              </div>
            </section>

            {/* ★1 押注刪錯（每題限一次，答題前先揀；撳咗答完就消失，下一題重設） */}
            {!(betMode !== null && feedback) && (
              <section
                data-testid="bet-row"
                className="flex shrink-0 items-center gap-2 px-3 py-1"
                onClick={e => e.stopPropagation()}
              >
                <button
                  type="button"
                  data-testid="bet-double-btn"
                  disabled={betMode !== null || !!feedback || spamLock || modalOpen}
                  onClick={onSelectDoubleBet}
                  className={`flex-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                    betMode === 'double'
                      ? 'border-rose-500 bg-rose-500 text-white shadow-xs'
                      : betMode === 'eliminate' || !!feedback || spamLock || modalOpen
                        ? 'border-gray-200 bg-gray-100 text-gray-400 opacity-60'
                        : 'border-rose-300 bg-rose-50 text-rose-600 hover:bg-rose-100 active:scale-98'
                  }`}
                >
                  {betMode === 'double' ? '❤️ 已押雙倍 (+40/−4)' : '❤️ 押雙倍'}
                </button>
                <button
                  type="button"
                  data-testid="bet-eliminate-btn"
                  disabled={betMode !== null || !!feedback || spamLock || modalOpen}
                  onClick={onSelectEliminate}
                  className={`flex-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                    betMode === 'eliminate'
                      ? 'border-indigo-500 bg-indigo-500 text-white shadow-xs'
                      : betMode === 'double' || !!feedback || spamLock || modalOpen
                        ? 'border-gray-200 bg-gray-100 text-gray-400 opacity-60'
                        : 'border-indigo-300 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 active:scale-98'
                  }`}
                >
                  {betMode === 'eliminate' ? '✂️ 已刪走 2 個錯項' : '✂️ 刪走 2 個錯項'}
                </button>
              </section>
            )}

            {/* 選項區（固定舒適高度 48-64px，下方留白由 flex 吸收） */}
            <section className="flex min-h-0 flex-[1_0_auto] flex-col justify-center px-3 pb-2 pt-0.5">
              <div className={`grid ${longOptions ? 'grid-cols-1 gap-1.5' : 'grid-cols-1 gap-2'}`}>
                {visibleOptions.map(o => {
                  const isSel = feedback?.selectedId === o.id;
                  const revealCorrect = feedback && (o.isCorrect || isSel);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      data-testid="study-option"
                      data-correct={o.isCorrect ? 'true' : 'false'}
                      disabled={!!feedback || spamLock || modalOpen}
                      onClick={e => { e.stopPropagation(); onAnswer(o.id); }}
                      className={`flex min-h-[48px] max-h-[64px] items-center justify-center overflow-auto rounded-xl border-2 px-3 py-2.5 text-center text-base font-bold leading-tight transition active:scale-97 ${
                        revealCorrect
                          ? o.isCorrect
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                            : 'border-rose-400 bg-rose-50 text-rose-600'
                          : betMode === 'double'
                            ? 'border-rose-300 bg-white text-gray-800 shadow-xs'
                            : 'border-gray-200 bg-white text-gray-800 shadow-xs'
                      } ${spamLock ? 'opacity-50' : ''}`}
                    >
                      <MathText text={o.text} />
                    </button>
                  );
                })}
              </div>
              {spamLock && (
                <p className="mt-1 shrink-0 text-center text-[11px] font-bold text-rose-500">
                  ⏳ 亂撳鎖定 1.5 秒…學姐睇緊你
                </p>
              )}
            </section>
          </div>
        </>
      ) : screen === 'rush' ? (
        <RushMode
          runId={rushRunId}
          questions={QUESTIONS}
          senpai={senpai}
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
      ) : (
        /* 圖鑑頁：生活照 + 手寫秘笈 sub-tabs */
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 items-center gap-2 px-4 pb-2 pt-3">
            <button
              type="button"
              onClick={() => setGalleryTab('photos')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                galleryTab === 'photos' ? 'bg-amber-500 text-white shadow-sm' : 'border border-gray-200 bg-white text-gray-600'
              }`}
            >
              📸 生活照
            </button>
            <button
              type="button"
              onClick={() => setGalleryTab('notes')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                galleryTab === 'notes' ? 'bg-amber-500 text-white shadow-sm' : 'border border-gray-200 bg-white text-gray-600'
              }`}
            >
              📝 手寫秘笈
            </button>
            {galleryTab === 'notes' && (
              <button
                type="button"
                onClick={() => setStarOnly(v => !v)}
                className={`ml-auto rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  starOnly ? 'bg-rose-500 text-white shadow-sm' : 'border border-rose-300 bg-white text-rose-500'
                }`}
              >
                ⭐ 考前必睇 ({profile.starredCheatSheets.length})
              </button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-1">
            {galleryTab === 'photos' ? (
              <>
                {activeSenpais.map(s => {
                  const aff = profile.affection[s.id] ?? 0;
                  const unlocked = profile.unlocked[s.id] ?? [];
                  const items = (s.unlockables ?? []).map(u => u.gallery);
                  return (
                    <div key={s.id} className="mb-4">
                      <h3 className="mb-2 text-sm font-bold text-gray-700">
                        {s.name} <span className="text-xs font-normal text-gray-400">{aff} ♥</span>
                      </h3>
                      <div className="grid grid-cols-2 gap-3">
                        {items.map((g, i) => {
                          const isOpen = unlocked.includes(g.id);
                          return (
                            <button
                              key={g.id}
                              type="button"
                              disabled={!isOpen}
                              onClick={() => setLightbox(g)}
                              className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white"
                              style={{ aspectRatio: '3 / 4' }}
                            >
                              <img
                                src={galleryPath(g.image)}
                                alt={g.title}
                                className={`h-full w-full object-cover ${isOpen ? '' : 'blur-md brightness-50'}`}
                              />
                              <div className="absolute inset-x-0 bottom-0 bg-black/45 px-2 py-1.5 text-left">
                                <p className="truncate text-xs font-bold text-white">{g.title}</p>
                                {!isOpen && (
                                  <p className="text-[10px] text-amber-300">
                                    🔒 Lv{i === 0 ? 2 : 4} · {UNLOCK_AT[i]} ♥ 解鎖
                                  </p>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </>
            ) : (
              <div className="space-y-3">
                {filteredNotes.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-amber-300 bg-white/80 p-6 text-center text-xs text-gray-500">
                    仲未標記「⭐ 考前必睇」秘笈，取消篩選並撳卡片右上角收藏啦～
                  </div>
                ) : (
                  filteredNotes.map(sheet => {
                    const starred = profile.starredCheatSheets.includes(sheet.id);
                    return (
                      <article
                        key={sheet.id}
                        className="grid-paper relative rounded-xl border-2 border-amber-300 p-3 shadow"
                      >
                        <div className="mb-2 flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <h3 className="text-sm font-bold text-gray-800">
                              <MathText text={sheet.title} />
                            </h3>
                            <p className="text-[10px] text-gray-500">{sheet.subtitle}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleStar(sheet.id)}
                            aria-pressed={starred}
                            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                              starred
                                ? 'bg-amber-400 text-white shadow-xs'
                                : 'border border-amber-300 bg-white/90 text-amber-700'
                            }`}
                          >
                            {starred ? '⭐ 考前必睇' : '☆ 考前必睇'}
                          </button>
                        </div>

                        <ul className="space-y-1.5">
                          {sheet.formulas.map(f => (
                            <li
                              key={f.label}
                              className="flex items-baseline gap-2 rounded bg-white/70 px-2 py-1"
                            >
                              <span className="w-[46%] shrink-0 text-[11px] leading-tight text-gray-700">
                                <MathText text={f.label} />
                              </span>
                              <span className="overflow-x-auto text-sm">
                                <MathText text={`$${f.latex}$`} className="hl-marker" />
                              </span>
                            </li>
                          ))}
                        </ul>

                        <ul className="mt-2 space-y-1.5">
                          {sheet.trapNotes.map((t, i) => (
                            <li
                              key={i}
                              className="trap-sticky rounded-md px-2 py-1.5 text-[11px] leading-snug text-red-700"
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

      {/* 底部導覽（第三個 tab：⚡ 快閃） */}
      <nav className="flex h-14 shrink-0 items-stretch border-t border-gray-200 bg-white">
        {(
          [
            ['study', '📖 溫習'],
            ['gallery', `📸 圖鑑 (${totalUnlockedPhotos}/${totalActivePhotos})`],
            ['rush', '⚡ 快閃'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            data-testid={`nav-tab-${key}`}
            onClick={e => { e.stopPropagation(); onSwitchScreen(key); }}
            className={`flex flex-1 flex-col items-center justify-center text-xs font-bold ${
              screen === key
                ? key === 'rush'
                  ? 'text-rose-600'
                  : 'text-amber-600'
                : 'text-gray-400'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* ★3 狂熱快閃結算 Modal */}
      {rushSummary && (
        <div
          data-testid="rush-summary"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6"
          onClick={e => e.stopPropagation()}
        >
          <div
            className={`w-full max-w-xs rounded-3xl bg-white p-5 text-center shadow-2xl ${
              rushSummary.isNewRecord ? 'pb-shake border-2 border-amber-400' : ''
            }`}
          >
            {rushSummary.isNewRecord && (
              <div
                data-testid="rush-new-record"
                className="mb-2 inline-block rounded-full bg-gradient-to-r from-amber-400 to-rose-500 px-3.5 py-1 text-xs font-black text-white shadow"
              >
                🏆 新紀錄
              </div>
            )}
            <h3 className="text-lg font-black text-gray-900">
              {rushSummary.exitedEarly ? '⚡ 快閃提前結算' : '⚡ 30 秒快閃完結！'}
            </h3>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-emerald-50 p-3">
                <p className="text-[11px] font-bold text-emerald-600">本輪答對</p>
                <p data-testid="rush-summary-score" className="mt-0.5 text-2xl font-black text-emerald-700">
                  {rushSummary.correctCount}
                </p>
              </div>
              <div className="rounded-2xl bg-amber-50 p-3">
                <p className="text-[11px] font-bold text-amber-600">最佳紀錄 PB</p>
                <p data-testid="rush-summary-pb" className="mt-0.5 text-2xl font-black text-amber-700">
                  {rushSummary.bestPb}
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs font-bold text-rose-500">
              已即時入帳 +{rushSummary.affectionEarned} ♥ 好感度
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                data-testid="rush-retry-btn"
                onClick={startRushRound}
                className="flex-1 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 py-2.5 text-xs font-black text-white shadow"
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
                className="flex-1 rounded-xl border border-gray-200 bg-gray-50 py-2.5 text-xs font-bold text-gray-700"
              >
                {screen === 'rush' ? '返回溫習' : '確定'}
              </button>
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
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-6" onClick={() => setReveal(null)}>
          <p className="mb-3 text-sm font-bold text-amber-300">🎉 解鎖新生活照！</p>
          <img src={galleryPath(reveal.image)} alt={reveal.title} className="max-h-[55%] w-auto rounded-2xl shadow-2xl" />
          <h3 className="mt-4 text-base font-bold text-white">{reveal.title}</h3>
          <p className="mt-2 max-w-xs text-center text-sm leading-relaxed text-amber-100">📖 {reveal.diary}</p>
          <button type="button" className="mt-5 rounded-full bg-white/20 px-6 py-2 text-sm text-white" onClick={() => setReveal(null)}>收埋</button>
        </div>
      )}

      {/* 燈箱 */}
      {lightbox && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-6" onClick={() => setLightbox(null)}>
          <img src={galleryPath(lightbox.image)} alt={lightbox.title} className="max-h-[55%] w-auto rounded-2xl" />
          <h3 className="mt-4 text-base font-bold text-white">{lightbox.title}</h3>
          <p className="mt-2 max-w-xs text-center text-sm leading-relaxed text-amber-100">📖 {lightbox.diary}</p>
          <button type="button" className="mt-5 rounded-full bg-white/20 px-6 py-2 text-sm text-white" onClick={() => setLightbox(null)}>關閉</button>
        </div>
      )}
    </div>
  );
}

/** 取得對應學姐嘅情緒／動作台詞（active 沿用正式版 dialogue 字典；coming_soon 用 4 句神秘突襲官台詞池） */
function dialogueFor(
  senpaiId: string,
  mood: SenpaiMood,
  nextAction: EngineResult['nextAction'] = 'NEXT_QUESTION',
  turnQuestionCount = 0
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
    return mystery.wrong;
  }
  const fake = {
    senpaiMood: mood,
    triggeredTrapTag: undefined,
    isCorrect: mood === 'HAPPY_SMILE' || mood === 'AMAZED_COMBO' || mood === 'RELIEVED_SMILE',
    nextAction,
  } as unknown as EngineResult;
  return getDialogue(senpaiId, fake);
}

function defaultLine(senpaiId: string): string {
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
