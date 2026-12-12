// ============================================================================
// 答題舞台 8 位學姐輪替 ＋ 寫真集（gallery2/*_photo_01..12.webp）Shuffle-Bag 引擎
// - 角色 Shuffle-Bag：8 位學姐一輪（yumi/chloe/kiki/mina/sora/rachel/tasha/vivi），派完重洗
// - 嚴格防連續同角：同輪 0 重複；新一輪首 2 題必避開上一輪尾 2 題，且任意連續 8 題 ≥6 角色、任意連續 5 題 ≥4 角色
// - 角色內圖片 Shuffle-Bag：每位學姐 12 張 gallery2/*_photo_01..12.webp 逐張派，派完重洗且首張避開上輪尾張
// - 預載與一致：每次抽完即時補滿空袋（eager refill），peekNextStageDraw 精準預載下一題圖片零白畫面
// - 圖文聲一致：提供 8 位學姐獨立出題語氣、待機對白與提示前綴
// ============================================================================

import { assetPath, roster, type Senpai } from './gameData';
import type { Tier } from './engine';

export const STAGE_ROTATION_STORAGE_KEY = 'dse_senpai_chin2_stage_rotation_v2';
export const STAGE_BOUNDARY_AVOID_COUNT = 2;

const LATEST_GALLERY2_RE = /\/assets\/gallery2\/([a-z]+)_photo_(\d+)\.webp$/i;
const LATEST_GALLERY2_MIN_INDEX = 1;
const SPRITE_FALLBACK_RE = /\/assets\/sprites\/([a-z]+)_([a-z]+)\.webp$/i;

export interface CharacterPhotoEntry {
  /** 規範化相對路徑（例：'/assets/gallery2/yumi_photo_01.webp'），渲染時經 assetPath 加 base */
  canonicalPath: string;
  /** 檔名（例：'yumi_photo_01.webp'） */
  filename: string;
  /** 角色前綴（例：'yumi'） */
  characterKey: string;
}

export interface CharacterStageCatalog {
  senpaiId: string;
  senpaiName: string;
  characterKey: string;
  photos: readonly CharacterPhotoEntry[];
}

export interface CharacterPhotoBagState {
  /** 本輪尚餘未派出嘅規範化路徑（index 0 為下一張，保證非空） */
  bag: string[];
  /** 上一次實際派出嘅規範化路徑（用於重洗時防連續同圖） */
  lastPhoto: string | null;
  /** 已洗牌輪數 */
  round: number;
}

export interface StageRotationState {
  /** 當前輪尚餘未派出嘅學姐 senpaiId（index 0 為下一題，保證非空） */
  charBag: string[];
  /** 當前輪已派出順序（滿 8 位時轉為 prevRoundOrder） */
  currentRoundDrawn: string[];
  /** 上一完整輪（8 位）嘅派出順序，用於新輪首 2 題避開尾 2 題及跨輪多樣性保護 */
  prevRoundOrder: string[];
  /** 最近兩題派出嘅 senpaiId（由舊到新，最多 2 個，保底跨輪防撞） */
  recentCharIds: string[];
  /** 已完成洗牌輪數 */
  charRound: number;
  /** 每位學姐獨立嘅最新相集 photo bag */
  photoBags: Record<string, CharacterPhotoBagState>;
  /** 累計派出題目次數 */
  totalDraws: number;
}

export interface StageDrawResult {
  senpaiId: string;
  senpaiName: string;
  characterKey: string;
  /** 經 assetPath 處理後可直接放入 img[src] 嘅 URL */
  photoSrc: string;
  /** 規範化相對路徑（無 base 前綴） */
  canonicalPath: string;
  /** 純檔名（例：'yumi_photo_01.webp'） */
  filename: string;
}

