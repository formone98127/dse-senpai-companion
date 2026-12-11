// ============================================================================
// 分層獎勵池 + Shuffle-Bag 抽圖引擎（L0–L4 全五級、8 位學姐輪替、~10% 稀有度）
// - 分層池：將 8 位學姐 300 張私藏寫真劃分為 L0(16) / L1(40) / L2(64) / L3(80) / L4(100)
// - Shuffle-bag：同輪零重複，派完才重洗；新輪首 3 張絕唔同上輪尾 3 張撞
// - 多角色輪替：交錯排列 8 位學姐，嚴格保證連續 4 次唔會全屬同一角色（優先相鄰異角）
// - 新圖優先：未收集寫真必優先派發；已抽圖短期冷卻（10 次內唔重複）
// - 稀有度：每池 ~10% 稀有圖（L0 2張 / L1 4張 / L2 6張 / L3 8張 / L4 10張），同樣入 bag
// ============================================================================

import { roster, type GalleryUnlock } from './gameData';
import type { Tier, UserProfile } from './engine';

export type RewardTier = Tier; // 0 | 1 | 2 | 3 | 4

export const REWARD_BAG_STORAGE_KEY = 'dse_senpai_chin2_reward_bag_v1';
export const REWARD_TIERS: readonly RewardTier[] = [0, 1, 2, 3, 4];
export const REWARD_COOLDOWN_DRAWS = 10;
export const REWARD_BOUNDARY_GUARD = 3;
export const MAX_SAME_CHAR_STREAK = 3; // 嚴格禁止連續 4 次同一角色

export const REWARD_TIER_LABELS: Record<RewardTier, { code: string; label: string }> = {
  0: { code: 'L0', label: 'L0 熱身池' },
  1: { code: 'L1', label: 'L1 基礎池' },
  2: { code: 'L2', label: 'L2 應用池' },
  3: { code: 'L3', label: 'L3 進階池' },
  4: { code: 'L4', label: 'L4 深入池' },
};

// 每位學姐 37–38 張寫真按索引切分至 L0–L4（覆蓋全部 300 張、無重疊無遺漏）
// L0: idx 0..1   (2/角 × 8 = 16 張，2 稀有 = 12.5%)
// L1: idx 2..6   (5/角 × 8 = 40 張，4 稀有 = 10.0%)
// L2: idx 7..14  (8/角 × 8 = 64 張，6 稀有 = 9.4%)
// L3: idx 15..24 (10/角 × 8 = 80 張，8 稀有 = 10.0%)
// L4: idx 25..end(12–13/角 = 100 張，10 稀有 = 10.0%)
function assignTierByUnlockIndex(idx: number): RewardTier {
  if (idx <= 1) return 0;
  if (idx <= 6) return 1;
  if (idx <= 14) return 2;
  if (idx <= 24) return 3;
  return 4;
}

// 每池指定 ~10% 稀有寫真（均入 bag、不可無限重複；L0 2 張 / L1 4 張 / L2 6 張 / L3 8 張 / L4 10 張）
const RARE_KEYS_BY_TIER: Record<RewardTier, ReadonlySet<string>> = {
  0: new Set(['yumi:1', 'sora:1']),
  1: new Set(['chloe:6', 'mina:6', 'rachel:6', 'vivi:6']),
  2: new Set(['kiki:14', 'tasha:14', 'yumi:14', 'sora:14', 'chloe:13', 'mina:13']),
  3: new Set([
    'yumi:24',
    'chloe:24',
    'kiki:24',
    'mina:24',
    'sora:24',
    'rachel:24',
    'tasha:24',
    'vivi:24',
  ]),
  4: new Set([
    'yumi:37',
    'chloe:37',
    'kiki:37',
    'mina:37',
    'sora:36',
    'rachel:36',
    'tasha:36',
    'vivi:36',
    'yumi:30',
    'chloe:30',
  ]),
};

