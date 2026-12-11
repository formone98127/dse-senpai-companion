import { useEffect } from 'react';
import { spritePath, type Senpai } from '../lib/gameData';
import type { SenpaiMood } from '../lib/engine';
import { IconCheck, IconClose, IconTicket } from './uiIcons';

export type CanteenItemId =
  | 'lemon_tea'
  | 'curry_fishball'
  | 'grid_waffle'
  | 'herbal_tea'
  | 'cup_noodle'
  | 'milk_tea'
  | 'pineapple_bun'
  | 'egg_tart'
  | 'lemon_coke_vitasoy'
  | 'omamori'
  | 'karaoke_song'
  | 'retro_manga_pass';

export type CanteenPriceTier = 'cheap' | 'mid' | 'premium';

export interface CanteenItem {
  id: CanteenItemId;
  emoji: string;
  name: string;
  cost: 1 | 2 | 3;
  tier: CanteenPriceTier;
  subtitle: string;
  mood: SenpaiMood;
}

export const CANTEEN_TIER_STYLE: Record<
  CanteenPriceTier,
  { label: string; pillClass: string; hoverClass: string }
> = {
  cheap: {
    label: '平',
    pillClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
    hoverClass: 'hover:border-emerald-400/60',
  },
  mid: {
    label: '中',
    pillClass: 'border-[#FFB85C]/60 bg-[#FFB85C]/15 text-[#FFD79A]',
    hoverClass: 'hover:border-[#FFB85C]/65',
  },
  premium: {
    label: '貴',
    pillClass: 'border-[#FCD34D]/75 bg-[#FBBF24]/22 text-[#FEF3C7]',
    hoverClass: 'hover:border-[#FCD34D]/90',
  },
};

/**
 * 小賣部 12 件貨品（原有 3 件：凍檸茶／深夜杯麵／5** 御守 + 新增 9 件香港文化主題）
 * 價格分層：平貨 1 券（4 件）／中貨 2 券（5 件）／貴貨 3 券（3 件）
 * 純搞笑零數值影響：對好感度／解鎖／題目完全零影響。
 */
export const CANTEEN_ITEMS: readonly CanteenItem[] = [
  // ---- 平貨 1 券（4 件）----
  {
    id: 'lemon_tea',
    emoji: '🍋',
    name: '凍檸茶',
    cost: 1,
    tier: 'cheap',
    subtitle: '少甜走冰 · 篤爆檸檬',
    mood: 'TEASING_TRAP',
  },
  {
    id: 'curry_fishball',
    emoji: '🐟',
    name: '街邊魚蛋',
    cost: 1,
    tier: 'cheap',
    subtitle: '咖哩汁 · 熱辣辣惹味',
    mood: 'HAPPY_SMILE',
  },
  {
    id: 'grid_waffle',
    emoji: '🍡',
    name: '格仔餅',
    cost: 1,
    tier: 'cheap',
    subtitle: '花生醬＋煉奶多醬',
    mood: 'HAPPY_SMILE',
  },
  {
    id: 'herbal_tea',
    emoji: '🍵',
    name: '街邊涼茶',
    cost: 1,
    tier: 'cheap',
    subtitle: '「苦口良藥」· 廿四味',
    mood: 'WORRIED_BREAK',
  },

  // ---- 中貨 2 券（5 件）----
  {
    id: 'cup_noodle',
    emoji: '🍜',
    name: '深夜杯麵',
    cost: 2,
    tier: 'mid',
    subtitle: '凌晨三點 · 靈魂宵夜',
    mood: 'HAPPY_SMILE',
  },
  {
    id: 'milk_tea',
    emoji: '🧋',
    name: '絲襪奶茶',
    cost: 2,
    tier: 'mid',
    subtitle: '「茶走，少甜」· 夠滑',
    mood: 'HAPPY_SMILE',
  },
  {
    id: 'pineapple_bun',
    emoji: '🍍',
    name: '菠蘿包＋牛油',
    cost: 2,
    tier: 'mid',
    subtitle: '熱包夾厚切冰牛油',
    mood: 'TEASING_TRAP',
  },
  {
    id: 'egg_tart',
    emoji: '🥚',
    name: '港式蛋撻',
    cost: 2,
    tier: 'mid',
    subtitle: '新鮮出爐 · 酥皮曲奇',
    mood: 'HAPPY_SMILE',
  },
  {
    id: 'lemon_coke_vitasoy',
    emoji: '🧊',
    name: '凍檸樂／維他奶',
    cost: 2,
    tier: 'mid',
    subtitle: '玻璃樽先係正宗',
    mood: 'RELIEVED_SMILE',
  },

  // ---- 貴貨 3 券（3 件）----
  {
    id: 'omamori',
    emoji: '🧸',
    name: '5** 御守',
    cost: 3,
    tier: 'premium',
    subtitle: '小賣部限定 · 精神加持',
    mood: 'AMAZED_COMBO',
  },
  {
    id: 'karaoke_song',
    emoji: '📀',
    name: '卡啦 OK 點歌',
    cost: 3,
    tier: 'premium',
    subtitle: '點唱機 · 深夜合唱區',
    mood: 'AMAZED_COMBO',
  },
  {
    id: 'retro_manga_pass',
    emoji: '🎫',
    name: '舊漫畫舖租章',
    cost: 3,
    tier: 'premium',
    subtitle: '懷舊租書證 · 打書釘',
    mood: 'RELIEVED_SMILE',
  },
] as const;