function toCanonicalGalleryPath(rawPath: string): string | null {
  const idx = rawPath.indexOf('/assets/gallery2/');
  if (idx >= 0) {
    const canonical = rawPath.slice(idx);
    const match = canonical.match(LATEST_GALLERY2_RE);
    if (!match) return null;
    const num = Number(match[2]);
    if (!Number.isFinite(num) || num < LATEST_GALLERY2_MIN_INDEX) return null;
    return canonical;
  }
  const spIdx = rawPath.indexOf('/assets/sprites/');
  if (spIdx >= 0) {
    const canonical = rawPath.slice(spIdx);
    if (SPRITE_FALLBACK_RE.test(canonical)) return canonical;
  }
  return null;
}

export function getCharacterKeyForSenpai(senpai: Pick<Senpai, 'id' | 'name' | 'unlockables'>): string {
  for (const u of senpai.unlockables ?? []) {
    const canonical = toCanonicalGalleryPath(u.gallery.image);
    if (canonical) {
      const m = canonical.match(LATEST_GALLERY2_RE) ?? canonical.match(SPRITE_FALLBACK_RE);
      if (m?.[1]) return m[1].toLowerCase();
    }
  }
  return senpai.name.trim().toLowerCase() || 'yumi';
}

function buildStageCatalogs(): {
  catalogs: CharacterStageCatalog[];
  bySenpaiId: Record<string, CharacterStageCatalog>;
  allSenpaiIds: string[];
} {
  const catalogs: CharacterStageCatalog[] = [];
  const bySenpaiId: Record<string, CharacterStageCatalog> = {};

  for (const s of roster) {
    const seen = new Set<string>();
    const photos: CharacterPhotoEntry[] = [];
    const fallbackKey = s.name.trim().toLowerCase();

    for (const u of s.unlockables ?? []) {
      const canonical = toCanonicalGalleryPath(u.gallery.image);
      if (!canonical || seen.has(canonical)) continue;
      const m = canonical.match(LATEST_GALLERY2_RE) ?? canonical.match(SPRITE_FALLBACK_RE);
      const characterKey = (m?.[1] ?? fallbackKey).toLowerCase();
      if (characterKey !== fallbackKey) continue;
      seen.add(canonical);
      photos.push({
        canonicalPath: canonical,
        filename: canonical.split('/').pop() ?? canonical,
        characterKey,
      });
    }

    // 保底：若 unlockables 暫無相片，回退至角色預設立繪，確保永不白畫面／404
    if (photos.length === 0 && s.sprites?.['DEFAULT']) {
      const spCanon = toCanonicalGalleryPath(s.sprites['DEFAULT']);
      if (spCanon) {
        photos.push({
          canonicalPath: spCanon,
          filename: spCanon.split('/').pop() ?? spCanon,
          characterKey: fallbackKey,
        });
      }
    }

    if (photos.length > 0) {
      const entry: CharacterStageCatalog = {
        senpaiId: s.id,
        senpaiName: s.name,
        characterKey: fallbackKey,
        photos,
      };
      catalogs.push(entry);
      bySenpaiId[s.id] = entry;
    }
  }

  return {
    catalogs,
    bySenpaiId,
    allSenpaiIds: catalogs.map(c => c.senpaiId),
  };
}

const CATALOG_DATA = buildStageCatalogs();

export const STAGE_CHARACTER_CATALOGS: readonly CharacterStageCatalog[] = CATALOG_DATA.catalogs;
export const STAGE_CATALOG_BY_SENPAI_ID: Readonly<Record<string, CharacterStageCatalog>> =
  CATALOG_DATA.bySenpaiId;
export const ALL_STAGE_SENPAI_IDS: readonly string[] = CATALOG_DATA.allSenpaiIds;

/** 取得指定學姐寫真集嘅代表相片（用於首頁／現身卡／fallback，統一使用 gallery2 並保底 sprites） */
export function getSenpaiShowcasePhoto(senpai: Pick<Senpai, 'id' | 'name' | 'unlockables' | 'sprites'>): string {
  const catalog = STAGE_CATALOG_BY_SENPAI_ID[senpai.id];
  if (catalog && catalog.photos.length > 0) {
    return assetPath(catalog.photos[0].canonicalPath);
  }
  const firstUnlock = senpai.unlockables?.[0]?.gallery.image;
  if (firstUnlock) return assetPath(firstUnlock);
  const spriteFallback = senpai.sprites?.['DEFAULT'];
  return spriteFallback ? assetPath(spriteFallback) : '';
}