export interface RewardPoolItem {
  id: string;
  senpaiId: string;
  senpaiName: string;
  characterKey: string;
  photoIndex: number; // 1-based（1..38）
  photoNumber: string; // '01'..'38'
  photoCode: string; // 例：'Yumi · 07'
  tier: RewardTier;
  isRare: boolean;
  gallery: GalleryUnlock;
  cheatSheetId?: string;
}

export interface TierRewardPool {
  tier: RewardTier;
  code: string;
  label: string;
  items: RewardPoolItem[];
  rareCount: number;
}

export interface TierBagState {
  /** 本輪尚餘未派發嘅圖片 ID（索引 0 為下一張） */
  bag: string[];
  /** 本池已洗牌輪數（0 表示未抽過，1 表示第一輪 bag） */
  round: number;
  /** 本池最近派發過嘅圖片 ID（由舊到新，最多保留 10 張用於防撞＋冷卻） */
  recentIds: string[];
  /** 本池最近派發過嘅角色 key（由舊到新，最多保留 3 個用於跨輪防同角連抽） */
  recentChars: string[];
}

export interface RewardBagState {
  pools: Record<RewardTier, TierBagState>;
  /** 跨層級最近派發角色（由舊到新，最多保留 3 個，保證切換關卡都唔會連抽同角） */
  globalRecentChars: string[];
  /** 全遊戲累計抽獎次數（供彈窗動畫 key 使用） */
  totalDraws: number;
}

export interface DrawRewardResult {
  item: RewardPoolItem;
  isNew: boolean;
  drawSeq: number;
  bagRound: number;
  bagRemaining: number;
  poolCollected: number;
  poolTotal: number;
  nextState: RewardBagState;
}

export interface PoolCollectionStats {
  tier: RewardTier;
  code: string;
  label: string;
  collected: number;
  total: number;
  rareCollected: number;
  rareTotal: number;
  remaining: number;
  pct: number;
}

/** 從圖片路徑抽出學姐角色 key（例如 '/assets/gallery2/yumi_sexy_16.webp' → 'yumi'） */
export function extractCharacterKeyFromImage(imagePath: string, fallbackName = 'yumi'): string {
  const filename = imagePath.split('/').pop() ?? '';
  const match = filename.match(/^([a-z]+)_/i);
  if (match && match[1]) {
    return match[1].toLowerCase();
  }
  return fallbackName.trim().toLowerCase() || 'yumi';
}

export function formatPhotoNumber(oneBasedIndex: number): string {
  return String(Math.max(1, Math.floor(oneBasedIndex))).padStart(2, '0');
}

function buildAllRewardPools(): {
  pools: Record<RewardTier, TierRewardPool>;
  allItems: RewardPoolItem[];
  byId: Record<string, RewardPoolItem>;
} {
  const buckets: Record<RewardTier, RewardPoolItem[]> = {
    0: [],
    1: [],
    2: [],
    3: [],
    4: [],
  };
  const allItems: RewardPoolItem[] = [];
  const byId: Record<string, RewardPoolItem> = {};

  for (const senpai of roster) {
    const unlockables = senpai.unlockables ?? [];
    unlockables.forEach((u, idx) => {
      const tier = assignTierByUnlockIndex(idx);
      const characterKey = extractCharacterKeyFromImage(u.gallery.image, senpai.name);
      const photoIndex = idx + 1;
      const photoNumber = formatPhotoNumber(photoIndex);
      const photoCode = `${senpai.name} · ${photoNumber}`;
      const isRare = RARE_KEYS_BY_TIER[tier].has(`${characterKey}:${idx}`);

      const item: RewardPoolItem = {
        id: u.gallery.id,
        senpaiId: senpai.id,
        senpaiName: senpai.name,
        characterKey,
        photoIndex,
        photoNumber,
        photoCode,
        tier,
        isRare,
        gallery: u.gallery,
        cheatSheetId: u.cheatSheetId,
      };
      buckets[tier].push(item);
      allItems.push(item);
      byId[item.id] = item;
    });
  }

  const pools = {} as Record<RewardTier, TierRewardPool>;
  for (const tier of REWARD_TIERS) {
    const items = buckets[tier];
    pools[tier] = {
      tier,
      code: REWARD_TIER_LABELS[tier].code,
      label: REWARD_TIER_LABELS[tier].label,
      items,
      rareCount: items.filter(i => i.isRare).length,
    };
  }

  return { pools, allItems, byId };
}

