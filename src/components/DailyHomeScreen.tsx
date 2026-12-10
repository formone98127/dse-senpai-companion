import {
  isCloseupSprite,
  spriteObjectPosition,
  spritePath,
  type Senpai,
} from '../lib/gameData';
import type { DailyQuizPlan } from '../lib/seriousGame';

interface DailyHomeScreenProps {
  senpai: Senpai;
  level: number;
  affection: number;
  tickets: number;
  plan: DailyQuizPlan;
  canteenLine: string | null;
  onStartDailyQuiz: () => void;
  onOpenCanteen: () => void;
}

export default function DailyHomeScreen({
  senpai,
  level,
  affection,
  tickets,
  plan,
  canteenLine,
  onStartDailyQuiz,
  onOpenCanteen,
}: DailyHomeScreenProps) {
  const src = spritePath(senpai, 'DEFAULT');
  const pos = spriteObjectPosition(senpai.id, 'DEFAULT');
  const closeup = isCloseupSprite(senpai.id, 'DEFAULT');

  const composeDetail = (() => {
    if (plan.mode === 'pure_review') {
      return `全部基礎點已清 · ${plan.items.length} 題重溫混抽`;
    }
    const newCount = plan.items.filter(i => i.role === 'new').length;
    if (plan.dueReviewCount > 0) {
      return `${newCount} 題新概念 ＋ ${plan.dueReviewCount} 題到期重溫`;
    }
    if (plan.randomReviewCount > 0) {
      return `${newCount} 題新概念 ＋ ${plan.randomReviewCount} 題已學重溫`;
    }
    return `首個新概念 · ${newCount} 題輕鬆起手`;
  })();

  const greetingLine =
    canteenLine ??
    (plan.newPoint
      ? `今日同你清「${plan.newPoint.name}」，搭程車就搞掂～`
      : '全部基礎點都清晒啦！今日抽幾題重溫保持手感～');

  return (
    <div
      data-testid="daily-home-screen"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-[#FDF8F3]"
    >
      {/* 頂部精簡資訊列 */}
      <header className="flex h-12 shrink-0 items-center justify-between px-4">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-black tracking-tight text-gray-900">
            DSE 學姐口袋伴讀
          </span>
          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-500">
            Lv.{level} · {affection}♥
          </span>
        </div>
        <button
          type="button"
          data-testid="home-canteen-pill"
          onClick={onOpenCanteen}
          className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-800 shadow-2xs transition active:scale-95"
          title="打開學姐小賣部"
        >
          <span>🏪</span>
          <span>🎫×{tickets}</span>
        </button>
      </header>

      {/* 伴讀學姐立繪主舞台（彈性高度，確保 390x844 與 375x667 零捲動） */}
      <div className="relative mx-4 min-h-0 flex-1 overflow-hidden rounded-3xl border border-amber-200/70 shadow-sm"
        style={{ background: `linear-gradient(180deg, ${senpai.badgeBg ?? '#FEF3C7'} 0%, #FFFBF5 100%)` }}
      >
        {closeup ? (
          <>
            <img
              src={src}
              alt=""
              aria-hidden="true"
              className="sprite-closeup-bg"
              style={{ objectPosition: pos }}
            />
            <img
              src={src}
              alt={senpai.name}
              className="sprite-closeup-fg"
              style={{ objectPosition: pos }}
            />
          </>
        ) : (
          <img
            src={src}
            alt={senpai.name}
            className="sprite-img absolute inset-0 h-full w-full"
            style={{ objectPosition: pos }}
          />
        )}

        {/* 左上角進度小標籤 */}
        <div className="absolute left-3 top-3 z-10 flex items-center gap-1.5">
          <span className="rounded-full bg-white/90 px-2.5 py-1 text-[10.5px] font-extrabold text-gray-800 shadow-xs backdrop-blur-xs">
            <span style={{ color: senpai.themeColor ?? '#D97706' }}>{senpai.name}</span> 伴讀中
          </span>
          <span className="rounded-full bg-emerald-50/95 px-2.5 py-1 text-[10.5px] font-extrabold text-emerald-700 shadow-xs">
            已清 {plan.learnedCount}/{plan.totalPlayableCount}
          </span>
        </div>

        {/* 底部歡迎一句話氣泡 */}
        <div className="absolute inset-x-3 bottom-3 z-10 rounded-2xl border border-amber-200/60 bg-white/92 px-3.5 py-2 shadow-sm backdrop-blur-xs">
          <p className="line-clamp-2 text-xs font-semibold leading-snug text-gray-800">
            {greetingLine}
          </p>
        </div>
      </div>

      {/* 首頁唯一主掣區：「📚 今日抽問」＋一句副題 */}
      <section className="shrink-0 px-4 pb-3 pt-3">
        <div className="mb-2 flex items-center justify-between gap-2 px-1 text-[11px] font-bold text-gray-500">
          <span className="truncate">
            {plan.newPoint ? `📌 ${plan.newPoint.cacg} ${plan.newPoint.name}` : '✨ 全基礎點重溫模式'}
          </span>
          <span className="shrink-0 rounded-full bg-amber-100/90 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
            {composeDetail}
          </span>
        </div>

        <button
          type="button"
          data-testid="today-quiz-btn"
          onClick={onStartDailyQuiz}
          className="w-full rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 px-5 py-4 text-center text-white shadow-lg shadow-amber-500/25 transition active:scale-[0.98]"
        >
          <div className="text-xl font-black tracking-tight">📚 今日抽問</div>
          <div className="mt-0.5 text-xs font-semibold text-amber-50/95">
            搭車 3 分鐘，{senpai.name} 同你清一個概念
          </div>
        </button>
      </section>
    </div>
  );
}
