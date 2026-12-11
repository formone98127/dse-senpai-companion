import { useEffect } from 'react';
import { galleryPath, type GalleryUnlock } from '../lib/gameData';

export interface GalleryUnlockModalItem {
  senpaiName: string;
  photo: GalleryUnlock;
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
 * - 全屏半透明黑底、居中圖片（86vw，唔爆出）、「NEW 解鎖」金色徽章、圖片名、「好嘢！」掣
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
  }, [current?.photo.id, hasMore, onAdvance]);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`解鎖新寫真：${current.photo.title}`}
      data-unlock-modal="true"
      data-testid="unlock-modal"
      data-photo-id={current.photo.id}
      data-queue-remaining={queue.length}
      onClick={e => {
        e.stopPropagation();
        onAdvance();
      }}
      className="unlock-modal-backdrop fixed inset-0 z-[90] flex flex-col items-center justify-center bg-black/88 px-0 py-4 backdrop-blur-sm"
    >
      <div
        key={current.photo.id}
        onClick={e => e.stopPropagation()}
        className="flex max-h-[92dvh] w-[86vw] max-w-[380px] flex-col items-center gap-2.5 text-center text-[#FAF4E8]"
      >
        {/* 頂部金色「NEW 解鎖」徽章 ＋ 多張排隊序號 */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            data-testid="unlock-modal-badge"
            className="type-label inline-flex items-center rounded-full bg-gradient-to-r from-[#FBBF24] via-[#FDE68A] to-[#F59E0B] px-3.5 py-1 font-black tracking-wide text-[#14121A] shadow-lg"
          >
            NEW 解鎖
          </span>
          {current.tierLabel && (
            <span className="type-label rounded-full border border-[#FCD34D]/50 bg-[#1A1624]/90 px-2.5 py-1 font-bold text-[#FDE68A]">
              {current.tierLabel}
            </span>
          )}
          {batchTotal > 1 && (
            <span
              data-testid="unlock-modal-queue-count"
              className="type-label rounded-full border border-white/25 bg-[#1A1624]/90 px-2.5 py-1 font-extrabold tabular-nums text-[#FAF4E8]"
            >
              {currentIdx} / {batchTotal}
            </span>
          )}
        </div>

        {/* 圖片居中（86vw，高度自適應唔爆出），scale 0.9→1 ＋ 金光掃過一次（≤430ms） */}
        <div className="unlock-modal-image-enter relative w-full overflow-hidden rounded-2xl bg-[#14121A] shadow-[0_20px_56px_rgba(0,0,0,0.75)] ring-2 ring-[#FCD34D]/75">
          <img
            data-testid="unlock-modal-image"
            src={galleryPath(current.photo.image)}
            alt={current.photo.title}
            className="block max-h-[60dvh] w-full bg-[#14121A] object-contain"
          />
          <div
            aria-hidden="true"
            className="unlock-gold-sheen pointer-events-none absolute inset-0"
          />
        </div>

        {/* 圖片名／招式名 ＋ 簡短評語 */}
        <div className="w-full px-1">
          <h2
            data-testid="unlock-modal-title"
            className="type-title font-black tracking-tight text-[#FFF8EB]"
          >
            {current.photo.title}
          </h2>
          <p className="type-meta mt-0.5 font-semibold text-[#E2DDD5]">
            {current.senpaiName} · {current.viaPity ? '累積 5 題保底寫真已收進圖鑑' : '已立即收進圖鑑'}
          </p>
        </div>

        {/* 「好嘢！」行動按鈕 */}
        <button
          type="button"
          data-testid="unlock-modal-confirm"
          onClick={onAdvance}
          className="type-body min-h-[48px] w-full rounded-2xl bg-gradient-to-r from-[#FBBF24] via-[#F59E0B] to-[#FBBF24] px-4 py-2.5 font-black text-[#14121A] shadow-xl transition active:scale-[0.98]"
        >
          {hasMore ? `好嘢！（下一張 ${currentIdx + 1}/${batchTotal}）` : '好嘢！'}
        </button>
      </div>
    </div>
  );
}
