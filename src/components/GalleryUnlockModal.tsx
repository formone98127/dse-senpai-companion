import { useEffect } from 'react';
import { galleryPath, type GalleryUnlock } from '../lib/gameData';
import type { RewardTier } from '../lib/rewardBag';

export interface GalleryUnlockModalItem {
  senpaiId: string;
  senpaiName: string;
  characterKey: string;
  photoNumber: string; // 例如 '07'
  photoCode: string; // 例如 'Yumi · 07'
  photo: GalleryUnlock;
  isRare: boolean;
  isNew: boolean;
  drawSeq: number;
  poolTier: RewardTier;
  poolLabel: string; // 例如 'L0 熱身池'
  poolCollected: number;
  poolTotal: number;
  viaPity?: boolean;
  tierLabel?: string;
}

interface GalleryUnlockModalProps {
  queue: GalleryUnlockModalItem[];
  batchTotal: number;
  onAdvance: () => void;
}

export const UNLOCK_AUTO_NEXT_MS = 2500;

/**
 * 寫真／圖鑑即時解鎖全屏彈窗（L0–L4 全部通用）：
 * - 顯示角色名＋圖片編號（例：「Yumi · 07」）、圖片標題、本池收藏進度
 * - 稀有寫真採用獨立金色邊框樣式（reward-rare-gold-border）＋「★ 稀有」徽章區分
 * - 動效：圖片 scale 0.9→1 ＋ 金光掃過一次（≤450ms，只動 transform/opacity）
 * - 排隊：一次解鎖多張時逐張顯示，按「好嘢！」或 2.5 秒自動顯示下一張
 */
