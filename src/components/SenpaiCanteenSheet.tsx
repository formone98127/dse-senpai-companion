import type { Senpai } from '../lib/gameData';
import type { SenpaiMood } from '../lib/engine';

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
    pillClass: 'border-rose-400/55 bg-rose-500/15 text-rose-200',
    hoverClass: 'hover:border-rose-400/65',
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

export function getCanteenDialogue(
  senpaiId: string,
  itemId: CanteenItemId,
  isUnrevealedMystery: boolean
): string {
  const item = CANTEEN_ITEMS.find(i => i.id === itemId);
  if (isUnrevealedMystery) {
    const itemName = item?.name ?? '宵夜';
    return `……（剪影默默接過${itemName}）未現身就請我食咁正嘅港味？多謝幫襯，快啲答啱一題見我真身啦！`;
  }
  const activeSet = CANTEEN_DIALOGUES[senpaiId];
  if (activeSet) return activeSet[itemId];
  const owner = MYSTERY_FALLBACK_OWNER[senpaiId] ?? 'senpai_gentle_yumi';
  const prefix = MYSTERY_PREFIX[senpaiId] ?? '';
  return `${prefix}${CANTEEN_DIALOGUES[owner][itemId]}`;
}

interface SenpaiCanteenSheetProps {
  open: boolean;
  senpai: Senpai;
  isUnrevealedMystery: boolean;
  tickets: number;
  spent: number;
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
  onBuy,
  onOpenLetter,
  onClose,
}: SenpaiCanteenSheetProps) {
  if (!open) return null;

  const currentTitle = getUnlockedTitle(spent);
  const nextMilestone = getNextMilestone(spent);
  const progressPct = Math.min(100, Math.round((spent / EXAM_EVE_LETTER_THRESHOLD) * 100));
  const senpaiDisplayName = isUnrevealedMystery ? '❓ 神秘學姐' : senpai.name;

  return (
    <div
      data-testid="canteen-backdrop"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B0910]/76"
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
        className="sheet-enter mx-auto flex max-h-[calc(100dvh-16px)] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border-t border-[#FFB85C]/35 bg-[#1A1622] px-3 pb-3 pt-2.5 text-[#FAF4E8] shadow-[0_-14px_36px_rgba(0,0,0,0.72)]"
      >
        {/* 頂部手把 */}
        <div className="mx-auto mb-2 h-1 w-10 shrink-0 rounded-full bg-white/20" />

        {/* 標題列 */}
        <div className="mb-2 flex shrink-0 items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-black tracking-tight text-[#FAF4E8]">
                🏪 學姐小賣部
              </h2>
              <span
                data-testid="canteen-ticket-count"
                className="ticket-stub inline-flex items-center px-2 py-0.5 text-[10px] font-black leading-none tabular-nums"
              >
                <span className="[filter:drop-shadow(0_1px_1px_rgba(20,18,26,0.85))]">🎫</span>×{tickets}
              </span>
              <span className="rounded-full border border-[#FFB85C]/30 bg-[#FFB85C]/12 px-1.5 py-0.5 text-[9px] font-bold text-[#FFD79A]">
                12 款港味
              </span>
            </div>
            <p className="mt-0.5 text-[10.5px] text-[#F8F4EC]/65">
              當值：{senpaiDisplayName} · 平 1 券 / 中 2 券 / 貴 3 券 · 零數值影響
            </p>
          </div>
          <button
            type="button"
            data-testid="canteen-close-btn"
            onClick={onClose}
            aria-label="關閉小賣部"
            className="shrink-0 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-bold text-[#F8F4EC]/75 active:scale-[0.98]"
          >
            ✕
          </button>
        </div>

        {/* 12 件貨：2 欄 Grid */}
        <div
          data-testid="canteen-grid"
          className="grid min-h-0 flex-1 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5"
        >
          {CANTEEN_ITEMS.map(item => {
            const canAfford = tickets >= item.cost;
            const tierStyle = CANTEEN_TIER_STYLE[item.tier];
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
                className={`flex flex-col justify-between rounded-xl border px-2 py-1.5 text-left transition active:scale-[0.98] ${
                  canAfford
                    ? `border-white/15 bg-[#231D2E] ${tierStyle.hoverClass}`
                    : 'border-white/8 bg-[#1E1928]/65 opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#14121A]/85 text-sm leading-none"
                    >
                      {item.emoji}
                    </span>
                    <span className="truncate text-[11.5px] font-black leading-tight text-[#FAF4E8]">
                      {item.name}
                    </span>
                  </div>
                  <span
                    data-testid={`canteen-price-${item.id}`}
                    className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9.5px] font-black leading-none tabular-nums ${
                      canAfford
                        ? tierStyle.pillClass
                        : 'border-white/12 bg-white/5 text-[#F8F4EC]/50'
                    }`}
                  >
                    {item.cost}券
                  </span>
                </div>
                <p className="mt-1 truncate text-[9.5px] leading-tight text-[#F8F4EC]/60">
                  {item.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {/* 溫書印仔簿（10 / 25 / 45 張累積） */}
        <div
          data-testid="stamp-book"
          className="mt-2 shrink-0 rounded-2xl border border-[#FFB85C]/25 bg-[#14121A]/85 px-2.5 py-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black text-[#FFB85C]">📒 溫書印仔簿</span>
            <span
              data-testid="stamp-spent-count"
              className="text-[10.5px] font-bold tabular-nums text-[#F8F4EC]/80"
            >
              累積消費 {spent}/{EXAM_EVE_LETTER_THRESHOLD} 張
              {currentTitle ? ` · ${currentTitle.title}` : ''}
            </span>
          </div>

          {/* 進度條 */}
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FFB85C] transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* 三個印仔門檻（10 / 25 / 45） */}
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {STAMP_MILESTONES.map(m => {
              const unlocked = spent >= m.threshold;
              const isLetterTier = m.threshold === EXAM_EVE_LETTER_THRESHOLD;
              return (
                <div
                  key={m.threshold}
                  data-testid={`stamp-tier-${m.threshold}`}
                  data-unlocked={unlocked ? 'true' : 'false'}
                  className={`flex flex-col items-center rounded-xl border px-1.5 py-1 text-center ${
                    unlocked
                      ? 'border-[#FFB85C]/60 bg-[#FFB85C]/15 text-[#FAF4E8]'
                      : 'border-white/10 bg-white/[0.03] text-[#F8F4EC]/45'
                  }`}
                >
                  <span className="text-[10px] font-black tabular-nums">
                    {unlocked ? '✓ ' : ''}
                    {m.threshold} 張
                  </span>
                  <span className="mt-0.5 truncate text-[9.5px] font-bold leading-tight">
                    {m.title}
                  </span>
                  {isLetterTier && (
                    unlocked ? (
                      <button
                        type="button"
                        data-testid="reopen-exam-letter-btn"
                        onClick={onOpenLetter}
                        className="mt-0.5 rounded-full bg-[#FFB85C] px-1.5 py-0.5 text-[8.5px] font-black leading-none text-[#14121A] active:scale-[0.98]"
                      >
                        💌 睇打氣信
                      </button>
                    ) : (
                      <span className="mt-0.5 text-[8.5px] text-[#F8F4EC]/45">+ 考前一夜信</span>
                    )
                  )}
                </div>
              );
            })}
          </div>

          <p className="mt-1 text-center text-[9.5px] text-[#F8F4EC]/55">
            {nextMilestone
              ? `再消費 ${nextMilestone.threshold - spent} 張解鎖稱號「${nextMilestone.title}」`
              : '🎉 全部溫書印仔已集齊！祝你 DSE 旗開得勝！'}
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

/** 買完貨品後於畫面彈出該件貨嘅 emoji 大圖短暫顯示（純 CSS/emoji，唔使新圖） */
export function CanteenEmojiPop({ emoji, itemName, popKey }: CanteenEmojiPopProps) {
  return (
    <div
      key={popKey}
      data-testid="canteen-emoji-pop"
      aria-hidden="true"
      className="canteen-emoji-pop pointer-events-none absolute bottom-[78px] right-4 z-30 flex flex-col items-center"
    >
      <span className="text-[64px] leading-none drop-shadow-[0_10px_22px_rgba(0,0,0,0.72)]">
        {emoji}
      </span>
      <span className="mt-1 rounded-full border border-[#FFB85C]/60 bg-[#14121A]/92 px-2.5 py-0.5 text-[11px] font-black tracking-wide text-[#FFD79A] shadow-lg">
        {itemName} 送達！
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
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B0910]/90 p-5"
      onClick={e => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="exam-paper sheet-enter relative w-full max-w-sm rounded-2xl px-6 py-6 text-[#18161F]"
      >
        <div className="relative z-[1]">
          <div className="flex items-center justify-between border-b border-[#18161F]/15 pb-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#92400E]">
                5** 之魂 · 特別來信
              </p>
              <h2 className="mt-0.5 text-lg font-black tracking-tight text-[#18161F]">
                💌 考前一夜
              </h2>
            </div>
            <span className="rounded-full border border-[#D97706]/40 bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-black text-[#92400E]">
              {EXAM_EVE_LETTER_THRESHOLD} 張印仔達成
            </span>
          </div>

          <div className="mt-4 space-y-3 text-[13.5px] leading-relaxed text-[#292524]">
            <p className="font-bold text-[#18161F]">致 熬過無數個深夜嘅你：</p>
            <p>
              行到呢一步，你喺小賣部買過嘅每一杯茶走、每一粒魚蛋、每一碗凌晨三點嘅杯麵，都見證住你冇放棄過自己。
            </p>
            <p>
              聽日入到考場，唔好再諗仲有邊課未溫完——深呼吸，睇清楚每一個正負號，將平日練熟嘅節奏慢慢寫出嚟就夠。
            </p>
            <p>
              Yumi 幫你準備好微笑，Chloe 幫你擋晒伏位，Kiki 幫你計好最佳節奏。今晚早啲熄燈瞓覺，聽日我哋考場見！
            </p>
            <p className="pt-1 text-right text-xs font-extrabold text-[#78350F]">
              —— 全體 DSE 學姐 上
            </p>
          </div>

          <button
            type="button"
            data-testid="exam-eve-letter-close"
            onClick={onClose}
            className="mt-5 w-full rounded-xl bg-[#1A1622] py-2.5 text-xs font-black text-[#FFB85C] shadow active:scale-[0.98]"
          >
            收好信件，繼續加油 ✨
          </button>
        </div>
      </div>
    </div>
  );
}
