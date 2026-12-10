import type { Senpai } from '../lib/gameData';
import type { SenpaiMood } from '../lib/engine';

export type CanteenItemId = 'lemon_tea' | 'cup_noodle' | 'omamori';

export interface CanteenItem {
  id: CanteenItemId;
  emoji: string;
  name: string;
  cost: number;
  subtitle: string;
  mood: SenpaiMood;
}

export const CANTEEN_ITEMS: readonly CanteenItem[] = [
  {
    id: 'lemon_tea',
    emoji: '🍋',
    name: '凍檸茶',
    cost: 1,
    subtitle: '學姐即刻吐槽 · 篤檸檬提神',
    mood: 'TEASING_TRAP',
  },
  {
    id: 'cup_noodle',
    emoji: '🍜',
    name: '深夜杯麵',
    cost: 1,
    subtitle: '學姐陪你食宵夜 · 三分鐘回氣',
    mood: 'HAPPY_SMILE',
  },
  {
    id: 'omamori',
    emoji: '🧸',
    name: '5** 御守',
    cost: 1,
    subtitle: '學姐考場祝福 · 純粹精神加持',
    mood: 'AMAZED_COMBO',
  },
] as const;

export interface StampMilestone {
  threshold: number;
  title: string;
  icon: string;
  bonus?: string;
}