export interface StampMilestone {
  threshold: number;
  title: string;
  icon: string;
  bonus?: string;
}

/** 印仔簿門檻按 1/2/3 券新消費速度調整為 10 / 25 / 45 張累積 */
export const EXAM_EVE_LETTER_THRESHOLD = 45;

export const STAMP_MILESTONES: readonly StampMilestone[] = [
  { threshold: 10, title: '小賣部常客', icon: '🧋' },
  { threshold: 25, title: '深夜食家', icon: '🍍' },
  { threshold: EXAM_EVE_LETTER_THRESHOLD, title: '5** 之魂', icon: '📀', bonus: '考前一夜打氣信' },
] as const;

export function getUnlockedTitle(spent: number): StampMilestone | null {
  let latest: StampMilestone | null = null;
  for (const m of STAMP_MILESTONES) {
    if (spent >= m.threshold) latest = m;
  }
  return latest;
}

export function getNextMilestone(spent: number): StampMilestone | null {
  return STAMP_MILESTONES.find(m => spent < m.threshold) ?? null;
}

/**
 * 三位現役學姐 × 12 件小賣部貨品 = 36 句專屬搞笑／適度擦邊曖昧台詞
 * Yumi：曖昧得嚟甜 ／ Chloe：曖昧得嚟毒 ／ Kiki：曖昧得嚟直接
 * 純搞笑零數值影響，對白自然貼近香港日常。
 */
export const CANTEEN_DIALOGUES: Record<string, Record<CanteenItemId, string>> = {
  senpai_gentle_yumi: {
    lemon_tea:
      '呢杯凍檸茶少甜走冰啱晒你～飲我飲開嗰杯，連支飲管都係你用嘅喎…唔好介意呀。',
    curry_fishball:
      '一張券買到熱辣辣咖哩魚蛋！最尾嗰粒最入味留俾你…張開嘴，啊——唔好笑我呀！',
    grid_waffle:
      '格仔餅要多醬先幸福～哎呀煉奶滴落我隻手啦，快啲幫我抹…哇你隻手好暖呀。',
    herbal_tea:
      '呢碗廿四味好苦，但見你捱夜熱氣我會心痛…乖啦一啖飲晒，我親手餵粒糖解苦～',
    cup_noodle:
      '三分鐘熱辣辣食得啦～小心辣親嘴呀，一陣碗蓋摺起一人一半，我吹凍先餵你試一啖？',
    milk_tea:
      '茶走少甜最滑溜～哎呀你嘴角沾咗奶泡喎，唔好郁住等我幫你抹…咁近睇你會面紅㗎？',
    pineapple_bun:
      '新鮮菠蘿油牛油半溶最香！嚟，我搣一半俾你，淨低嗰半留返俾我咬你咬過嗰邊～',
    egg_tart:
      '新鮮蛋撻震騰騰，唔該老細打包一打～我哋兩個邊食得晒，一於你一啖我一啖慢慢食。',
    lemon_coke_vitasoy:
      '凍檸樂定玻璃樽維他奶我都鍾意，交換飲一半啦～個凍樽面好涼，貼落你塊面試下？',
    omamori:
      '多謝幫襯～呢個 5** 御守我偷偷許咗願：除咗科科摘星，考完試之後都要繼續搵我…',
    karaoke_song:
      '三張券點首廣東情歌？間房暗暗地得我哋兩個，我怕望住你唱合唱位會唱到走音呀…',
    retro_manga_pass:
      '舊漫畫舖租章好有回憶呀～下次放學一齊去書架角落，頭貼頭睇同一本漫畫好唔好？',
  },
  senpai_strict_chloe: {
    lemon_tea:
      '靚仔，凍檸茶都叫走冰，係咪想拖多陣陪我坐？喏，篤好晒俾你，飲完快啲溫書！',
    curry_fishball:
      '街邊咖哩魚蛋咁惹味，滿口辣味仲敢行咁埋？…喂，唔係叫你退後，遞多串過嚟！',
    grid_waffle:
      '滿手花生醬煉奶食得咁論盡！喏，紙巾借你——整污糟我件衫你要陪我行街賠㗎。',
    herbal_tea:
      '苦口良藥，同我鬧你一樣難聽但為你好。皺晒眉頭咁樣衰，飲完賞你挨膊頭唞五分鐘。',
    cup_noodle:
      '半夜三更淨係食杯麵，唔係心痛你肚餓，係怕你餓暈冇人陪我捱夜咋…趁熱食啦！',
    milk_tea:
      '識叫茶走算你內行，唔使老細教你。咁濃今晚實瞓唔著——好囉，正好通宵淨係陪我。',
    pineapple_bun:
      '半夜食菠蘿油想引我破戒？唓，分我一啖試味就夠——拎近啲呀，想我伸長頸過嚟？',
    egg_tart:
      '酥皮定曲奇揀半日，對女仔都咁花心？哼，呢件熱辣辣勉為其難分你一半，欠我一次。',
    lemon_coke_vitasoy:
      '扭個樽蓋搞咁耐仲話保護學姐？見你專登買凍維他奶俾我原諒你——坐埋少少啦，凍呀。',
    omamori:
      '使三張券買御守迷信得嚟又識氹人。好啦我親手幫你掛書包——貼身袋好當我睇實你。',
    karaoke_song:
      '使三張券淨係聽我開金口？算有眼光。合唱企好啲唔準挨埋嚟——除非咪線唔夠長啦。',
    retro_manga_pass:
      '三張券換舊漫畫舖租章，仲細路仔過中學生。既然咁有誠意約打書釘，禮拜六留俾你。',
  },
  senpai_speed_kiki: {
    lemon_tea:
      '多謝幫襯！走冰少甜最解渴～我飲咗一啖先遞俾你，間接接吻唔怕醜吖嘛？乾杯！',
    curry_fishball:
      '多謝幫襯！街邊魚蛋一定要勁辣咖哩汁！辣到嘴唇紅晒？過嚟，我幫你吹吹降溫！',
    grid_waffle:
      '格仔餅一人一格先好玩！呢格多醬歸你——手指掂到手指啫你縮咩呀？我又唔會咬你！',
    herbal_tea:
      '嘩廿四味苦到變形！猜包剪揼邊個輸邊個飲——放心，你輸咗我請你食雪糕補數！',
    cup_noodle:
      '杯麵一開成間房香晒！條麵咁長，唔通你想同我一人咬一邊？講笑咋…定你真係想試？',
    milk_tea:
      '絲襪奶茶茶走最正！靚仔咁識飲，放學打包兩杯去海傍吹風啦，唔準叫其他人！',
    pineapple_bun:
      '菠蘿油冰火兩重天最正！望住我咬咁耐做咩？想食就埋啲嚟，呢啖俾你唔使客氣！',
    egg_tart:
      '新鮮蛋撻香到暈，拎上手仲有啲焫手～你幫我吹凍先！嘻嘻吹咁近我塊面會痕㗎喎！',
    lemon_coke_vitasoy:
      '玻璃樽維他奶企喺小賣部即飲最有 feel！多謝靚仔請客，陣間你負責送我返屋企就得！',
    omamori:
      '三張券買御守即係要我做專屬幸運女神？得！袋落我心口暖一陣先俾你，保證超靈！',
    karaoke_song:
      '卡啦 OK 點歌正！點首經典男女合唱！高音我頂，深情對望嗰段交俾你，唔準避眼神！',
    retro_manga_pass:
      '舊漫畫舖租章超懷舊！溫完書即刻去租兩本，返我屋企梳化肩並肩通宵追完佢！',
  },
};