const BUILT = buildAllRewardPools();

export const REWARD_POOLS: Record<RewardTier, TierRewardPool> = BUILT.pools;
export const ALL_REWARD_ITEMS: readonly RewardPoolItem[] = BUILT.allItems;
export const REWARD_ITEM_BY_ID: Readonly<Record<string, RewardPoolItem>> = BUILT.byId;

export function getRewardPool(tier: RewardTier): TierRewardPool {
  return REWARD_POOLS[tier] ?? REWARD_POOLS[0];
}

export function getAllCollectedGalleryIds(profile: UserProfile): Set<string> {
  const set = new Set<string>();
  for (const prog of Object.values(profile.senpaiProgress)) {
    for (const id of prog.unlockedGalleryIds ?? []) {
      set.add(id);
    }
  }
  return set;
}

export function getTierPoolProgress(
  tier: RewardTier,
  collectedIds: ReadonlySet<string>
): PoolCollectionStats {
  const pool = getRewardPool(tier);
  let collected = 0;
  let rareCollected = 0;
  for (const item of pool.items) {
    if (collectedIds.has(item.id)) {
      collected += 1;
      if (item.isRare) rareCollected += 1;
    }
  }
  const total = pool.items.length;
  const remaining = Math.max(0, total - collected);
  const pct = total > 0 ? Math.round((collected / total) * 100) : 0;
  return {
    tier,
    code: pool.code,
    label: pool.label,
    collected,
    total,
    rareCollected,
    rareTotal: pool.rareCount,
    remaining,
    pct,
  };
}

// ============================================================================
// 存檔狀態讀寫（LocalStorage）
// ============================================================================

function createEmptyTierBag(): TierBagState {
  return {
    bag: [],
    round: 0,
    recentIds: [],
    recentChars: [],
  };
}

export function createDefaultRewardBagState(): RewardBagState {
  return {
    pools: {
      0: createEmptyTierBag(),
      1: createEmptyTierBag(),
      2: createEmptyTierBag(),
      3: createEmptyTierBag(),
      4: createEmptyTierBag(),
    },
    globalRecentChars: [],
    totalDraws: 0,
  };
}

export function loadRewardBagState(): RewardBagState {
  if (typeof window === 'undefined') return createDefaultRewardBagState();
  try {
    const raw = window.localStorage.getItem(REWARD_BAG_STORAGE_KEY);
    if (!raw) return createDefaultRewardBagState();
    const parsed = JSON.parse(raw) as Partial<RewardBagState>;
    const base = createDefaultRewardBagState();

    if (parsed.pools && typeof parsed.pools === 'object') {
      for (const tier of REWARD_TIERS) {
        const saved = (parsed.pools as Record<number, Partial<TierBagState>>)[tier];
        if (!saved || typeof saved !== 'object') continue;
        const validSet = new Set(REWARD_POOLS[tier].items.map(i => i.id));
        const seenInBag = new Set<string>();
        const cleanBag = Array.isArray(saved.bag)
          ? saved.bag.filter((id): id is string => {
              if (typeof id !== 'string' || !validSet.has(id) || seenInBag.has(id)) return false;
              seenInBag.add(id);
              return true;
            })
          : [];
        const cleanRecentIds = Array.isArray(saved.recentIds)
          ? saved.recentIds
              .filter((id): id is string => typeof id === 'string' && validSet.has(id))
              .slice(-REWARD_COOLDOWN_DRAWS)
          : [];
        const cleanRecentChars = Array.isArray(saved.recentChars)
          ? saved.recentChars
              .filter((c): c is string => typeof c === 'string' && c.length > 0)
              .slice(-MAX_SAME_CHAR_STREAK)
          : [];
        base.pools[tier] = {
          bag: cleanBag,
          round:
            typeof saved.round === 'number' && Number.isFinite(saved.round)
              ? Math.max(0, Math.floor(saved.round))
              : 0,
          recentIds: cleanRecentIds,
          recentChars: cleanRecentChars,
        };
      }
    }

    base.globalRecentChars = Array.isArray(parsed.globalRecentChars)
      ? parsed.globalRecentChars
          .filter((c): c is string => typeof c === 'string' && c.length > 0)
          .slice(-MAX_SAME_CHAR_STREAK)
      : [];
    base.totalDraws =
      typeof parsed.totalDraws === 'number' && Number.isFinite(parsed.totalDraws)
        ? Math.max(0, Math.floor(parsed.totalDraws))
        : 0;

    return base;
  } catch {
    return createDefaultRewardBagState();
  }
}

