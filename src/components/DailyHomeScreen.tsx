import { useState } from 'react';
import {
  isCloseupSprite,
  spriteObjectPosition,
  spritePath,
  type Senpai,
} from '../lib/gameData';
import {
  ALL_TIERS,
  NORMAL_ROUND_SIZE,
  TIER_ALT_UNLOCK_CORRECT,
  TIER_CONFIGS,
  getTierProgressInfo,
  type DifficultyTier,
  type TierLadderState,
} from '../lib/tierLadder';
import {
  PHOTO_PITY_LIMIT,
  getPhotoProgressPct,
} from '../lib/seriousGame';
import {
  IconCheck,
  IconClose,
  IconHeart,
  IconInfo,
  IconLock,
  IconShop,
  IconTicket,
  senpaiAccentOnDark,
  stripUiEmoji,
} from './uiIcons';

interface DailyHomeScreenProps {
  senpai: Senpai;
  level: number;
  affection: number;
  tickets: number;
  photoProgress: number;
  photoPityCount: number;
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
  photoProgress,
  photoPityCount,
  tierState,
  canteenLine,
  onStartTierRound,
  onSelectTier,
  onOpenCanteen,
}: DailyHomeScreenProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  const src = spritePath(senpai, 'DEFAULT');
  const pos = spriteObjectPosition(senpai.id, 'DEFAULT');
  const closeup = isCloseupSprite(senpai.id, 'DEFAULT');

  const currentInfo = getTierProgressInfo(tierState, tierState.currentTier);
  const { config, accuracy, phase, progressDone, progressGoal, progressPct, nextTierConfig } =
    currentInfo;
  const accentDark = senpaiAccentOnDark(senpai.id);

  // 短句氣泡（≤2 行，砍去贅字，保留數字與動作）
  const greetingLine = (() => {
    if (canteenLine) return stripUiEmoji(canteenLine);
    if (tierState.totalCompleted === 0) {
      return `先做 ${NORMAL_ROUND_SIZE} 題熱身搵手感，全對即拎第一張私藏相！`;
    }
    if (phase === 'boss_ready') {
      return `${config.shortName} 命中達標！過埋 ${config.bossSize} 題小關卡即升級！`;
    }
    if (phase === 'variant_drill') {
      return `先喺 ${config.shortName} 做多組變式打穩底，穩陣先升級！`;
    }
    if (phase === 'cleared') {
      return `${config.shortName} 已通關！重溫定衝下一級由你揀～`;
    }
    return `${config.shortName}（${progressDone}/${progressGoal}），每答 3 題都有獎勵！`;
  })();

  const tierTitle = config.shortName.replace(/^L\d\s*/, '');

  const photoBarPct = getPhotoProgressPct(photoProgress, photoPityCount);

  const accuracySummary =
    accuracy.count > 0
      ? `命中 ${accuracy.pct}%（門檻 ${accuracy.thresholdPct}%）`
      : `近 ${accuracy.windowSize} 題 ≥ ${accuracy.thresholdPct}%`;

  const unlockShort = (() => {
    if (phase === 'boss_ready') {
      return nextTierConfig ? `過小關卡解鎖 ${nextTierConfig.code}` : '挑戰終極小關卡';
    }
    if (phase === 'cleared') {
      return nextTierConfig ? `已解鎖 ${nextTierConfig.code}` : '全五級通關';
    }
    return `或答對 ${TIER_ALT_UNLOCK_CORRECT} 題解鎖（${accuracy.totalCorrect}/${TIER_ALT_UNLOCK_CORRECT}）`;
  })();

  const primaryCta = (() => {
    if (phase === 'boss_ready') {
      return `挑戰 ${config.code} 小關卡（${config.bossSize} 題）`;
    }
    if (phase === 'variant_drill') {
      return `${config.code} 變式鞏固（${NORMAL_ROUND_SIZE} 題）`;
    }
    if (phase === 'cleared') {
      return `重溫 ${config.shortName}（${NORMAL_ROUND_SIZE} 題）`;
    }
    if (currentInfo.record.normalAnswered === 0 && tierState.currentTier === 0) {
      return `開始 ${config.shortName}（${NORMAL_ROUND_SIZE} 題）`;
    }
    return `繼續 ${config.shortName}（${NORMAL_ROUND_SIZE} 題）`;
  })();

  return (
    <div
      data-testid="daily-home-screen"
      className="relative flex h-full min-h-0 flex-col overflow-hidden bg-[#14121A] text-[#FAF4E8]"
    >
      {/* 第 0 層：學姐滿版立繪背景層（永遠霸佔全屏，自動裁切保留上半身與五官） */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        {closeup ? (
          <>
            <div aria-hidden="true" className="sprite-closeup-night-bg" />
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
        <div aria-hidden="true" className="stage-warm-lamp absolute inset-0" />
        <div aria-hidden="true" className="stage-fullbleed-scrim absolute inset-0" />
      </div>

      {/* 第 1 層：合併頂部 HUD 狀態列（高度 48px ≤ 48px，等級＋愛心＋關卡＋小賣部獎券） */}
      <header className="senpai-hud-bar safe-top-pad relative z-20 flex h-12 shrink-0 items-center justify-between gap-2 px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="type-meta shrink-0 font-black tabular-nums text-[#FAF4E8]">
            {`Lv.${level}`}
          </span>
          <span className="type-meta inline-flex shrink-0 items-center gap-1 font-extrabold tabular-nums text-[#FDA4AF]">
            <IconHeart size={14} className="text-[#FB7185]" />
            <span>{String(affection)}</span>
          </span>
          <span
            data-testid="home-current-tier-badge"
            className="type-label shrink-0 rounded-full border border-[#FCD34D]/40 bg-[#FCD34D]/15 px-2.5 py-0.5 font-extrabold tabular-nums text-[#FCD34D]"
          >
            {`${config.code} · ${progressDone}/${progressGoal}`}
          </span>
        </div>

        <button
          type="button"
          data-testid="home-canteen-pill"
          onClick={onOpenCanteen}
          aria-label="打開學姐小賣部"
          className="type-meta inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#FCD34D]/45 bg-[#241E30]/90 px-3 font-black tabular-nums text-[#FCD34D] transition active:scale-95"
        >
          <IconShop size={15} />
          <IconTicket size={15} />
          <span>{`×${tickets}`}</span>
        </button>
      </header>

      {/* 第 2 層：角色標籤＋詳情抽屜入口（分居左右上角，中間留白完全露出學姐面部） */}
      <div className="relative z-10 flex shrink-0 items-center justify-between px-3 pt-2">
        <span className="type-label inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#12101A]/82 px-3 py-1 font-extrabold text-[#FAF4E8] backdrop-blur-md">
          <span style={{ color: accentDark }}>{senpai.name}</span>
          <span className="text-[#E2DDD5]">伴讀中</span>
        </span>

        <button
          type="button"
          data-testid="tier-details-btn"
          onClick={() => setDetailsOpen(true)}
          aria-label="查看五級進度與解鎖詳情"
          className="type-label inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full border border-white/18 bg-[#12101A]/82 px-3 font-bold text-[#FAF4E8] backdrop-blur-md transition active:scale-95"
        >
          <IconInfo size={15} className="text-[#FCD34D]" />
          <span>詳情</span>
        </button>
      </div>

      {/* 開放立繪視窗：確保學姐面部完整無遮擋 */}
      <div className="min-h-[120px] flex-1" aria-hidden="true" />

      {/* 第 3 層：對話氣泡 + 底部半透明深色內容面板 */}
      <div className="relative z-10 flex shrink-0 flex-col gap-2 px-3 pb-3">
        {/* 對話氣泡（貼近學姐肩位，16px 起流體正文） */}
        <div
          data-testid="home-greeting-bubble"
          className="senpai-dialogue-bubble rounded-2xl px-4 py-2.5"
        >
          <p className="type-body font-semibold text-[#FAF4E8]">{greetingLine}</p>
        </div>

        {/* 半透明深色內容面板（階梯選擇＋進度＋主行動按鈕） */}
        <section
          data-testid="tier-progress-card"
          className="senpai-glass-panel flex flex-col gap-2.5 rounded-3xl px-4 py-3.5"
        >
          {/* 五級階梯快速切換（每粒 ≥ 44×44px，字級 ≥ 13px） */}
          <div data-testid="tier-ladder-bar" className="grid grid-cols-5 gap-1.5">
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
                  aria-label={`${c.shortName}${locked ? '（未解鎖）' : cleared ? '（已通關）' : ''}`}
                  className={`type-label flex min-h-[44px] items-center justify-center gap-1 rounded-xl px-1 font-black transition active:scale-95 ${
                    active
                      ? 'bg-[#FBBF24] text-[#14121A] shadow-sm'
                      : locked
                        ? 'cursor-not-allowed border border-white/10 bg-[#1B1826]/85 text-[#C4BEB4]'
                        : cleared
                          ? 'border border-emerald-400/50 bg-[#065F46]/85 text-[#ECFDF5]'
                          : 'border border-white/15 bg-[#2A2438]/90 text-[#FAF4E8]'
                  }`}
                >
                  {locked ? (
                    <IconLock size={12} />
                  ) : cleared ? (
                    <IconCheck size={13} />
                  ) : null}
                  <span>{c.code}</span>
                </button>
              );
            })}
          </div>

          {/* 進度條與精簡門檻 */}
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="type-body-compact font-black text-[#FAF4E8]">
                {`${config.code} ${tierTitle}`}
              </span>
              <span
                data-testid="tier-progress-fraction"
                className="type-meta shrink-0 font-black tabular-nums text-[#FCD34D]"
              >
                {`進度 ${progressDone}/${progressGoal}`}
              </span>
            </div>

            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  phase === 'cleared'
                    ? 'bg-emerald-400'
                    : phase === 'boss_ready'
                      ? 'bg-gradient-to-r from-[#F59E0B] to-[#FB7185]'
                      : 'bg-gradient-to-r from-[#FBBF24] to-[#F59E0B]'
                }`}
                style={{ width: `${Math.max(progressDone > 0 ? 8 : 0, progressPct)}%` }}
              />
            </div>

            <div className="type-meta mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-semibold">
              <span
                data-testid="tier-accuracy-badge"
                className={accuracy.meetsThreshold ? 'text-[#6EE7B7]' : 'text-[#FDE68A]'}
              >
                {accuracySummary}
              </span>
              <span data-testid="tier-unlock-condition" className="text-[#E2DDD5]">
                {unlockShort}
              </span>
            </div>

            {/* 常駐寫真進度條：每題都累積，答錯照有推進，滿 5 題保底必得 1 張 */}
            <div
              data-testid="home-photo-progress"
              className="mt-2 rounded-xl border border-[#FCD34D]/28 bg-[#14111E]/80 px-2.5 py-1.5"
            >
              <div className="type-label flex items-center justify-between gap-2 font-bold">
                <span data-testid="home-photo-progress-label" className="text-[#FEF08A]">
                  {`距離下一張圖：${photoPityCount} / ${PHOTO_PITY_LIMIT} 題`}
                </span>
                <span className="tabular-nums text-[#D6D0C6]">
                  答啱 +1 · 答錯 +0.35
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="距離下一張圖進度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={photoBarPct}
                data-testid="home-photo-progress-bar"
                data-progress={photoProgress}
                data-pity-count={photoPityCount}
                className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FDE047] transition-[width] duration-300"
                  style={{ width: `${photoBarPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* 單一高對比主行動按鈕 */}
          <button
            type="button"
            data-testid="today-quiz-btn"
            onClick={() => onStartTierRound(tierState.currentTier)}
            className={`type-body min-h-[52px] w-full rounded-2xl px-4 py-3 text-center font-black tracking-tight shadow-lg transition active:scale-[0.98] ${
              phase === 'boss_ready'
                ? 'bg-gradient-to-r from-[#BE123C] via-[#9F1239] to-[#BE123C] text-white'
                : 'bg-gradient-to-r from-[#FBBF24] via-[#F59E0B] to-[#FBBF24] text-[#14121A]'
            }`}
          >
            {primaryCta}
          </button>
        </section>
      </div>

      {/* 關卡進度與解鎖詳情抽屜（收納完整說明與全部五級規則） */}
      {detailsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="關卡進度與解鎖詳情"
          data-testid="tier-details-drawer"
          onClick={() => setDetailsOpen(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B0910]/80"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="sheet-enter safe-bottom-pad flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border-t border-[#FCD34D]/35 bg-[#1A1624] px-4 pb-5 pt-3 text-[#FAF4E8] shadow-2xl"
          >
            <div className="mx-auto mb-2.5 h-1 w-10 shrink-0 rounded-full bg-white/25" />

            <div className="flex shrink-0 items-center justify-between gap-2 pb-2">
              <h2 className="type-title font-black text-[#FAF4E8]">關卡進度與解鎖規則</h2>
              <button
                type="button"
                data-testid="tier-details-close"
                aria-label="關閉詳情"
                onClick={() => setDetailsOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[#FAF4E8] active:scale-95"
              >
                <IconClose size={20} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pt-1">
              {/* 當前進度大數字總覽 */}
              <div className="flex items-center justify-between rounded-2xl border border-[#FCD34D]/30 bg-[#241E32] px-4 py-3">
                <div>
                  <div className="type-meta font-bold text-[#FCD34D]">
                    {config.code} {config.name}
                  </div>
                  <div className="type-meta mt-1 text-[#E2DDD5]">
                    {stripUiEmoji(currentInfo.unlockConditionText)}
                  </div>
                </div>
                <div className="shrink-0 pl-3 text-right">
                  <div className="type-display font-black text-[#FCD34D]">{progressPct}%</div>
                  <div className="type-label font-bold text-[#D6D0C6]">
                    {progressDone}/{progressGoal} 題
                  </div>
                </div>
              </div>

              <div className="type-meta rounded-2xl border border-white/12 bg-[#211C2D] px-4 py-2.5 text-[#E2DDD5]">
                每完成 3 題觸發學姐正回饋獎勵；命中未達標會出同級變式鞏固，唔會硬推深題。
              </div>

              {/* 五級列表 */}
              <div className="space-y-2">
                {ALL_TIERS.map(t => {
                  const info = getTierProgressInfo(tierState, t);
                  const c = info.config;
                  const locked = info.isLocked;
                  const active = t === tierState.currentTier;
                  return (
                    <button
                      key={t}
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        onSelectTier(t);
                        setDetailsOpen(false);
                      }}
                      className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left transition ${
                        active
                          ? 'border-[#FCD34D] bg-[#2D253E]'
                          : locked
                            ? 'cursor-not-allowed border-white/10 bg-[#1B1726]/70 text-[#C4BEB4]'
                            : 'border-white/15 bg-[#231D30]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="type-body-compact flex items-center gap-2 font-black text-[#FAF4E8]">
                          <span>{c.code}</span>
                          <span>{c.name}</span>
                        </div>
                        <p className="type-meta mt-0.5 text-[#D6D0C6]">{c.desc}</p>
                      </div>
                      <span
                        className={`type-label shrink-0 rounded-full px-2.5 py-1 font-extrabold tabular-nums ${
                          info.record.bossCleared
                            ? 'bg-[#065F46] text-[#ECFDF5]'
                            : locked
                              ? 'bg-white/10 text-[#C4BEB4]'
                              : 'bg-[#FBBF24] text-[#14121A]'
                        }`}
                      >
                        {info.record.bossCleared
                          ? '已通關'
                          : locked
                            ? '未解鎖'
                            : `${info.progressDone}/${info.progressGoal}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