function fisherYates<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * 洗一個完整 8 位學姐 Shuffle-Bag：
 * 1. 8 位各出一次（同輪絕唔重複，相鄰兩題必異角）
 * 2. 新輪首 2 題嚴格避開上一輪尾 2 題（recentTail2）
 * 3. 跨輪滑動窗口保護：確保任何跨輪連續 8 題至少出現 6 位唔同角色、連續 5 題至少出現 4 位
 */
export function buildNextCharacterBag(
  prevRoundOrder: readonly string[],
  recentCharIds: readonly string[],
  rng: () => number = Math.random
): string[] {
  const ids = [...ALL_STAGE_SENPAI_IDS];
  if (ids.length <= 2) return fisherYates(ids, rng);

  const tail2Source =
    recentCharIds.length >= STAGE_BOUNDARY_AVOID_COUNT
      ? recentCharIds.slice(-STAGE_BOUNDARY_AVOID_COUNT)
      : prevRoundOrder.slice(-STAGE_BOUNDARY_AVOID_COUNT);
  const forbidFirst2 = new Set(tail2Source);
  const hasFullPrevRound = prevRoundOrder.length === ids.length;
  const prevFirst3 = hasFullPrevRound ? new Set(prevRoundOrder.slice(0, 3)) : null;
  const prevFirst4 = hasFullPrevRound ? new Set(prevRoundOrder.slice(0, 4)) : null;
  const prevLast3 = hasFullPrevRound ? new Set(prevRoundOrder.slice(-3)) : null;

  const isValidOrder = (cand: readonly string[], checkWindow: boolean): boolean => {
    // 嚴格規則：新輪首 2 題避開上一輪尾 2 題
    if (forbidFirst2.size > 0) {
      if (forbidFirst2.has(cand[0]) || forbidFirst2.has(cand[1])) {
        return false;
      }
    }
    if (!checkWindow || !hasFullPrevRound || !prevFirst3 || !prevFirst4 || !prevLast3) {
      return true;
    }
    // 跨輪連續 8 題保證 ≥6 位不同角色（對應 k=3,4,5 三個邊界切點）
    const first4FromPrevFirst4 = cand.slice(0, 4).filter(id => prevFirst4.has(id)).length;
    if (first4FromPrevFirst4 < 2) return false;
    const first3HasPrevFirst3 = cand.slice(0, 3).some(id => prevFirst3.has(id));
    if (!first3HasPrevFirst3) return false;
    const last3HasPrevLast3 = cand.slice(-3).some(id => prevLast3.has(id));
    if (!last3HasPrevLast3) return false;
    return true;
  };

  // 先做隨機抽樣（大多數情況 1–4 次即命中完全隨機嘅合法排列）
  for (let attempt = 0; attempt < 48; attempt++) {
    const cand = fisherYates(ids, rng);
    if (isValidOrder(cand, true)) {
      return cand;
    }
  }

  // 構造式保底：先從非尾 2 集合隨機挑首 2 個，再組其餘並檢查
  const allowedFirst2 = fisherYates(
    ids.filter(id => !forbidFirst2.has(id)),
    rng
  );
  const tail2List = fisherYates(
    ids.filter(id => forbidFirst2.has(id)),
    rng
  );
  if (allowedFirst2.length >= 2) {
    const head2 = allowedFirst2.slice(0, 2);
    const rest = fisherYates([...allowedFirst2.slice(2), ...tail2List], rng);
    const constructed = [...head2, ...rest];
    if (isValidOrder(constructed, false)) {
      return constructed;
    }
  }

  return fisherYates(ids, rng);
}

/**
 * 洗一位學姐嘅寫真集 Photo Shuffle-Bag（12 張）：
 * - 同輪 0 重複，派完才重洗
 * - 新輪首張嚴格避開上一張（lastPhoto），確保同一角色永唔連兩題同相
 */