export function saveRewardBagState(state: RewardBagState): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(REWARD_BAG_STORAGE_KEY, JSON.stringify(state));
}

// ============================================================================
// Shuffle-Bag 核心洗牌演算法
// 保證：
// 1. 每輪 bag 為池內全量排列（同輪 0 重複，派完才重洗）
// 2. 新輪首 3 張絕唔同上輪尾 3 張撞，且短期冷卻內（10 次）唔重複
// 3. 多角色交錯輪替：嚴格禁止連續 4 次同一角色（優先相鄰異角）
// 4. 新圖優先：尚未獲得嘅圖片優先派發，直到本池全部抽過一次
// 5. 稀有分層佈局：每輪 bag 將 ~10% 稀有圖均勻分散於各段，唔連出亦唔無限重複
// ============================================================================

function fisherYates<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pickStratifiedRareSlots(total: number, rareCount: number, rng: () => number): Set<number> {
  const slots = new Set<number>();
  if (rareCount <= 0 || total < rareCount * 2) return slots;

  let prevSlot = -10;
  for (let s = 0; s < rareCount; s++) {
    const segStartRaw = Math.floor((s * total) / rareCount);
    const segEnd = Math.max(segStartRaw, Math.floor(((s + 1) * total) / rareCount) - 1);
    // 首段由索引 1 起（若段長 >= 2），讓玩家先見普通卡再遇金框稀有卡更有對比感
    let segStart = s === 0 && segEnd > segStartRaw ? segStartRaw + 1 : segStartRaw;
    if (prevSlot >= 0) {
      segStart = Math.min(segEnd, Math.max(segStart, prevSlot + 3));
    }
    const span = Math.max(1, segEnd - segStart + 1);
    const chosen = segStart + Math.floor(rng() * span);
    slots.add(chosen);
    prevSlot = chosen;
  }
  return slots;
}

function hasFourConsecutiveSameChar(chars: readonly string[]): boolean {
  if (chars.length < 4) return false;
  let streak = 1;
  for (let i = 1; i < chars.length; i++) {
    if (chars[i] === chars[i - 1]) {
      streak += 1;
      if (streak >= 4) return true;
    } else {
      streak = 1;
    }
  }
  return false;
}