/** 神秘學姐對應性格線（已現身新學姐或未現身剪影使用，確保 12 件貨永無空白） */
const MYSTERY_FALLBACK_OWNER: Record<string, keyof typeof CANTEEN_DIALOGUES> = {
  senpai_night_mina: 'senpai_gentle_yumi',
  senpai_visual_sora: 'senpai_speed_kiki',
  senpai_system_rachel: 'senpai_strict_chloe',
  senpai_hype_tasha: 'senpai_speed_kiki',
  senpai_mind_vivi: 'senpai_gentle_yumi',
};

const MYSTERY_PREFIX: Record<string, string> = {
  senpai_night_mina: '深夜靜靜地陪你嘆——',
  senpai_visual_sora: '呢個畫面好有港味 feel！',
  senpai_system_rachel: '效率評估：零加分但心情回血滿分。',
  senpai_hype_tasha: 'Yo 多謝幫襯！',
  senpai_mind_vivi: '早睇穿你口痕啦…',
};

export const CANTEEN_GIFT_AFFECTION = 2;

export type CanteenEmotionLabel = '開心' | '害羞' | '驚喜' | '滿足';

export interface CanteenPurchaseSnapshot {
  seq: number;
  item: CanteenItem;
  line: string;
  mood: SenpaiMood | 'DEFAULT';
  moodLabel: CanteenEmotionLabel;
  spriteSrc: string;
  affectionDelta: number;
}

const CANTEEN_MOOD_LABEL: Record<string, CanteenEmotionLabel> = {
  HAPPY_SMILE: '開心',
  TEASING_TRAP: '害羞',
  AMAZED_COMBO: '驚喜',
  DEFAULT: '滿足',
  WORRIED_BREAK: '驚喜',
};

const CANTEEN_ROTATION_MOODS: readonly (SenpaiMood | 'DEFAULT')[] = [
  'HAPPY_SMILE',
  'AMAZED_COMBO',
  'TEASING_TRAP',
  'DEFAULT',
];

