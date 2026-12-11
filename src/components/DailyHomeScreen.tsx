import {
  isCloseupSprite,
  spriteObjectPosition,
  spritePath,
  type Senpai,
} from '../lib/gameData';
import {
  ALL_TIERS,
  TIER_CONFIGS,
  getTierProgressInfo,
  type DifficultyTier,
  type TierLadderState,
} from '../lib/tierLadder';

interface DailyHomeScreenProps {
  senpai: Senpai;
  level: number;
  affection: number;
  tickets: number;
  tierState: TierLadderState;
  canteenLine: string | null;
  onStartTierRound: (tier?: DifficultyTier) => void;
  onSelectTier: (tier: DifficultyTier) => void;
  onOpenCanteen: () => void;
}

export default function DailyHomeScreen({
  senpai,
  level,
  affection,
  tickets,
  tierState,
  canteenLine,
  onStartTierRound,
  onSelectTier,
  onOpenCanteen,
}: DailyHomeScreenProps) {
  const src = spritePath(senpai, 'DEFAULT');
  const pos = spriteObjectPosition(senpai.id, 'DEFAULT');
  const closeup = isCloseupSprite(senpai.id, 'DEFAULT');

  const currentInfo = getTierProgressInfo(tierState, tierState.currentTier);
  const { config, accuracy, phase, progressDone, progressGoal, progressPct } = currentInfo;

  const greetingLine = (() => {
    if (canteenLine) return canteenLine;
    if (tierState.totalCompleted === 0) {
      return `先做 3 題超簡單 L0 熱身搵手感！輕鬆全對即拎你第一張私藏相～`;
    }
    if (phase === 'boss_ready') {
      return `${config.shortName} 命中率達標啦！過埋呢場 4 題小 Boss 即刻進階！`;
    }
    if (phase === 'variant_drill') {
      return `唔使急，我哋喺 ${config.shortName} 做多組變式題打穩底先，絕唔硬推深題！`;
    }
    if (phase === 'cleared') {
      return `${config.shortName} 已經過關！想重溫定直接衝下一級都由你揀～`;
    }
    return `而家喺 ${config.shortName}（${progressDone}/${progressGoal}），每答完 3 題都有學姐獎勵！`;
  })();

  const accuracyBadgeText =
    accuracy.count > 0
      ? `近 ${accuracy.count}/${accuracy.windowSize} 題命中 ${accuracy.pct}%（門檻 ${accuracy.thresholdPct}%）`
      : `解鎖門檻：近 ${accuracy.windowSize} 題命中 ≥ ${accuracy.thresholdPct}%`;

  return (
    <div
      data-testid="daily-home-screen"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-[#FDF8F3]"
    >
      {/* 頂部精簡資訊列 */}
      <header className="flex h-11 shrink-0 items-center justify-between px-4">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-black tracking-tight text-gray-900">
            DSE 中文科美女伴讀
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

      {/* 五級漸進階梯條（L0 → L4，清晰顯示已通關／目前／未解鎖，不傾倒全部題目） */}
      <div className="shrink-0 px-4 pb-2">
        <div
          data-testid="tier-ladder-bar"
          className="grid grid-cols-5 gap-1 rounded-2xl border border-amber-200/80 bg-white/95 p-1 shadow-2xs"
        >
          {ALL_TIERS.map(t => {
            const c = TIER_CONFIGS[t];
            const rec = tierState.records[t];
            const locked = t > tierState.highestUnlockedTier;
            const active = t === tierState.currentTier;
            const cleared = rec.bossCleared;
            return (
              <button
                key={t}
                type="button"
                data-testid={`tier-pill-${t}`}
                disabled={locked}
                onClick={() => onSelectTier(t)}
                className={`flex flex-col items-center rounded-xl px-1 py-1 text-center transition ${
                  active
                    ? 'bg-gradient-to-b from-amber-500 to-orange-500 text-white shadow-xs'
                    : locked
                      ? 'cursor-not-allowed bg-gray-100/80 text-gray-400'
                      : cleared
                        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'bg-amber-50/70 text-amber-800 hover:bg-amber-100'
                }`}
              >
                <span className="text-[10px] font-black leading-none">
                  {locked ? '🔒' : cleared ? '✓' : c.badge} {c.code}
                </span>
                <span className="mt-0.5 truncate text-[9px] font-bold leading-none opacity-90">
                  {c.shortName.replace(/^L\d\s*/, '')}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 伴讀學姐立繪主舞台 */}
      <div
        className="relative mx-4 min-h-0 flex-1 overflow-hidden rounded-3xl border border-amber-200/70 shadow-sm"
        style={{
          background: `linear-gradient(180deg, ${senpai.badgeBg ?? '#FEF3C7'} 0%, #FFFBF5 100%)`,
        }}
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

        {/* 左上角當前級別與進度標籤 */}
        <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-white/92 px-2.5 py-1 text-[10.5px] font-extrabold text-gray-800 shadow-xs backdrop-blur-xs">
            <span style={{ color: senpai.themeColor ?? '#D97706' }}>{senpai.name}</span> 伴讀中
          </span>
          <span
            data-testid="home-current-tier-badge"
            className="rounded-full bg-amber-500/95 px-2.5 py-1 text-[10.5px] font-black text-white shadow-xs"
          >
            {config.badge} {config.shortName} · {progressDone}/{progressGoal}
          </span>
        </div>

        {/* 底部歡迎一句話氣泡 */}
        <div className="absolute inset-x-3 bottom-3 z-10 rounded-2xl border border-amber-200/60 bg-white/92 px-3.5 py-2 shadow-sm backdrop-blur-xs">
          <p className="line-clamp-2 text-xs font-semibold leading-snug text-gray-800">
            {greetingLine}
          </p>
        </div>
      </div>

      {/* 當前級別進度卡 ＋ 下一級解鎖條件 ＋ 單一聚焦開始掣 */}
      <section className="shrink-0 px-4 pb-3 pt-2.5">
        <div
          data-testid="tier-progress-card"
          className="mb-2.5 rounded-2xl border border-amber-200/80 bg-white px-3 py-2 shadow-2xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-gray-900">
              {config.badge} {config.code} {config.name}
            </span>
            <span
              data-testid="tier-progress-fraction"
              className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-black tabular-nums text-amber-900"
            >
              本級進度 {progressDone}/{progressGoal}
            </span>
          </div>

          {/* 10 格進度條（前 6 題普通＋後 4 題小 Boss） */}
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-amber-100">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                phase === 'cleared'
                  ? 'bg-emerald-500'
                  : phase === 'boss_ready'
                    ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                    : 'bg-gradient-to-r from-amber-400 to-orange-500'
              }`}
              style={{ width: `${Math.max(progressDone > 0 ? 8 : 0, progressPct)}%` }}
            />
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px]">
            <span
              data-testid="tier-accuracy-badge"
              className={`font-bold ${
                accuracy.meetsThreshold ? 'text-emerald-700' : 'text-amber-800'
              }`}
            >
              🎯 {accuracyBadgeText}
            </span>
            <span className="shrink-0 font-bold text-gray-400">
              每 3 題獎勵
            </span>
          </div>

          <p
            data-testid="tier-unlock-condition"
            className="mt-1 rounded-lg bg-[#FDF8F3] px-2 py-1 text-[10.5px] font-semibold leading-snug text-gray-700"
          >
            🔓 {currentInfo.unlockConditionText}
          </p>
        </div>

        <button
          type="button"
          data-testid="today-quiz-btn"
          onClick={() => onStartTierRound(tierState.currentTier)}
          className={`w-full rounded-2xl px-5 py-3.5 text-center text-white shadow-lg transition active:scale-[0.98] ${
            phase === 'boss_ready'
              ? 'bg-gradient-to-r from-rose-500 via-amber-500 to-rose-500 shadow-rose-500/25'
              : 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 shadow-amber-500/25'
          }`}
        >
          <div className="text-lg font-black tracking-tight">{currentInfo.ctaLabel}</div>
          <div className="mt-0.5 text-[11.5px] font-semibold text-amber-50/95">
            {currentInfo.ctaSubLabel}
          </div>
        </button>
      </section>
    </div>
  );
}