function validateBuiltBag(
  placed: readonly RewardPoolItem[],
  expectedSize: number,
  recentIds: readonly string[],
  recentChars: readonly string[],
  cooldown: number,
  boundaryGuard: number,
  multiCharPool: boolean
): boolean {
  if (placed.length !== expectedSize) return false;
  const uniqueIds = new Set(placed.map(i => i.id));
  if (uniqueIds.size !== expectedSize) return false;

  // 連續兩次不可相同
  if (recentIds.length > 0 && placed[0].id === recentIds[recentIds.length - 1]) {
    return false;
  }

  // 新輪首 3 張不得撞上輪尾 3 張
  if (boundaryGuard > 0 && recentIds.length > 0) {
    const prevTail = new Set(recentIds.slice(-boundaryGuard));
    for (let k = 0; k < Math.min(boundaryGuard, placed.length); k++) {
      if (prevTail.has(placed[k].id)) return false;
    }
  }

  // 短期冷卻檢查（10 次內唔重複）
  if (cooldown > 0 && recentIds.length > 0) {
    for (let k = 0; k < Math.min(cooldown, placed.length); k++) {
      const forbidCount = Math.min(recentIds.length, cooldown - k);
      const forbidden = new Set(recentIds.slice(-forbidCount));
      if (forbidden.has(placed[k].id)) return false;
    }
  }

  // 多角色池嚴格檢查連續 4 次不可全屬同一角色（包含跨輪邊界）
  if (multiCharPool) {
    const combinedChars = [...recentChars.slice(-MAX_SAME_CHAR_STREAK), ...placed.map(i => i.characterKey)];
    if (hasFourConsecutiveSameChar(combinedChars)) return false;
  }

  return true;
}

function buildShuffledBagOnce(
  poolItems: readonly RewardPoolItem[],
  collectedIds: ReadonlySet<string>,
  recentIds: readonly string[],
  recentChars: readonly string[],
  cooldown: number,
  boundaryGuard: number,
  rng: () => number
): RewardPoolItem[] {
  const total = poolItems.length;
  const remaining = fisherYates(poolItems, rng);
  const rareCount = poolItems.filter(i => i.isRare).length;
  const rareSlots = pickStratifiedRareSlots(total, rareCount, rng);

  const charCounts = new Map<string, number>();
  for (const item of remaining) {
    charCounts.set(item.characterKey, (charCounts.get(item.characterKey) ?? 0) + 1);
  }

  const placed: RewardPoolItem[] = [];
  const historyChars: string[] = [...recentChars.slice(-MAX_SAME_CHAR_STREAK)];
  const prevTailBoundary = new Set(recentIds.slice(-boundaryGuard));

  for (let k = 0; k < total; k++) {
    const cooldownCount = Math.max(0, cooldown - k);
    const cooldownForbidden =
      cooldownCount > 0 && recentIds.length > 0
        ? new Set(recentIds.slice(-Math.min(recentIds.length, cooldownCount)))
        : new Set<string>();
    const boundaryForbidden = k < boundaryGuard ? prevTailBoundary : new Set<string>();

    const lastChar = historyChars[historyChars.length - 1];
    const recent2Chars = new Set(historyChars.slice(-2));
    const isStreak3 =
      historyChars.length >= MAX_SAME_CHAR_STREAK &&
      historyChars.slice(-MAX_SAME_CHAR_STREAK).every(c => c === lastChar);
    const forbiddenCharHard = isStreak3 ? lastChar : undefined;

    const unseenLeft = remaining.some(item => !collectedIds.has(item.id));
    const rareLeftCount = remaining.reduce((acc, item) => acc + (item.isRare ? 1 : 0), 0);
    const wantRare = rareSlots.has(k) && rareLeftCount > 0;
    const normalSlotsLeft = total - k - rareLeftCount;
    const avoidRare = !rareSlots.has(k) && normalSlotsLeft > 0;

    // 檢查是否有單一角色剩餘數量接近一半（提前交錯，避免尾段被迫同角連出）
    let urgentChar: string | undefined;
    for (const [ck, cnt] of charCounts.entries()) {
      if (cnt > Math.floor((remaining.length - 1) / 2) && ck !== forbiddenCharHard) {
        urgentChar = ck;
        break;
      }
    }

    const matchUnseen = (item: RewardPoolItem) => !unseenLeft || !collectedIds.has(item.id);
    const matchRarity = (item: RewardPoolItem) =>
      wantRare ? item.isRare : avoidRare ? !item.isRare : true;
    const offCooldown = (item: RewardPoolItem) => !cooldownForbidden.has(item.id);
    const offBoundary = (item: RewardPoolItem) => !boundaryForbidden.has(item.id);
    const notHardChar = (item: RewardPoolItem) =>
      !forbiddenCharHard || item.characterKey !== forbiddenCharHard;
    const notLastChar = (item: RewardPoolItem) => !lastChar || item.characterKey !== lastChar;
    const notRecent2Char = (item: RewardPoolItem) => !recent2Chars.has(item.characterKey);

    const candidateTiers: Array<(item: RewardPoolItem) => boolean> = [
      // 1. 最佳：新圖優先 + 稀有分層 + 冷卻外 + 近 2 抽異角
      i => matchUnseen(i) && matchRarity(i) && offCooldown(i) && notRecent2Char(i),
      // 2. 次佳：新圖優先 + 稀有分層 + 冷卻外 + 相鄰異角
      i => matchUnseen(i) && matchRarity(i) && offCooldown(i) && notLastChar(i),
      // 3. 新圖優先 + 冷卻外 + 相鄰異角
      i => matchUnseen(i) && offCooldown(i) && notLastChar(i),
      // 4. 冷卻外 + 稀有分層 + 相鄰異角
      i => matchRarity(i) && offCooldown(i) && notLastChar(i),
      // 5. 冷卻外 + 相鄰異角
      i => offCooldown(i) && notLastChar(i),
      // 6. 新圖優先 + 邊界防撞 + 禁連 4 同角
      i => matchUnseen(i) && offBoundary(i) && notHardChar(i),
      // 7. 邊界防撞 + 禁連 4 同角
      i => offBoundary(i) && notHardChar(i),
      // 8. 絕對禁連 4 同角
      i => notHardChar(i),
    ];

    let candidates: RewardPoolItem[] = [];
    for (const pred of candidateTiers) {
      const matched = remaining.filter(pred);
      if (matched.length > 0) {
        candidates = matched;
        break;
      }
    }
    if (candidates.length === 0) {
      candidates = remaining;
    }

    if (urgentChar) {
      const urgentMatches = candidates.filter(i => i.characterKey === urgentChar);
      if (urgentMatches.length > 0) {
        candidates = urgentMatches;
      }
    }

    const picked = candidates[0];
    const removeIdx = remaining.indexOf(picked);
    if (removeIdx >= 0) remaining.splice(removeIdx, 1);

    charCounts.set(picked.characterKey, Math.max(0, (charCounts.get(picked.characterKey) ?? 1) - 1));
    placed.push(picked);
    historyChars.push(picked.characterKey);
  }

  return placed;
}