/** 按購買物品類型＋好感度揀合適表情，並確保連買兩件時立繪 src 必會切換 */
export function resolveCanteenExpression(
  senpai: Senpai,
  item: CanteenItem,
  affection = 0,
  prevSpriteSrc?: string | null
): { mood: SenpaiMood | 'DEFAULT'; moodLabel: CanteenEmotionLabel; spriteSrc: string } {
  let preferred: SenpaiMood | 'DEFAULT';
  switch (item.id) {
    case 'omamori':
    case 'karaoke_song':
      preferred = 'AMAZED_COMBO';
      break;
    case 'lemon_tea':
    case 'pineapple_bun':
    case 'milk_tea':
      preferred = 'TEASING_TRAP';
      break;
    case 'lemon_coke_vitasoy':
    case 'retro_manga_pass':
    case 'grid_waffle':
      preferred = affection >= 90 ? 'TEASING_TRAP' : 'DEFAULT';
      break;
    case 'herbal_tea':
      preferred = 'WORRIED_BREAK';
      break;
    case 'curry_fishball':
    case 'cup_noodle':
    case 'egg_tart':
    default:
      preferred = affection >= 150 ? 'AMAZED_COMBO' : 'HAPPY_SMILE';
      break;
  }

  let mood: SenpaiMood | 'DEFAULT' = preferred;
  let spriteSrc = spritePath(senpai, mood);

  if (prevSpriteSrc && spriteSrc === prevSpriteSrc) {
    for (const candidate of CANTEEN_ROTATION_MOODS) {
      const candidateSrc = spritePath(senpai, candidate);
      if (candidateSrc && candidateSrc !== prevSpriteSrc) {
        mood = candidate;
        spriteSrc = candidateSrc;
        break;
      }
    }
  }

  return {
    mood,
    moodLabel: CANTEEN_MOOD_LABEL[mood] ?? '開心',
    spriteSrc,
  };
}

/** 將對白按標點切分為最多 3 句，實現 <=600ms 逐句淡入（只動 opacity） */
function splitDialogueClauses(text: string): string[] {
  const parts = text.match(/[^，。！？～…]+[，。！？～…]*/g);
  if (!parts || parts.length <= 1) return [text];
  if (parts.length <= 3) return parts;
  const first = parts[0];
  const second = parts[1];
  const rest = parts.slice(2).join('');
  return [first, second, rest];
}