export function buildNextPhotoBag(
  senpaiId: string,
  lastPhoto: string | null,
  rng: () => number = Math.random
): string[] {
  const catalog = STAGE_CATALOG_BY_SENPAI_ID[senpaiId];
  if (!catalog || catalog.photos.length === 0) return [];
  const paths = catalog.photos.map(p => p.canonicalPath);
  if (paths.length <= 1) return paths;

  const shuffled = fisherYates(paths, rng);
  if (lastPhoto && shuffled[0] === lastPhoto) {
    const swapIdx = 1 + Math.floor(rng() * (shuffled.length - 1));
    [shuffled[0], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[0]];
  }
  return shuffled;
}

function createInitialPhotoBags(rng: () => number): Record<string, CharacterPhotoBagState> {
  const bags: Record<string, CharacterPhotoBagState> = {};
  for (const senpaiId of ALL_STAGE_SENPAI_IDS) {
    bags[senpaiId] = {
      bag: buildNextPhotoBag(senpaiId, null, rng),
      lastPhoto: null,
      round: 1,
    };
  }
  return bags;
}

export function createDefaultStageRotationState(
  rng: () => number = Math.random
): StageRotationState {
  return {
    charBag: buildNextCharacterBag([], [], rng),
    currentRoundDrawn: [],
    prevRoundOrder: [],
    recentCharIds: [],
    charRound: 1,
    photoBags: createInitialPhotoBags(rng),
    totalDraws: 0,
  };
}

export function loadStageRotationState(rng: () => number = Math.random): StageRotationState {
  if (typeof window === 'undefined') return createDefaultStageRotationState(rng);
  try {
    const raw = window.localStorage.getItem(STAGE_ROTATION_STORAGE_KEY);
    if (!raw) return createDefaultStageRotationState(rng);
    const parsed = JSON.parse(raw) as Partial<StageRotationState>;
    const validSenpaiSet = new Set(ALL_STAGE_SENPAI_IDS);

    const cleanUniqueSenpais = (arr: unknown): string[] => {
      if (!Array.isArray(arr)) return [];
      const seen = new Set<string>();
      const out: string[] = [];
      for (const id of arr) {
        if (typeof id === 'string' && validSenpaiSet.has(id) && !seen.has(id)) {
          seen.add(id);
          out.push(id);
        }
      }
      return out;
    };

    const prevRoundOrder = cleanUniqueSenpais(parsed.prevRoundOrder);
    const recentCharIds = Array.isArray(parsed.recentCharIds)
      ? parsed.recentCharIds
          .filter((id): id is string => typeof id === 'string' && validSenpaiSet.has(id))
          .slice(-STAGE_BOUNDARY_AVOID_COUNT)
      : [];
    const currentRoundDrawn = cleanUniqueSenpais(parsed.currentRoundDrawn);
    let charBag = cleanUniqueSenpais(parsed.charBag);
    let charRound =
      typeof parsed.charRound === 'number' && Number.isFinite(parsed.charRound)
        ? Math.max(1, Math.floor(parsed.charRound))
        : 1;

    if (charBag.length === 0) {
      charBag = buildNextCharacterBag(prevRoundOrder, recentCharIds, rng);
      charRound += 1;
    }

    const photoBags: Record<string, CharacterPhotoBagState> = {};
    const savedPhotoBags =
      parsed.photoBags && typeof parsed.photoBags === 'object' ? parsed.photoBags : {};

    for (const senpaiId of ALL_STAGE_SENPAI_IDS) {
      const catalog = STAGE_CATALOG_BY_SENPAI_ID[senpaiId];
      const validPhotoSet = new Set(catalog.photos.map(p => p.canonicalPath));
      const saved = (savedPhotoBags as Record<string, Partial<CharacterPhotoBagState>>)[senpaiId];
      const lastPhoto =
        typeof saved?.lastPhoto === 'string' && validPhotoSet.has(saved.lastPhoto)
          ? saved.lastPhoto
          : null;
      const seenPhotos = new Set<string>();
      let bag = Array.isArray(saved?.bag)
        ? saved.bag.filter((p): p is string => {
            if (typeof p !== 'string' || !validPhotoSet.has(p) || seenPhotos.has(p)) return false;
            seenPhotos.add(p);
            return true;
          })
        : [];
      let round =
        typeof saved?.round === 'number' && Number.isFinite(saved.round)
          ? Math.max(1, Math.floor(saved.round))
          : 1;
      if (bag.length === 0) {
        bag = buildNextPhotoBag(senpaiId, lastPhoto, rng);
        round += 1;
      }
      photoBags[senpaiId] = { bag, lastPhoto, round };
    }

    return {
      charBag,
      currentRoundDrawn,
      prevRoundOrder,
      recentCharIds,
      charRound,
      photoBags,
      totalDraws:
        typeof parsed.totalDraws === 'number' && Number.isFinite(parsed.totalDraws)
          ? Math.max(0, Math.floor(parsed.totalDraws))
          : 0,
    };
  } catch {
    return createDefaultStageRotationState(rng);
  }
}

