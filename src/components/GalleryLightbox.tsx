import { useEffect, useRef, useState } from 'react';
import { galleryPath } from '../lib/gameData';

export interface LightboxPhoto {
  id: string;
  title: string;
  image: string;
  diary?: string;
  senpaiName?: string;
}

interface GalleryLightboxProps {
  items: LightboxPhoto[];
  index: number;
  onIndexChange: (nextIndex: number) => void;
  onClose: () => void;
}

const SWIPE_THRESHOLD_PX = 44;

export default function GalleryLightbox({
  items,
  index,
  onIndexChange,
  onClose,
}: GalleryLightboxProps) {
  const current = items[index];
  const hasPrev = index > 0;
  const hasNext = index < items.length - 1;

  const [dragX, setDragX] = useState(0);
  const touchRef = useRef<{
    startX: number;
    startY: number;
    axis: 'x' | 'y' | null;
    dx: number;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  // 切換相片時重置拖曳位移
  useEffect(() => {
    setDragX(0);
  }, [index]);

  // 鍵盤支援：Esc 關閉、左右方向鍵切換上一張／下一張（不循環）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        if (index > 0) {
          e.preventDefault();
          onIndexChange(index - 1);
        }
      } else if (e.key === 'ArrowRight') {
        if (index < items.length - 1) {
          e.preventDefault();
          onIndexChange(index + 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [index, items.length, onIndexChange, onClose]);

  // 懶載入鄰近圖（只預載上一張與下一張，確保即時換圖）
  useEffect(() => {
    const neighbors = [items[index - 1], items[index + 1]];
    for (const n of neighbors) {
      if (!n) continue;
      const img = new Image();
      img.decoding = 'async';
      img.src = galleryPath(n.image);
    }
  }, [items, index]);

  if (!current) return null;

  const goPrev = () => {
    if (hasPrev) onIndexChange(index - 1);
  };

  const goNext = () => {
    if (hasNext) onIndexChange(index + 1);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    touchRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      axis: null,
      dx: 0,
    };
    suppressNextClickRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = touchRef.current;
    if (!state || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - state.startX;
    const dy = t.clientY - state.startY;
    if (state.axis === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      state.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    }
    if (state.axis === 'x') {
      state.dx = dx;
      const atEdge = (dx > 0 && !hasPrev) || (dx < 0 && !hasNext);
      setDragX(atEdge ? dx * 0.22 : dx * 0.55);
    }
  };

  const handleTouchEnd = () => {
    const state = touchRef.current;
    touchRef.current = null;
    setDragX(0);
    if (!state || state.axis !== 'x') return;
    if (Math.abs(state.dx) >= 12) {
      suppressNextClickRef.current = true;
    }
    if (state.dx <= -SWIPE_THRESHOLD_PX && hasNext) {
      onIndexChange(index + 1);
    } else if (state.dx >= SWIPE_THRESHOLD_PX && hasPrev) {
      onIndexChange(index - 1);
    }
  };

  const handleTouchCancel = () => {
    touchRef.current = null;
    setDragX(0);
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={current.title}
      data-testid="gallery-lightbox"
      className="fixed inset-0 z-50 flex flex-col bg-black/95 select-none"
      style={{ touchAction: 'none' }}
      onClick={handleBackdropClick}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      {/* 頂列：學姐名稱標籤 + 關閉 X 掣 */}
      <div className="flex shrink-0 items-center justify-between px-4 pb-2 pt-4">
        <div className="min-w-0">
          {current.senpaiName && (
            <span
              data-testid="lightbox-senpai"
              className="inline-block rounded-full border border-[#FFB85C]/35 bg-[#1A1622]/85 px-2.5 py-0.5 text-[11px] font-bold text-[#FFB85C]"
            >
              {current.senpaiName}
            </span>
          )}
        </div>
        <button
          type="button"
          data-testid="lightbox-close"
          aria-label="關閉"
          onClick={e => {
            e.stopPropagation();
            onClose();
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-lg font-bold text-white transition hover:bg-white/20 active:scale-95"
        >
          ✕
        </button>
      </div>

      {/* 中央全屏相片區 + 左右半透明 chevron 掣 */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 py-1">
        <button
          type="button"
          data-testid="lightbox-prev"
          aria-label="上一張"
          aria-disabled={!hasPrev}
          onClick={e => {
            e.stopPropagation();
            goPrev();
          }}
          className={`absolute left-2.5 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/45 pb-0.5 text-2xl leading-none text-white transition ${
            hasPrev
              ? 'cursor-pointer hover:bg-black/70 active:scale-95'
              : 'cursor-default opacity-25'
          }`}
        >
          ‹
        </button>

        <img
          key={current.id}
          src={galleryPath(current.image)}
          alt={current.title}
          data-testid="lightbox-image"
          draggable={false}
          onClick={e => e.stopPropagation()}
          className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
          style={{
            transform: dragX !== 0 ? `translateX(${dragX}px)` : undefined,
            transition: dragX === 0 ? 'transform 180ms ease-out' : undefined,
          }}
        />

        <button
          type="button"
          data-testid="lightbox-next"
          aria-label="下一張"
          aria-disabled={!hasNext}
          onClick={e => {
            e.stopPropagation();
            goNext();
          }}
          className={`absolute right-2.5 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/45 pb-0.5 text-2xl leading-none text-white transition ${
            hasNext
              ? 'cursor-pointer hover:bg-black/70 active:scale-95'
              : 'cursor-default opacity-25'
          }`}
        >
          ›
        </button>
      </div>

      {/* 底部文案區：標題＋日記（如有）＋第 X / N 張 */}
      <div
        className="shrink-0 px-5 pb-6 pt-3 text-center"
        onClick={e => e.stopPropagation()}
      >
        <h3
          data-testid="lightbox-title"
          className="text-base font-bold leading-snug text-[#FAF4E8]"
        >
          {current.title}
        </h3>
        {current.diary && (
          <p
            data-testid="lightbox-diary"
            className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-[#F8F4EC]/85"
          >
            📖 {current.diary}
          </p>
        )}
        <p
          data-testid="lightbox-counter"
          className="mt-2.5 text-xs font-semibold tabular-nums text-[#FFB85C]"
        >
          第 {index + 1} / {items.length} 張
        </p>
      </div>
    </div>
  );
}