/** 小賣部 12 件港味物品專屬 SVG 圖示（深底＋金色暖色系，完全唔用紅色） */
export function CanteenItemIcon({
  itemId,
  size = 24,
}: {
  itemId: CanteenItemId;
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 28 28',
    fill: 'none',
    'aria-hidden': true as const,
    className: 'shrink-0',
  };

  switch (itemId) {
    case 'lemon_tea':
      return (
        <svg {...common}>
          <path d="M8 7h12l-1.5 16a2 2 0 0 1-2 1.8h-5a2 2 0 0 1-2-1.8L8 7Z" fill="#D97706" fillOpacity="0.35" stroke="#FCD34D" strokeWidth="1.7" />
          <path d="M17 3l-2 15" stroke="#FAF4E8" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="13" cy="14" r="3.2" fill="#FDE047" stroke="#F59E0B" strokeWidth="1.2" />
        </svg>
      );
    case 'curry_fishball':
      return (
        <svg {...common}>
          <path d="M6 22L22 6" stroke="#D6D0C6" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="11" cy="17" r="3.1" fill="#F59E0B" stroke="#FDE68A" strokeWidth="1.3" />
          <circle cx="15.5" cy="12.5" r="3.1" fill="#FBBF24" stroke="#FEF3C7" strokeWidth="1.3" />
          <circle cx="19.5" cy="8.5" r="2.8" fill="#F59E0B" stroke="#FDE68A" strokeWidth="1.3" />
        </svg>
      );
    case 'grid_waffle':
      return (
        <svg {...common}>
          <rect x="4.5" y="5.5" width="19" height="17" rx="4" fill="#B45309" fillOpacity="0.45" stroke="#FCD34D" strokeWidth="1.7" />
          <path d="M10.5 6v16M17.5 6v16M5 11.5h18M5 17h18" stroke="#FDE68A" strokeWidth="1.3" />
        </svg>
      );
    case 'herbal_tea':
      return (
        <svg {...common}>
          <path d="M5 13h18a9 9 0 0 1-18 0Z" fill="#065F46" fillOpacity="0.6" stroke="#6EE7B7" strokeWidth="1.7" />
          <path d="M9 22h10" stroke="#FCD34D" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M11 8.5c0-1.5 1.5-2 1.5-3.5M16 9c0-1.5 1.5-2 1.5-3.5" stroke="#A7F3D0" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'cup_noodle':
      return (
        <svg {...common}>
          <path d="M6.5 9h15l-1.8 14a2 2 0 0 1-2 1.8h-7.4a2 2 0 0 1-2-1.8L6.5 9Z" fill="#F59E0B" fillOpacity="0.28" stroke="#FCD34D" strokeWidth="1.7" />
          <path d="M5.5 9h17" stroke="#FEF3C7" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M9.5 15c1.5-1.2 3 1.2 4.5 0s3 1.2 4.5 0" stroke="#FDE68A" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M11 5.5c0-1 1-1.5 1-2.5M16 5.5c0-1 1-1.5 1-2.5" stroke="#FAF4E8" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'milk_tea':
      return (
        <svg {...common}>
          <path d="M6 10h12v7a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5v-7Z" fill="#D97706" fillOpacity="0.4" stroke="#FCD34D" strokeWidth="1.7" />
          <path d="M18 11.5h2.2a2.5 2.5 0 0 1 0 5H18" stroke="#FCD34D" strokeWidth="1.6" />
          <path d="M5 23.5h15" stroke="#FAF4E8" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M10 6.5c0-1 1-1.5 1-2.5M14 6.5c0-1 1-1.5 1-2.5" stroke="#FDE68A" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'pineapple_bun':
      return (
        <svg {...common}>
          <path d="M4.5 16c0-5.2 4.3-9 9.5-9s9.5 3.8 9.5 9H4.5Z" fill="#F59E0B" fillOpacity="0.45" stroke="#FCD34D" strokeWidth="1.7" />
          <rect x="6.5" y="16" width="15" height="3.2" rx="1" fill="#FEF08A" />
          <path d="M5.5 19.2h17v1.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-1.8Z" fill="#B45309" fillOpacity="0.55" stroke="#FCD34D" strokeWidth="1.4" />
          <path d="M10 9l5 6M15 8.5l4 5.5M18 9l-5 6" stroke="#FEF3C7" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      );
    case 'egg_tart':
      return (
        <svg {...common}>
          <path d="M4.5 14h19l-2.2 7.5a2 2 0 0 1-1.9 1.5H8.6a2 2 0 0 1-1.9-1.5L4.5 14Z" fill="#B45309" fillOpacity="0.5" stroke="#FCD34D" strokeWidth="1.6" />
          <ellipse cx="14" cy="13.5" rx="8.5" ry="3.5" fill="#FBBF24" stroke="#FEF08A" strokeWidth="1.5" />
        </svg>
      );
    case 'lemon_coke_vitasoy':
      return (
        <svg {...common}>
          <path d="M11.5 4h5v3.5l2.5 3.2V22a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2V10.7l2.5-3.2V4Z" fill="#38BDF8" fillOpacity="0.22" stroke="#7DD3FC" strokeWidth="1.7" />
          <rect x="10" y="13" width="8" height="5.5" rx="1" fill="#FCD34D" fillOpacity="0.85" />
        </svg>
      );
    case 'omamori':
      return (
        <svg {...common}>
          <path d="M9 7l5-2.5L19 7l1 15.5a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2L9 7Z" fill="#FBBF24" fillOpacity="0.28" stroke="#FCD34D" strokeWidth="1.7" />
          <path d="M14 4.5V2.5M10.5 10h7" stroke="#FEF3C7" strokeWidth="1.5" strokeLinecap="round" />
          <polygon points="14,12.5 15.2,15 18,15.3 15.9,17.2 16.5,19.8 14,18.4 11.5,19.8 12.1,17.2 10,15.3 12.8,15" fill="#FDE047" />
        </svg>
      );
    case 'karaoke_song':
      return (
        <svg {...common}>
          <circle cx="17.5" cy="9.5" r="4.2" fill="#A78BFA" fillOpacity="0.38" stroke="#FCD34D" strokeWidth="1.7" />
          <path d="M14.3 12.7 7.5 19.5a2 2 0 0 0 2.8 2.8l6.8-6.8" stroke="#FAF4E8" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M7 9.5V5.5l4-1v4" stroke="#FDE68A" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'retro_manga_pass':
    default:
      return (
        <svg {...common}>
          <rect x="4" y="7" width="20" height="14" rx="2.5" fill="#F59E0B" fillOpacity="0.25" stroke="#FCD34D" strokeWidth="1.7" />
          <path d="M11 7v14" stroke="#FCD34D" strokeWidth="1.4" strokeDasharray="2.5 2.5" />
          <path d="M14.5 11.5h6M14.5 15.5h4.5" stroke="#FEF3C7" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}

export function getCanteenDialogue(
  senpaiId: string,
  itemId: CanteenItemId,
  isUnrevealedMystery: boolean,
  isRepeatSameItem = false
): string {
  const item = CANTEEN_ITEMS.find(i => i.id === itemId);
  if (isUnrevealedMystery) {
    const itemName = item?.name ?? '宵夜';
    return `……（剪影默默接過${itemName}）未現身就請我食咁正嘅港味？多謝幫襯，快啲答啱一題見我真身啦！`;
  }
  const activeSet = CANTEEN_DIALOGUES[senpaiId];
  let baseLine: string;
  if (activeSet) {
    baseLine = activeSet[itemId];
  } else {
    const owner = MYSTERY_FALLBACK_OWNER[senpaiId] ?? 'senpai_gentle_yumi';
    const prefix = MYSTERY_PREFIX[senpaiId] ?? '';
    baseLine = `${prefix}${CANTEEN_DIALOGUES[owner][itemId]}`;
  }
  if (isRepeatSameItem && item) {
    return `又請我多一份${item.name}？${baseLine}`;
  }
  return baseLine;
}

interface SenpaiCanteenSheetProps {
  open: boolean;
  senpai: Senpai;
  isUnrevealedMystery: boolean;
  tickets: number;
  spent: number;
  affection?: number;
  lastPurchase?: CanteenPurchaseSnapshot | null;
  onBuy: (item: CanteenItem) => void;
  onOpenLetter: () => void;
  onClose: () => void;
}

export function SenpaiCanteenSheet({
  open,
  senpai,
  isUnrevealedMystery,
  tickets,
  spent,
  lastPurchase = null,
  onBuy,
  onOpenLetter,
  onClose,
}: SenpaiCanteenSheetProps) {
  // 預載小賣部所有表情立繪，確保連買換表情零閃爍
  useEffect(() => {
    if (!open) return;
    const moods: (SenpaiMood | 'DEFAULT')[] = [
      'DEFAULT',
      'HAPPY_SMILE',
      'AMAZED_COMBO',
      'TEASING_TRAP',
      'WORRIED_BREAK',
    ];
    for (const m of moods) {
      const img = new Image();
      img.src = spritePath(senpai, m);
    }
  }, [open, senpai]);

  if (!open) return null;

  const currentTitle = getUnlockedTitle(spent);
  const nextMilestone = getNextMilestone(spent);
  const progressPct = Math.min(100, Math.round((spent / EXAM_EVE_LETTER_THRESHOLD) * 100));
  const senpaiDisplayName = isUnrevealedMystery ? '神秘學姐' : senpai.name;
  const clauses = lastPurchase ? splitDialogueClauses(lastPurchase.line) : [];

  return (
    <div
      data-testid="canteen-backdrop"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B0910]/82"
      onClick={e => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="學姐小賣部"
        data-testid="canteen-sheet"
        onClick={e => e.stopPropagation()}
        className="sheet-enter safe-bottom-pad mx-auto flex max-h-[calc(100dvh-12px)] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border-t border-[#FCD34D]/35 bg-[#1A1622] px-4 pb-3 pt-2.5 text-[#FAF4E8] shadow-[0_-14px_36px_rgba(0,0,0,0.72)]"
      >
        {/* 頂部手把 */}
        <div className="mx-auto mb-2 h-1 w-10 shrink-0 rounded-full bg-white/25" />

        {/* 標題列 */}
        <div className="mb-2.5 flex shrink-0 items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="type-title font-black tracking-tight text-[#FAF4E8]">
                學姐小賣部
              </h2>
              <span
                key={`ticket-${tickets}-${lastPurchase?.seq ?? 0}`}
                data-testid="canteen-ticket-count"
                className={`type-label inline-flex items-center gap-1 rounded-full bg-[#FBBF24] px-2.5 py-0.5 font-black tabular-nums text-[#14121A] ${
                  lastPurchase ? 'canteen-value-pulse' : ''
                }`}
              >
                <IconTicket size={14} />
                <span>×{tickets}</span>
              </span>
            </div>
            <p className="type-meta mt-0.5 text-[#D6D0C6]">
              當值：{senpaiDisplayName} · 1 至 3 券兌換 · 連買即時換表情
            </p>
          </div>
          <button
            type="button"
            data-testid="canteen-close-btn"
            onClick={onClose}
            aria-label="關閉小賣部"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[#FAF4E8] active:scale-95"
          >
            <IconClose size={20} />
          </button>
        </div>

        {/* 圖像化對白卡（購買／送禮成功即顯示，連買即時換立繪表情＋對白＋物品飛入） */}
        {lastPurchase && (
          <section
            data-testid="canteen-dialogue-card"
            aria-live="polite"
            className="mb-2.5 flex shrink-0 items-stretch gap-2.5 rounded-2xl border border-[#FCD34D]/45 bg-[#14111E] p-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
          >
            {/* 左邊：學姐半身表情立繪（臉部零遮擋，由下方 12px 淡入上移 250ms ease-out） */}
            <div className="relative h-[112px] w-[88px] shrink-0 overflow-hidden rounded-xl border border-[#FCD34D]/45 bg-[#1E192B]">
              <img
                key={`${lastPurchase.seq}-${lastPurchase.spriteSrc}`}
                data-testid="canteen-dialogue-sprite"
                src={lastPurchase.spriteSrc}
                alt={`${senpaiDisplayName}（${lastPurchase.moodLabel}）`}
                className="canteen-sprite-enter h-full w-full object-cover"
                style={{ objectPosition: '50% 10%' }}
              />
            </div>

            {/* 右邊：物品圖示飛入＋價錢標籤＋好感度跳動＋指住角色嘅圓角對話氣泡（字級 ≥16px） */}
            <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  data-testid="canteen-dialogue-mood"
                  className="type-label rounded-full border border-[#FCD34D]/45 bg-[#FCD34D]/14 px-2 py-0.5 font-black text-[#FCD34D]"
                >
                  {senpaiDisplayName} · {lastPurchase.moodLabel}
                </span>

                <span
                  key={`item-${lastPurchase.seq}`}
                  data-testid="canteen-dialogue-item"
                  data-item-id={lastPurchase.item.id}
                  className="canteen-item-fly type-label inline-flex items-center gap-1 rounded-full border border-[#FCD34D]/40 bg-[#251F33] px-2 py-0.5 font-extrabold text-[#FAF4E8]"
                >
                  <CanteenItemIcon itemId={lastPurchase.item.id} size={18} />
                  <span className="truncate max-w-[92px]">{lastPurchase.item.name}</span>
                  <span
                    data-testid="canteen-dialogue-price"
                    className="rounded-md bg-[#FBBF24]/25 px-1.5 py-0.2 font-black tabular-nums text-[#FDE68A]"
                  >
                    {lastPurchase.item.cost}券
                  </span>
                </span>

                <span
                  key={`aff-${lastPurchase.seq}`}
                  data-testid="canteen-affection-pulse"
                  className="canteen-value-pulse type-label inline-flex items-center rounded-full border border-[#FCD34D]/60 bg-[#FBBF24]/20 px-2 py-0.5 font-black tabular-nums text-[#FEF08A]"
                >
                  +{lastPurchase.affectionDelta} ❤
                </span>
              </div>

              {/* 對話氣泡（圓角＋左側尾巴指住立繪，字級 ≥16px，逐句淡入總長 ≤540ms） */}
              <div
                key={`bubble-${lastPurchase.seq}`}
                data-testid="canteen-dialogue-bubble"
                className="canteen-bubble-enter relative rounded-2xl border border-[#FCD34D]/45 bg-[#241E33] px-3 py-2 text-[#FAF4E8]"
              >
                <span
                  aria-hidden="true"
                  className="absolute -left-[6px] top-4 h-3 w-3 rotate-45 border-b border-l border-[#FCD34D]/45 bg-[#241E33]"
                />
                <p
                  data-testid="canteen-dialogue-text"
                  className="relative z-[1] text-[16px] font-semibold leading-[1.45] text-[#FAF4E8]"
                >
                  {clauses.map((clause, idx) => (
                    <span
                      key={`${lastPurchase.seq}-c${idx}`}
                      className="canteen-clause-in"
                      style={{ animationDelay: `${idx * 140}ms` }}
                    >
                      {clause}
                    </span>
                  ))}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* 12 件貨：2 欄 Grid（每格 ≥64px 高，字級 ≥13px，高對比） */}
        <div
          data-testid="canteen-grid"
          className="grid min-h-0 flex-1 grid-cols-2 gap-2 overflow-y-auto pr-0.5"
        >
          {CANTEEN_ITEMS.map(item => {
            const canAfford = tickets >= item.cost;
            const tierStyle = CANTEEN_TIER_STYLE[item.tier];
            const isJustBought = lastPurchase?.item.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`canteen-item-${item.id}`}
                data-canteen-item="true"
                data-item-id={item.id}
                data-cost={item.cost}
                data-tier={item.tier}
                data-affordable={canAfford ? 'true' : 'false'}
                onClick={() => onBuy(item)}
                className={`flex min-h-[68px] flex-col justify-between rounded-2xl border px-2.5 py-2 text-left transition active:scale-[0.98] ${
                  isJustBought
                    ? 'border-[#FCD34D]/80 bg-[#2C243D]'
                    : canAfford
                      ? `border-white/18 bg-[#251F33] ${tierStyle.hoverClass}`
                      : 'border-white/10 bg-[#1F1A2A]'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <CanteenItemIcon itemId={item.id} size={20} />
                    <span className="type-body-compact truncate font-black text-[#FAF4E8]">
                      {item.name}
                    </span>
                  </span>
                  <span
                    data-testid={`canteen-price-${item.id}`}
                    className={`type-label shrink-0 rounded-lg border px-1.5 py-0.5 font-black tabular-nums ${
                      canAfford
                        ? tierStyle.pillClass
                        : 'border-white/15 bg-white/8 text-[#D6D0C6]'
                    }`}
                  >
                    {item.cost}券
                  </span>
                </div>
                <p className="type-label mt-1 text-[#D6D0C6]">{item.subtitle}</p>
              </button>
            );
          })}
        </div>

        {/* 溫書印仔簿（10 / 25 / 45 張累積） */}
        <div
          data-testid="stamp-book"
          className="mt-2 shrink-0 rounded-2xl border border-[#FCD34D]/30 bg-[#14121A] px-3 py-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="type-meta font-black text-[#FCD34D]">溫書印仔簿</span>
            <span
              data-testid="stamp-spent-count"
              className="type-label font-bold tabular-nums text-[#E2DDD5]"
            >
              累積 {spent}/{EXAM_EVE_LETTER_THRESHOLD} 張
              {currentTitle ? ` · ${currentTitle.title}` : ''}
            </span>
          </div>

          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FCD34D] transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {STAMP_MILESTONES.map(m => {
              const unlocked = spent >= m.threshold;
              const isLetterTier = m.threshold === EXAM_EVE_LETTER_THRESHOLD;
              return (
                <div
                  key={m.threshold}
                  data-testid={`stamp-tier-${m.threshold}`}
                  data-unlocked={unlocked ? 'true' : 'false'}
                  className={`flex flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 text-center ${
                    unlocked
                      ? 'border-[#FCD34D]/60 bg-[#FCD34D]/15 text-[#FAF4E8]'
                      : 'border-white/12 bg-white/[0.04] text-[#D6D0C6]'
                  }`}
                >
                  <span className="type-label inline-flex items-center gap-1 font-black tabular-nums">
                    {unlocked && <IconCheck size={13} className="text-[#6EE7B7]" />}
                    <span>{m.threshold} 張</span>
                  </span>
                  <span className="type-label mt-0.5 font-bold">{m.title}</span>
                  {isLetterTier && unlocked && (
                    <button
                      type="button"
                      data-testid="reopen-exam-letter-btn"
                      onClick={onOpenLetter}
                      className="type-label mt-1 min-h-[44px] w-full rounded-lg bg-[#FBBF24] px-2 font-black text-[#14121A] active:scale-95"
                    >
                      睇打氣信
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <p className="type-label mt-1.5 text-center text-[#D6D0C6]">
            {nextMilestone
              ? `再消費 ${nextMilestone.threshold - spent} 張解鎖「${nextMilestone.title}」`
              : '全部溫書印仔已集齊，祝你 DSE 旗開得勝'}
          </p>
        </div>
      </div>
    </div>
  );
}

interface CanteenEmojiPopProps {
  emoji: string;
  itemName: string;
  popKey: number;
}

/** 買完貨品後於畫面彈出送達提示 */
export function CanteenEmojiPop({ itemName, popKey }: CanteenEmojiPopProps) {
  return (
    <div
      key={popKey}
      data-testid="canteen-emoji-pop"
      aria-hidden="true"
      className="canteen-emoji-pop pointer-events-none absolute bottom-[84px] right-4 z-30 flex flex-col items-center"
    >
      <span className="type-body-compact rounded-full border border-[#FCD34D]/60 bg-[#14121A]/95 px-4 py-1.5 font-black text-[#FCD34D] shadow-xl">
        {itemName} 已送達
      </span>
    </div>
  );
}

interface ExamEveLetterModalProps {
  open: boolean;
  onClose: () => void;
}

/** 累積消費 45 張解鎖：「考前一夜」全屏溫馨打氣信（純文字卡片） */
export function ExamEveLetterModal({ open, onClose }: ExamEveLetterModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="考前一夜打氣信"
      data-testid="exam-eve-letter-modal"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B0910]/90 p-4"
      onClick={e => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="exam-paper sheet-enter relative max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl px-5 py-5 text-[#18161F]"
      >
        <div className="relative z-[1]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#18161F]/15 pb-3">
            <div>
              <p className="type-label font-black tracking-wider text-[#92400E]">
                5** 之魂 · 特別來信
              </p>
              <h2 className="type-title mt-0.5 font-black tracking-tight text-[#18161F]">
                考前一夜
              </h2>
            </div>
            <span className="type-label rounded-full border border-[#92400E]/40 bg-[#FEF3C7] px-3 py-1 font-black text-[#92400E]">
              {EXAM_EVE_LETTER_THRESHOLD} 張印仔達成
            </span>
          </div>

          <div className="type-reading mt-4 space-y-3 text-[#1F2937]">
            <p className="font-bold text-[#18161F]">致 熬過無數個深夜嘅你：</p>
            <p>
              行到呢一步，你喺小賣部買過嘅每一杯茶走、每一粒魚蛋、每一碗凌晨三點嘅杯麵，都見證住你冇放棄過自己。
            </p>
            <p>
              聽日入到考場，唔好再諗仲有邊課未溫完——深呼吸，睇清楚每一個關鍵字詞，將平日練熟嘅節奏慢慢寫出嚟就夠。
            </p>
            <p>
              Yumi 幫你準備好微笑，Chloe 幫你擋晒伏位，Kiki 幫你計好最佳節奏。今晚早啲熄燈瞓覺，聽日我哋考場見！
            </p>
            <p className="type-meta pt-1 text-right font-extrabold text-[#78350F]">
              —— 全體 DSE 學姐 上
            </p>
          </div>

          <button
            type="button"
            data-testid="exam-eve-letter-close"
            onClick={onClose}
            className="type-body mt-5 min-h-[48px] w-full rounded-xl bg-[#1A1622] px-4 py-2.5 font-black text-[#FCD34D] shadow active:scale-[0.98]"
          >
            收好信件，繼續加油
          </button>
        </div>
      </div>
    </div>
  );
}