export function buildShuffledBag(
  poolItems: readonly RewardPoolItem[],
  collectedIds: ReadonlySet<string>,
  recentIds: readonly string[],
  recentChars: readonly string[],
  rng: () => number = Math.random
): string[] {
  const total = poolItems.length;
  if (total <= 1) return poolItems.map(i => i.id);

  const cooldown = Math.min(REWARD_COOLDOWN_DRAWS, Math.max(REWARD_BOUNDARY_GUARD, total - 4));
  const boundaryGuard = Math.min(REWARD_BOUNDARY_GUARD, Math.max(1, total - 1));
  const multiCharPool = new Set(poolItems.map(i => i.characterKey)).size >= 2;

  let best: RewardPoolItem[] = [];
  for (let attempt = 0; attempt < 12; attempt++) {
    const built = buildShuffledBagOnce(
      poolItems,
      collectedIds,
      recentIds,
      recentChars,
      cooldown,
      boundaryGuard,
      rng
    );
    best = built;
    if (validateBuiltBag(built, total, recentIds, recentChars, cooldown, boundaryGuard, multiCharPool)) {
      return built.map(i => i.id);
    }
  }

  return best.map(i => i.id);
}

/**
 * 從指定等級（L0–L4）獎勵池嘅 Shuffle-Bag 派發 1 張寫真獎勵。
 * - bag 有餘量即逐張派發；派完才重新洗牌
 * - 跨關卡切換時亦保護相鄰角色輪替，確保連續 4 次內唔會全屬同一角色
 */