export const STAMP_MILESTONES: readonly StampMilestone[] = [
  { threshold: 5, title: '小賣部常客', icon: '🍋' },
  { threshold: 15, title: '深夜食家', icon: '🍜' },
  { threshold: 30, title: '5** 之魂', icon: '🧸', bonus: '考前一夜打氣信' },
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
 * 三位現役學姐 × 三件小賣部貨品 = 9 句專屬搞笑台詞（寫死於 component，純搞笑零數值影響）
 */
export const CANTEEN_DIALOGUES: Record<string, Record<CanteenItemId, string>> = {
  senpai_gentle_yumi: {
    lemon_tea:
      '溫溫下書突然買凍檸茶？你係個腦需要提神定個嘴痕呀哈哈～我幫你篤多兩下檸檬，飲啖就乖乖做返題啦！',
    cup_noodle:
      '三點幾仲食杯麵？好香喎…等我幫你睇住三分鐘，食完記住飲啖暖水先繼續，加油啦夜貓～',
    omamori:
      '呢個 5** 御守我已經幫你唸晒好運咒語啦！收貨啦，考場見，考完一定要笑住出嚟搵我慶祝呀！',
  },
  senpai_strict_chloe: {
    lemon_tea:
      '買嘢溫書？你識唔識溫書先呀…算啦，篤檸檬當發洩，飲完呢啖即刻同我望實下條題目！',
    cup_noodle:
      '三點幾仲食？唔準滴啲杯麵湯落張 Past Paper 度呀！…咳，湯幾香，加油啦夜貓。',
    omamori:
      '臨時抱佛腳買御守？哼，實力先係最靠譜…不過睇在你咁拼命，收貨啦，考場見！',
  },
  senpai_speed_kiki: {
    lemon_tea:
      '嘩凍檸茶！3 秒篤爆檸檬大法開始！飲完即刻醒神，準備用神速秒殺下一題啦喂～',
    cup_noodle:
      '三點幾仲食？唔好講笑我都肚餓啦！我幫你倒數三分鐘，一響即刻齊齊啜麵，加油啦夜貓！',
    omamori:
      '5** 御守到手！精神 Buff 上滿零壓力，當我陪你衝刺嘅幸運物——收貨啦，考場見！',
  },
};

/** 神秘／已現身新學姐嘅小賣部搞笑後備台詞（避免輪到新學姐時出現空白） */
const MYSTERY_CANTEEN_FALLBACK: Record<string, Record<CanteenItemId, string>> = {
  senpai_night_mina: {
    lemon_tea: '半夜飲凍檸茶唔怕瞓唔著？好啦，既然陪我熬夜，我就陪你凍多一杯。',
    cup_noodle: '三點幾仲食杯麵？呢股熱氣喺深夜特別治癒…慢慢食，加油啦夜貓。',
    omamori: '靜靜掛好喺筆袋啦。你每晚點起嘅燈都會有回報——收貨啦，考場見。',
  },
  senpai_visual_sora: {
    lemon_tea: '冰塊同檸檬片嘅構圖幾靚喎！打卡三秒就要收起手機溫書啦～',
    cup_noodle: '三點幾仲食？呢個熱氣蒸騰嘅畫面好有深夜劇 feel，食飽再戰，加油啦夜貓！',
    omamori: '呢個御守襯你個筆袋滿分！帶住最好嘅狀態入去——收貨啦，考場見！',
  },
  senpai_system_rachel: {
    lemon_tea: '根據統計，溫書飲凍檸茶係拖延症前兆…但我批准你休息兩分鐘。',
    cup_noodle: '三點幾補充碳水化合物？效率雖低但情緒價值極高，加油啦夜貓。',
    omamori: '雖然幸運值無法量化，但信心係必備參數——收貨啦，考場見。',
  },
  senpai_hype_tasha: {
    lemon_tea: 'Yo 凍檸茶乾杯！冰爽一擊打走瞌眼瞓，飲完即刻滿血復活！',
    cup_noodle: '三點幾仲食？戰士點可以餓住肚打仗！啜完呢杯繼續衝，加油啦夜貓！',
    omamori: '全宇宙最強 5** 氣場注入完畢！拎住佢衝入去——收貨啦，考場見！',
  },
  senpai_mind_vivi: {
    lemon_tea: '我早睇穿你其實想偷懶五分鐘…飲啖酸酸甜甜嘅凍檸茶，拉返專注力啦。',
    cup_noodle: '三點幾嘅杯麵香味，係每個考生共通嘅暗號呢…慢慢食，加油啦夜貓。',
    omamori: '深呼吸，把心安放喺呢個御守上面…收貨啦，考場見。',
  },
};

const UNREVEALED_MYSTERY_LINES: Record<CanteenItemId, string> = {
  lemon_tea: '……（剪影默默伸手接過凍檸茶）未現身都請我飲嘢？買嘢溫書你真識嘆，快啲答啱一題見我真身啦！',
  cup_noodle: '……（剪影後面傳來拆調味粉嘅聲）三點幾仲食？多謝你份宵夜，加油啦夜貓～',
  omamori: '……（剪影輕輕將御守放返你枱面）雖然仲未正式見面，但呢份祝福照送——收貨啦，考場見！',
};

export function getCanteenDialogue(
  senpaiId: string,
  itemId: CanteenItemId,
  isUnrevealedMystery: boolean
): string {
  if (isUnrevealedMystery) {
    return UNREVEALED_MYSTERY_LINES[itemId];
  }
  const activeSet = CANTEEN_DIALOGUES[senpaiId];
  if (activeSet) return activeSet[itemId];
  const mysterySet = MYSTERY_CANTEEN_FALLBACK[senpaiId];
  if (mysterySet) return mysterySet[itemId];
  return CANTEEN_DIALOGUES.senpai_gentle_yumi[itemId];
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
  const progressPct = Math.min(100, Math.round((spent / 30) * 100));
  const senpaiDisplayName = isUnrevealedMystery ? '❓ 神秘學姐' : senpai.name;

  return (
    <div
      data-testid="canteen-backdrop"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B0910]/72"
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
        className="sheet-enter mx-auto w-full max-w-md rounded-t-3xl border-t border-[#FFB85C]/35 bg-[#1A1622] px-4 pb-5 pt-3 text-[#FAF4E8] shadow-[0_-14px_36px_rgba(0,0,0,0.68)]"
      >
        {/* 頂部手把 */}
        <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/20" />

        {/* 標題列 */}
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black tracking-tight text-[#FAF4E8]">
                🏪 學姐小賣部
              </h2>
              <span
                data-testid="canteen-ticket-count"
                className="ticket-stub inline-flex items-center px-2 py-0.5 text-[10px] font-black leading-none tabular-nums"
              >
                <span className="[filter:drop-shadow(0_1px_1px_rgba(20,18,26,0.85))]">🎫</span>×{tickets}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[#F8F4EC]/65">
              當值：{senpaiDisplayName} · 純粹買嘢吹水放鬆，零數值影響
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

        {/* 三件貨（各 1 張券） */}
        <div className="space-y-2">
          {CANTEEN_ITEMS.map(item => {
            const canAfford = tickets >= item.cost;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`canteen-item-${item.id}`}
                data-affordable={canAfford ? 'true' : 'false'}
                onClick={() => onBuy(item)}
                className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition active:scale-[0.98] ${
                  canAfford
                    ? 'border-[#FFB85C]/30 bg-[#231D2E] hover:border-[#FFB85C]/65'
                    : 'border-white/10 bg-[#1F1A28]/65 opacity-75'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#14121A]/85 text-2xl shadow-inner"
                >
                  {item.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-black text-[#FAF4E8]">{item.name}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#F8F4EC]/65">{item.subtitle}</p>
                </div>
                <span
                  className={`shrink-0 rounded-xl px-2.5 py-1.5 text-xs font-black tabular-nums ${
                    canAfford
                      ? 'border border-[#FFB85C]/75 bg-[#14121A] text-[#FFD79A] shadow'
                      : 'border border-white/15 bg-white/5 text-[#F8F4EC]/55'
                  }`}
                >
                  🎫×{item.cost}
                </span>
              </button>
            );
          })}
        </div>

        {/* 溫書印仔簿 */}
        <div
          data-testid="stamp-book"
          className="mt-3 rounded-2xl border border-[#FFB85C]/25 bg-[#14121A]/85 px-3 py-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-[#FFB85C]">📒 溫書印仔簿</span>
            <span
              data-testid="stamp-spent-count"
              className="text-[11px] font-bold tabular-nums text-[#F8F4EC]/80"
            >
              累積消費 {spent} 張
              {currentTitle ? ` · ${currentTitle.title}` : ''}
            </span>
          </div>

          {/* 進度條 */}
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FFB85C] transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* 三個印仔門檻（5 / 15 / 30） */}
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {STAMP_MILESTONES.map(m => {
              const unlocked = spent >= m.threshold;
              const isLetterTier = m.threshold === 30;
              return (
                <div
                  key={m.threshold}
                  data-testid={`stamp-tier-${m.threshold}`}
                  data-unlocked={unlocked ? 'true' : 'false'}
                  className={`flex flex-col items-center rounded-xl border px-1.5 py-1.5 text-center ${
                    unlocked
                      ? 'border-[#FFB85C]/60 bg-[#FFB85C]/15 text-[#FAF4E8]'
                      : 'border-white/10 bg-white/[0.03] text-[#F8F4EC]/45'
                  }`}
                >
                  <span className="text-[10px] font-black tabular-nums">
                    {unlocked ? '✓ ' : ''}
                    {m.threshold} 張
                  </span>
                  <span className="mt-0.5 truncate text-[10px] font-bold leading-tight">
                    {m.title}
                  </span>
                  {isLetterTier && (
                    unlocked ? (
                      <button
                        type="button"
                        data-testid="reopen-exam-letter-btn"
                        onClick={onOpenLetter}
                        className="mt-1 rounded-full bg-[#FFB85C] px-1.5 py-0.5 text-[9px] font-black leading-none text-[#14121A] active:scale-[0.98]"
                      >
                        💌 睇打氣信
                      </button>
                    ) : (
                      <span className="mt-0.5 text-[9px] text-[#F8F4EC]/45">+ 考前一夜信</span>
                    )
                  )}
                </div>
              );
            })}
          </div>

          <p className="mt-1.5 text-center text-[10px] text-[#F8F4EC]/55">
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
      className="canteen-emoji-pop pointer-events-none absolute bottom-[74px] right-4 z-30 flex flex-col items-center"
    >
      <span className="text-[68px] leading-none drop-shadow-[0_10px_22px_rgba(0,0,0,0.72)]">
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

/** 累積消費 30 張解鎖：「考前一夜」全屏溫馨打氣信（純文字卡片） */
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
              30 張印仔達成
            </span>
          </div>

          <div className="mt-4 space-y-3 text-[13.5px] leading-relaxed text-[#292524]">
            <p className="font-bold text-[#18161F]">致 熬過無數個深夜嘅你：</p>
            <p>
              行到呢一步，你喺小賣部買過嘅每一杯凍檸茶、每一碗凌晨三點嘅杯麵，都見證住你冇放棄過自己。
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