export default function GalleryUnlockModal({
  queue,
  batchTotal,
  onAdvance,
}: GalleryUnlockModalProps) {
  const current = queue[0];
  const hasMore = queue.length > 1;
  const currentIdx = Math.max(1, batchTotal - queue.length + 1);

  // 多張排隊時自動 2.5 秒切下一張；單張留待玩家按「好嘢！」欣賞
  useEffect(() => {
    if (!current || !hasMore) return;
    const timer = window.setTimeout(() => {
      onAdvance();
    }, UNLOCK_AUTO_NEXT_MS);
    return () => window.clearTimeout(timer);
  }, [current?.photo.id, current?.drawSeq, hasMore, onAdvance]);

  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onAdvance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, onAdvance]);

  if (!current) return null;

  const isRare = current.isRare;
  const statusBadgeText = current.isNew ? 'NEW 解鎖' : '精選重溫';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`獲得寫真獎勵：${current.photoCode} ${current.photo.title}`}
      data-unlock-modal="true"
      data-testid="unlock-modal"
      data-photo-id={current.photo.id}
      data-character={current.characterKey}
      data-photo-number={current.photoNumber}
      data-photo-code={current.photoCode}
      data-rarity={isRare ? 'rare' : 'normal'}
      data-is-rare={isRare ? 'true' : 'false'}
      data-is-new={current.isNew ? 'true' : 'false'}
      data-pool-tier={`L${current.poolTier}`}
      data-queue-remaining={queue.length}
      onClick={e => {
        e.stopPropagation();
        onAdvance();
      }}
      className="unlock-modal-backdrop fixed inset-0 z-[90] flex flex-col items-center justify-center bg-black/88 px-3 py-4 backdrop-blur-sm"
    >
      <div
        key={`${current.photo.id}-${current.drawSeq}`}
        onClick={e => e.stopPropagation()}
        className={`flex max-h-[92dvh] w-[86vw] max-w-[380px] flex-col items-center gap-2.5 text-center text-[#FAF4E8] ${
          isRare ? 'reward-rare-modal' : 'reward-normal-modal'
        }`}
      >
        {/* 頂部徽章列：稀有金色標籤 ＋ NEW/重溫 ＋ 關卡池別 ＋ 排隊序號 */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {isRare && (
            <span
              data-testid="unlock-modal-rare-badge"
              className="reward-rare-badge type-label inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FEF08A] to-[#D97706] px-3 py-1 font-black tracking-wide text-[#14121A] shadow-lg"
            >
              ★ 稀有寫真
            </span>
          )}
          <span
            data-testid="unlock-modal-badge"
            className={`type-label inline-flex items-center rounded-full px-3 py-1 font-black tracking-wide shadow ${
              current.isNew
                ? isRare
                  ? 'border border-[#FDE68A]/70 bg-[#78350F]/90 text-[#FEF3C7]'
                  : 'bg-[#FAF4E8] text-[#14121A]'
                : 'border border-white/25 bg-[#1F1A2E]/95 text-[#E2DDD5]'
            }`}
          >
            {statusBadgeText}
          </span>
          <span className="type-label rounded-full border border-white/20 bg-[#1A1624]/92 px-2.5 py-1 font-bold text-[#E2DDD5]">
            {current.tierLabel ?? current.poolLabel}
          </span>
          {batchTotal > 1 && (
            <span
              data-testid="unlock-modal-queue-count"
              className="type-label rounded-full border border-white/25 bg-[#1A1624]/92 px-2.5 py-1 font-extrabold tabular-nums text-[#FAF4E8]"
            >
              {currentIdx} / {batchTotal}
            </span>
          )}
        </div>

        {/* 圖片容器：稀有寫真用獨立金色邊框 class（reward-rare-gold-border），普通寫真用素雅白框 */}
        <div
          data-testid="unlock-modal-frame"
          className={`unlock-modal-image-enter relative w-full overflow-hidden rounded-2xl bg-[#14121A] ${
            isRare ? 'reward-rare-gold-border' : 'reward-normal-border'
          }`}
        >
          <img
            data-testid="unlock-modal-image"
            src={galleryPath(current.photo.image)}
            alt={`${current.photoCode} ${current.photo.title}`}
            className="block max-h-[50dvh] w-full bg-[#14121A] object-contain"
          />
          {isRare && (
            <span
              aria-hidden="true"
              className="type-label pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FEF08A] to-[#F59E0B] px-2.5 py-0.5 font-black text-[#14121A] shadow-md"
            >
              ★ 稀有
            </span>
          )}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${
              isRare ? 'unlock-gold-sheen unlock-gold-sheen--rare' : 'unlock-gold-sheen'
            }`}
          />
        </div>

        {/* 角色名＋圖片編號（例：「Yumi · 07」）＋ 寫真名 ＋ 本池收集進度 */}
        <div className="w-full px-1">
          <div className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5">
            <h2
              data-testid="unlock-modal-code"
              className={`type-title font-black tracking-tight tabular-nums ${
                isRare ? 'text-[#FDE68A]' : 'text-[#FFF8EB]'
              }`}
            >
              {current.photoCode}
            </h2>
          </div>
          <p
            data-testid="unlock-modal-title"
            className="type-body-compact mt-0.5 font-bold text-[#FAF4E8]"
          >
            {current.photo.title}
          </p>
          <p
            data-testid="unlock-modal-pool-progress"
            className="type-meta mt-0.5 font-semibold tabular-nums text-[#E2DDD5]"
          >
            {`${current.poolLabel} · 已收集 ${current.poolCollected} / ${current.poolTotal}（本池）`}
            {current.viaPity ? ' · 5 題保底' : ''}
          </p>
        </div>

        {/* 「好嘢！」行動按鈕（≥48px 觸控高度） */}
        <button
          type="button"
          data-testid="unlock-modal-confirm"
          onClick={onAdvance}
          className={`type-body min-h-[48px] w-full rounded-2xl px-4 py-2.5 font-black shadow-xl transition active:scale-[0.98] ${
            isRare
              ? 'bg-gradient-to-r from-[#F59E0B] via-[#FEF08A] to-[#F59E0B] text-[#14121A]'
              : 'bg-gradient-to-r from-[#FBBF24] via-[#F59E0B] to-[#FBBF24] text-[#14121A]'
          }`}
        >
          {hasMore ? `好嘢！（下一張 ${currentIdx + 1}/${batchTotal}）` : '好嘢！'}
        </button>
      </div>
    </div>
  );
}