export function drawTierReward(
  state: RewardBagState,
  tier: RewardTier,
  collectedIds: ReadonlySet<string>,
  rng: () => number = Math.random
): DrawRewardResult {
  const pool = getRewardPool(tier);
  const prevTierState = state.pools[tier] ?? createEmptyTierBag();

  let workingBag = [...prevTierState.bag];
  let round = prevTierState.round;

  // 若 bag 已空（或尚未初始化），重新洗一個完整新 bag
  if (workingBag.length === 0) {
    const effectiveRecentChars =
      state.globalRecentChars.length > 0 ? state.globalRecentChars : prevTierState.recentChars;
    workingBag = buildShuffledBag(
      pool.items,
      collectedIds,
      prevTierState.recentIds,
      effectiveRecentChars,
      rng
    );
    round = prevTierState.round + 1;
  }

  // 跨層級切換保護：若下一張同上一次（可能來自其他 tier）同角，與 bag 內最早合適同屬性圖交換位置
  if (workingBag.length > 1 && state.globalRecentChars.length > 0) {
    const headItem = REWARD_ITEM_BY_ID[workingBag[0]];
    const lastGlobalChar = state.globalRecentChars[state.globalRecentChars.length - 1];
    if (headItem && headItem.characterKey === lastGlobalChar) {
      const headIsUnseen = !collectedIds.has(headItem.id);
      const boundaryTail = new Set(prevTierState.recentIds.slice(-REWARD_BOUNDARY_GUARD));
      const findSwap = (matchRarity: boolean, matchUnseen: boolean): number => {
        for (let i = 1; i < workingBag.length; i++) {
          const cand = REWARD_ITEM_BY_ID[workingBag[i]];
          if (!cand) continue;
          if (cand.characterKey === lastGlobalChar) continue;
          if (boundaryTail.has(cand.id)) continue;
          if (matchUnseen && headIsUnseen && collectedIds.has(cand.id)) continue;
          if (matchRarity && cand.isRare !== headItem.isRare) continue;
          return i;
        }
        return -1;
      };
      const swapIdx =
        findSwap(true, true) !== -1
          ? findSwap(true, true)
          : findSwap(false, true) !== -1
            ? findSwap(false, true)
            : findSwap(false, false);
      if (swapIdx > 0) {
        [workingBag[0], workingBag[swapIdx]] = [workingBag[swapIdx], workingBag[0]];
      }
    }
  }

  const chosenId = workingBag[0];
  const remainingBag = workingBag.slice(1);
  const chosenItem = REWARD_ITEM_BY_ID[chosenId] ?? pool.items[0];
  const isNew = !collectedIds.has(chosenItem.id);
  const drawSeq = state.totalDraws + 1;

  const nextTierRecentIds = [...prevTierState.recentIds, chosenItem.id].slice(-REWARD_COOLDOWN_DRAWS);
  const nextTierRecentChars = [...prevTierState.recentChars, chosenItem.characterKey].slice(
    -MAX_SAME_CHAR_STREAK
  );
  const nextGlobalRecentChars = [...state.globalRecentChars, chosenItem.characterKey].slice(
    -MAX_SAME_CHAR_STREAK
  );

  const nextState: RewardBagState = {
    pools: {
      ...state.pools,
      [tier]: {
        bag: remainingBag,
        round,
        recentIds: nextTierRecentIds,
        recentChars: nextTierRecentChars,
      },
    },
    globalRecentChars: nextGlobalRecentChars,
    totalDraws: drawSeq,
  };

  let poolCollected = 0;
  for (const item of pool.items) {
    if (collectedIds.has(item.id) || item.id === chosenItem.id) {
      poolCollected += 1;
    }
  }

  return {
    item: chosenItem,
    isNew,
    drawSeq,
    bagRound: round,
    bagRemaining: remainingBag.length,
    poolCollected,
    poolTotal: pool.items.length,
    nextState,
  };
}