export function saveStageRotationState(state: StageRotationState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STAGE_ROTATION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 忽略私密瀏覽模式儲存限制
  }
}

/**
 * 抽取下一題嘅出題學姐＋該學姐最新相集立繪（eager refill，保證狀態內所有袋永不為空）
 */
export function drawNextStageCharacterAndPhoto(
  state: StageRotationState,
  rng: () => number = Math.random
): { draw: StageDrawResult; nextState: StageRotationState } {
  let workingCharBag = [...state.charBag];
  let charRound = state.charRound;
  let currentRoundDrawn = [...state.currentRoundDrawn];
  let prevRoundOrder = [...state.prevRoundOrder];

  if (workingCharBag.length === 0) {
    workingCharBag = buildNextCharacterBag(prevRoundOrder, state.recentCharIds, rng);
    charRound += 1;
    currentRoundDrawn = [];
  }

  // 額外防呆：確保絕唔會同上一題同角（即使外部存檔異常）
  const lastChar = state.recentCharIds[state.recentCharIds.length - 1];
  if (lastChar && workingCharBag.length > 1 && workingCharBag[0] === lastChar) {
    const swapIdx = workingCharBag.findIndex(id => id !== lastChar);
    if (swapIdx > 0) {
      [workingCharBag[0], workingCharBag[swapIdx]] = [workingCharBag[swapIdx], workingCharBag[0]];
    }
  }

  const chosenSenpaiId = workingCharBag[0];
  let remainingCharBag = workingCharBag.slice(1);
  currentRoundDrawn = [...currentRoundDrawn, chosenSenpaiId];
  const nextRecentCharIds = [...state.recentCharIds, chosenSenpaiId].slice(
    -STAGE_BOUNDARY_AVOID_COUNT
  );

  // 若本輪 8 位已經全部派出，即時預洗下一輪（讓 peek 精準對應下一輪第 1 題）
  if (remainingCharBag.length === 0) {
    prevRoundOrder =
      currentRoundDrawn.length === ALL_STAGE_SENPAI_IDS.length
        ? currentRoundDrawn
        : prevRoundOrder;
    remainingCharBag = buildNextCharacterBag(prevRoundOrder, nextRecentCharIds, rng);
    charRound += 1;
    currentRoundDrawn = [];
  }

  const catalog = STAGE_CATALOG_BY_SENPAI_ID[chosenSenpaiId] ?? STAGE_CHARACTER_CATALOGS[0];
  const prevPhotoBag = state.photoBags[catalog.senpaiId] ?? {
    bag: buildNextPhotoBag(catalog.senpaiId, null, rng),
    lastPhoto: null,
    round: 1,
  };

  let workingPhotoBag = [...prevPhotoBag.bag];
  let photoRound = prevPhotoBag.round;
  if (workingPhotoBag.length === 0) {
    workingPhotoBag = buildNextPhotoBag(catalog.senpaiId, prevPhotoBag.lastPhoto, rng);
    photoRound += 1;
  }

  // 額外防呆：同一學姐絕唔連兩題同相
  if (
    prevPhotoBag.lastPhoto &&
    workingPhotoBag.length > 1 &&
    workingPhotoBag[0] === prevPhotoBag.lastPhoto
  ) {
    const swapIdx = workingPhotoBag.findIndex(p => p !== prevPhotoBag.lastPhoto);
    if (swapIdx > 0) {
      [workingPhotoBag[0], workingPhotoBag[swapIdx]] = [
        workingPhotoBag[swapIdx],
        workingPhotoBag[0],
      ];
    }
  }

  const chosenCanonical = workingPhotoBag[0] ?? catalog.photos[0].canonicalPath;
  let remainingPhotoBag = workingPhotoBag.slice(1);
  if (remainingPhotoBag.length === 0) {
    remainingPhotoBag = buildNextPhotoBag(catalog.senpaiId, chosenCanonical, rng);
    photoRound += 1;
  }

  const nextState: StageRotationState = {
    charBag: remainingCharBag,
    currentRoundDrawn,
    prevRoundOrder,
    recentCharIds: nextRecentCharIds,
    charRound,
    photoBags: {
      ...state.photoBags,
      [catalog.senpaiId]: {
        bag: remainingPhotoBag,
        lastPhoto: chosenCanonical,
        round: photoRound,
      },
    },
    totalDraws: state.totalDraws + 1,
  };

  return {
    draw: {
      senpaiId: catalog.senpaiId,
      senpaiName: catalog.senpaiName,
      characterKey: catalog.characterKey,
      photoSrc: assetPath(chosenCanonical),
      canonicalPath: chosenCanonical,
      filename: chosenCanonical.split('/').pop() ?? chosenCanonical,
    },
    nextState,
  };
}

/** 一次過為成局題目連續抽取不重複角色與立繪 */
export function drawStageBatch(
  state: StageRotationState,
  count: number,
  rng: () => number = Math.random
): { draws: StageDrawResult[]; nextState: StageRotationState } {
  const draws: StageDrawResult[] = [];
  let cursor = state;
  for (let i = 0; i < count; i++) {
    const res = drawNextStageCharacterAndPhoto(cursor, rng);
    draws.push(res.draw);
    cursor = res.nextState;
  }
  return { draws, nextState: cursor };
}

/** 預窺下一題會派出嘅學姐與相片 URL（唔改狀態，供 new Image() 預載用） */
export function peekNextStageDraw(state: StageRotationState): StageDrawResult | null {
  const nextSenpaiId = state.charBag[0] ?? ALL_STAGE_SENPAI_IDS[0];
  if (!nextSenpaiId) return null;
  const catalog = STAGE_CATALOG_BY_SENPAI_ID[nextSenpaiId];
  if (!catalog) return null;
  const photoBag = state.photoBags[nextSenpaiId];
  const canonical = photoBag?.bag[0] ?? catalog.photos[0]?.canonicalPath;
  if (!canonical) return null;
  return {
    senpaiId: catalog.senpaiId,
    senpaiName: catalog.senpaiName,
    characterKey: catalog.characterKey,
    photoSrc: assetPath(canonical),
    canonicalPath: canonical,
    filename: canonical.split('/').pop() ?? canonical,
  };
}

// ============================================================================
// 圖片預載（new Image + decode，避免換題時白畫面／閃爍）
// ============================================================================

const preloadedImageUrls = new Set<string>();

export function preloadStageImage(url?: string | null): void {
  if (typeof window === 'undefined' || !url || preloadedImageUrls.has(url)) return;
  preloadedImageUrls.add(url);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  if (typeof img.decode === 'function') {
    img.decode().catch(() => {
      // 瀏覽器尚在載入或背景頁時靜默忽略，仍會保留於 HTTP cache
    });
  }
}

// ============================================================================
// 8 位學姐獨立出題對白＆提示語氣（確保出題人名、立繪、對白、提示 100% 同步）
// ============================================================================

const SENPAI_HINT_PREFIX: Record<string, string> = {
  senpai_gentle_yumi: 'Yumi 溫柔提示：',
  senpai_strict_chloe: 'Chloe 劃重點：',
  senpai_speed_kiki: 'Kiki 秒殺提示：',
  senpai_night_mina: 'Mina 深夜提示：',
  senpai_visual_sora: 'Sora 視覺提示：',
  senpai_system_rachel: 'Rachel 系統提示：',
  senpai_hype_tasha: 'Tasha 熱血提示：',
  senpai_mind_vivi: 'Vivi 讀心提示：',
};

export function getSenpaiHintPrefix(senpaiId: string): string {
  return SENPAI_HINT_PREFIX[senpaiId] ?? '學姐提示：';
}

interface SenpaiStageVoice {
  warmup: string;
  basic: string;
  boss: (tierCode: string) => string;
}

const SENPAI_STAGE_VOICES: Record<string, SenpaiStageVoice> = {
  senpai_gentle_yumi: {
    warmup: '輕鬆熱身題呀～慢慢睇清字詞，答啱就推前一步啦！',
    basic: '我幫你開定提示啦，一步步對返原文就實啱嘅～',
    boss: code => `${code} 小關卡到啦！唔使緊張，我陪你穩穩過關～`,
  },
  senpai_strict_chloe: {
    warmup: '熱身送分題都唔准粗心，一眼睇準即刻拿下佢！',
    basic: '提示擺晒喺度，呢種基礎題一定要穩陣拎滿分。',
    boss: code => `${code} 小關卡！拎出真本事，過到先准你升級。`,
  },
  senpai_speed_kiki: {
    warmup: '熱身開波！捉實關鍵字即刻秒殺，手感即刻上嚟！',
    basic: '睇一秒提示鎖定答案，節奏越答越爽呀！',
    boss: code => `${code} 小關卡衝刺！Keep 住手速一口氣擊破佢！`,
  },
  senpai_night_mina: {
    warmup: '靜落嚟睇呢條熱身題，字詞意思好清晰，慢慢答。',
    basic: '枱燈下睇清楚提示重點，呢個概念好快就穩晒。',
    boss: code => `${code} 小關卡…深呼吸審題，穩陣過埋呢幾關。`,
  },
  senpai_visual_sora: {
    warmup: '對焦開鏡！呢條熱身題一望原文畫面就即刻明～',
    basic: '跟住提示對準構圖重點，答案好快就會浮出嚟！',
    boss: code => `${code} 小關卡特寫！睇清成篇結構就一擊過關～`,
  },
  senpai_system_rachel: {
    warmup: '熱身校準開始：核對關鍵字義即可零失誤完成。',
    basic: '已展開基礎提示，按步驟排查選項即可鎖定正解。',
    boss: code => `${code} 綜合檢核開始，達標即解鎖下一難度層級。`,
  },
  senpai_hype_tasha: {
    warmup: 'Yo 熱身第一球！輕鬆入樽推進度條，Let’s go！',
    basic: '有提示助攻啦！呢題穩穩拿下，繼續儲連擊！',
    boss: code => `${code} 小關卡決戰！！轟爆呢關即刻升級！`,
  },
  senpai_mind_vivi: {
    warmup: '輕鬆試下水溫先…呢條冇設伏，跟直覺就答啱～',
    basic: '我幫你劃走咗個伏位啦，睇下提示就即刻通透。',
    boss: code => `${code} 小關卡…睇穿出題人心思就輕鬆晉級～`,
  },
};

export function getSenpaiStageIdleLine(
  senpaiId: string,
  tier: Tier,
  isBoss: boolean,
  tierCode: string
): string | null {
  const voice = SENPAI_STAGE_VOICES[senpaiId];
  if (!voice) return null;
  if (isBoss) return voice.boss(tierCode);
  if (tier === 0) return voice.warmup;
  if (tier === 1) return voice.basic;
  return null;
}
