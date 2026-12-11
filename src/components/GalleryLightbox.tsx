import { useCallback, useEffect, useRef, useState } from 'react';
import { galleryPath } from '../lib/gameData';
import { IconChevronLeft, IconChevronRight, IconClose } from './uiIcons';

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

const SWIPE_THRESHOLD_PX = 40;
const DOUBLE_TAP_WINDOW_MS = 300;
const DOUBLE_TAP_MAX_DIST_PX = 28;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const DOUBLE_TAP_ZOOM = 2;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function touchDistance(t0: React.Touch, t1: React.Touch): number {
  return Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
}

export default function GalleryLightbox({
  items,
  index,
  onIndexChange,
  onClose,
}: GalleryLightboxProps) {
  const count = items.length;
  const current = items[index];
  const canNavigate = count > 1;

  const [dragX, setDragX] = useState(0);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isGesturing, setIsGesturing] = useState(false);
  const [slide, setSlide] = useState<{ dir: 'next' | 'prev' | null; seq: number }>({
    dir: null,
    seq: 0,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const panRef = useRef(pan);
  panRef.current = pan;

  const gestureRef = useRef<{
    mode: 'swipe' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    axis: 'x' | 'y' | null;
    dx: number;
    dy: number;
    startPanX: number;
    startPanY: number;
    overscrollX: number;
    pinchStartDist: number;
    pinchStartScale: number;
    moved: boolean;
  } | null>(null);

  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const lastTouchZoomAtRef = useRef(0);
  const suppressNextClickRef = useRef(false);

  const resetZoomAndDrag = useCallback(() => {
    setScale(1);
    scaleRef.current = 1;
    setPan({ x: 0, y: 0 });
    panRef.current = { x: 0, y: 0 };
    setDragX(0);
    setIsGesturing(false);
    gestureRef.current = null;
  }, []);

  // 切換相片時自動重設縮放與拖曳位移，避免放大狀態下換圖卡住
  useEffect(() => {
    resetZoomAndDrag();
  }, [index, resetZoomAndDrag]);

  const navigate = useCallback(
    (dir: 'next' | 'prev') => {
      if (count <= 1) return;
      const nextIndex = dir === 'next' ? (index + 1) % count : (index - 1 + count) % count;
      resetZoomAndDrag();
      setSlide(prev => ({ dir, seq: prev.seq + 1 }));
      onIndexChange(nextIndex);
    },
    [count, index, onIndexChange, resetZoomAndDrag]
  );

  const goPrev = useCallback(() => navigate('prev'), [navigate]);
  const goNext = useCallback(() => navigate('next'), [navigate]);

  // 鍵盤支援：Esc 關閉、ArrowLeft / ArrowRight 循環切換上一張／下一張
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        if (count > 1) {
          e.preventDefault();
          goPrev();
        }
      } else if (e.key === 'ArrowRight') {
        if (count > 1) {
          e.preventDefault();
          goNext();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [count, goPrev, goNext, onClose]);

  // 預載相鄰圖片（循環上一張與下一張），避免換圖白畫面
  useEffect(() => {
    if (count <= 1) return;
    const prevIdx = (index - 1 + count) % count;
    const nextIdx = (index + 1) % count;
    const neighbors = prevIdx === nextIdx ? [items[nextIdx]] : [items[prevIdx], items[nextIdx]];
    for (const n of neighbors) {
      if (!n) continue;
      const img = new Image();
      img.decoding = 'async';
      img.src = galleryPath(n.image);
    }
  }, [items, index, count]);

  if (!current) return null;

  const toggleDoubleTapZoom = () => {
    if (scaleRef.current > 1.05) {
      resetZoomAndDrag();
    } else {
      setScale(DOUBLE_TAP_ZOOM);
      scaleRef.current = DOUBLE_TAP_ZOOM;
      setPan({ x: 0, y: 0 });
      panRef.current = { x: 0, y: 0 };
      setDragX(0);
    }
  };

  const clampPan = (x: number, y: number, targetScale: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    const maxX = rect ? ((targetScale - 1) * rect.width) / 2 : 160;
    const maxY = rect ? ((targetScale - 1) * rect.height) / 2 : 220;
    return {
      x: clamp(x, -maxX, maxX),
      y: clamp(y, -maxY, maxY),
      overscrollX: x > maxX ? x - maxX : x < -maxX ? x + maxX : 0,
    };
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dist = touchDistance(e.touches[0], e.touches[1]);
      setIsGesturing(true);
      suppressNextClickRef.current = true;
      gestureRef.current = {
        mode: 'pinch',
        startX: 0,
        startY: 0,
        axis: null,
        dx: 0,
        dy: 0,
        startPanX: panRef.current.x,
        startPanY: panRef.current.y,
        overscrollX: 0,
        pinchStartDist: Math.max(dist, 1),
        pinchStartScale: scaleRef.current,
        moved: true,
      };
      return;
    }

    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    setIsGesturing(true);
    suppressNextClickRef.current = false;
    gestureRef.current = {
      mode: scaleRef.current > 1.05 ? 'pan' : 'swipe',
      startX: t.clientX,
      startY: t.clientY,
      axis: null,
      dx: 0,
      dy: 0,
      startPanX: panRef.current.x,
      startPanY: panRef.current.y,
      overscrollX: 0,
      pinchStartDist: 1,
      pinchStartScale: scaleRef.current,
      moved: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = gestureRef.current;
    if (!state) return;

    if (e.touches.length === 2) {
      const dist = touchDistance(e.touches[0], e.touches[1]);
      if (state.mode !== 'pinch') {
        state.mode = 'pinch';
        state.pinchStartDist = Math.max(dist, 1);
        state.pinchStartScale = scaleRef.current;
      }
      state.moved = true;
      suppressNextClickRef.current = true;
      const nextScale = clamp(state.pinchStartScale * (dist / state.pinchStartDist), MIN_ZOOM, MAX_ZOOM);
      setScale(nextScale);
      scaleRef.current = nextScale;
      if (nextScale <= 1.02) {
        setPan({ x: 0, y: 0 });
        panRef.current = { x: 0, y: 0 };
      } else {
        const clamped = clampPan(panRef.current.x, panRef.current.y, nextScale);
        setPan({ x: clamped.x, y: clamped.y });
        panRef.current = { x: clamped.x, y: clamped.y };
      }
      return;
    }

    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - state.startX;
    const dy = t.clientY - state.startY;
    state.dx = dx;
    state.dy = dy;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      state.moved = true;
    }

    if (state.mode === 'pan') {
      const clamped = clampPan(state.startPanX + dx, state.startPanY + dy, scaleRef.current);
      state.overscrollX = clamped.overscrollX;
      setPan({ x: clamped.x, y: clamped.y });
      panRef.current = { x: clamped.x, y: clamped.y };
      setDragX(canNavigate ? clamped.overscrollX * 0.4 : 0);
      return;
    }

    if (state.mode === 'swipe') {
      if (state.axis === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        state.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      }
      if (state.axis === 'x') {
        setDragX(canNavigate ? dx * 0.58 : dx * 0.2);
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = gestureRef.current;
    gestureRef.current = null;
    setIsGesturing(false);
    setDragX(0);

    if (!state) return;

    if (state.mode === 'pinch') {
      suppressNextClickRef.current = true;
      if (scaleRef.current <= 1.05) {
        resetZoomAndDrag();
      }
      return;
    }

    // 同時支援完整 touchmove 拖曳及純 touchstart -> touchend 合成手勢
    const endTouch = e.changedTouches?.[0];
    const finalDx = endTouch ? endTouch.clientX - state.startX : state.dx;
    const finalDy = endTouch ? endTouch.clientY - state.startY : state.dy;
    const absDx = Math.abs(finalDx);
    const absDy = Math.abs(finalDy);

    if (absDx >= 12 || absDy >= 12 || state.moved) {
      suppressNextClickRef.current = true;
    }

    if (state.mode === 'pan') {
      // 放大狀態下拉出邊界達 ≥40px 亦可換圖並自動重設縮放
      if (canNavigate && Math.abs(state.overscrollX) >= SWIPE_THRESHOLD_PX) {
        if (state.overscrollX <= -SWIPE_THRESHOLD_PX) {
          goNext();
        } else {
          goPrev();
        }
        return;
      }
      // 若為雙擊（未移動）則切換縮放
      if (!state.moved && endTouch && absDx < 10 && absDy < 10) {
        const now = Date.now();
        const prevTap = lastTapRef.current;
        if (
          prevTap &&
          now - prevTap.time <= DOUBLE_TAP_WINDOW_MS &&
          Math.hypot(endTouch.clientX - prevTap.x, endTouch.clientY - prevTap.y) <= DOUBLE_TAP_MAX_DIST_PX
        ) {
          lastTapRef.current = null;
          lastTouchZoomAtRef.current = now;
          suppressNextClickRef.current = true;
          toggleDoubleTapZoom();
        } else {
          lastTapRef.current = { time: now, x: endTouch.clientX, y: endTouch.clientY };
        }
      }
      return;
    }

    // 一般模式：水平位移 ≥40px 判定左右滑換圖（循環）
    if (canNavigate && state.axis !== 'y' && absDx >= SWIPE_THRESHOLD_PX && absDx >= absDy) {
      suppressNextClickRef.current = true;
      lastTapRef.current = null;
      if (finalDx <= -SWIPE_THRESHOLD_PX) {
        goNext();
      } else if (finalDx >= SWIPE_THRESHOLD_PX) {
        goPrev();
      }
      return;
    }

    // 單指雙擊放大（只限觸碰相片時觸發）
    if (!state.moved && endTouch && absDx < 10 && absDy < 10) {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-testid="lightbox-image"]')) {
        const now = Date.now();
        const prevTap = lastTapRef.current;
        if (
          prevTap &&
          now - prevTap.time <= DOUBLE_TAP_WINDOW_MS &&
          Math.hypot(endTouch.clientX - prevTap.x, endTouch.clientY - prevTap.y) <= DOUBLE_TAP_MAX_DIST_PX
        ) {
          lastTapRef.current = null;
          lastTouchZoomAtRef.current = now;
          suppressNextClickRef.current = true;
          toggleDoubleTapZoom();
        } else {
          lastTapRef.current = { time: now, x: endTouch.clientX, y: endTouch.clientY };
        }
      }
    }
  };

  const handleTouchCancel = () => {
    gestureRef.current = null;
    setIsGesturing(false);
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

  const dragOpacity = dragX !== 0 ? Math.max(0.55, 1 - Math.abs(dragX) / 480) : 1;
  const slideAnimClass =
    slide.dir === 'next'
      ? 'lightbox-slide-next'
      : slide.dir === 'prev'
        ? 'lightbox-slide-prev'
        : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={current.title}
      data-testid="gallery-lightbox"
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#09080E]/[0.98] select-none"
      style={{ touchAction: 'none' }}
      onClick={handleBackdropClick}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      {/* 頂列：學姐名稱標籤 + 頁碼指示器 + 關閉掣（≥44×44px） */}
      <div className="safe-top-pad flex shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-4">
        <div className="flex min-w-0 items-center gap-2">
          {current.senpaiName && (
            <span
              data-testid="lightbox-senpai"
              className="type-label inline-block truncate rounded-full border border-[#FCD34D]/40 bg-[#1A1622]/90 px-3 py-1 font-bold text-[#FCD34D]"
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
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/12 text-white transition hover:bg-white/20 active:scale-95"
        >
          <IconClose size={20} />
        </button>
      </div>

      {/* 中央全屏相片區 + 貼邊半透明圓形左右箭頭（44×44px） */}
      <div
        ref={stageRef}
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 py-1"
      >
        <button
          type="button"
          data-testid="lightbox-prev"
          aria-label="上一張"
          disabled={!canNavigate}
          onClick={e => {
            e.stopPropagation();
            goPrev();
          }}
          className={`absolute left-2.5 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-sm transition ${
            canNavigate
              ? 'cursor-pointer hover:bg-black/75 active:scale-95'
              : 'cursor-default opacity-35'
          }`}
        >
          <IconChevronLeft size={22} />
        </button>

        <div
          key={`${current.id}-${slide.seq}`}
          className={`flex max-h-full max-w-full items-center justify-center ${slideAnimClass}`}
        >
          <div
            className="flex max-h-full max-w-full items-center justify-center"
            style={{
              transform: `translate3d(${dragX + pan.x}px, ${pan.y}px, 0) scale(${scale})`,
              opacity: dragOpacity,
              transition: isGesturing ? 'none' : 'transform 220ms ease-out, opacity 220ms ease-out',
            }}
          >
            <img
              src={galleryPath(current.image)}
              alt={current.title}
              data-testid="lightbox-image"
              data-zoom={scale.toFixed(2)}
              draggable={false}
              onClick={e => e.stopPropagation()}
              onDoubleClick={e => {
                e.stopPropagation();
                if (Date.now() - lastTouchZoomAtRef.current < 450) return;
                toggleDoubleTapZoom();
              }}
              className="max-h-[68dvh] max-w-[calc(100vw-24px)] rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>

        <button
          type="button"
          data-testid="lightbox-next"
          aria-label="下一張"
          disabled={!canNavigate}
          onClick={e => {
            e.stopPropagation();
            goNext();
          }}
          className={`absolute right-2.5 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-sm transition ${
            canNavigate
              ? 'cursor-pointer hover:bg-black/75 active:scale-95'
              : 'cursor-default opacity-35'
          }`}
        >
          <IconChevronRight size={22} />
        </button>
      </div>

      {/* 底部文案區 + 頁碼指示器（例：3 / 38） */}
      <div
        className="safe-bottom-pad shrink-0 px-5 pb-5 pt-2.5 text-center"
        onClick={e => e.stopPropagation()}
      >
        <h3
          data-testid="lightbox-title"
          className="type-title font-bold text-[#FAF4E8]"
        >
          {current.title}
        </h3>
        {current.diary && (
          <p
            data-testid="lightbox-diary"
            className="type-body-compact mx-auto mt-1 max-w-sm text-[#FEF3C7]"
          >
            {current.diary}
          </p>
        )}
        <p
          data-testid="lightbox-counter"
          aria-label={`第 ${index + 1} 張，共 ${count} 張`}
          className="type-meta mt-2 inline-block rounded-full border border-white/15 bg-white/10 px-3 py-0.5 font-bold tabular-nums text-[#FCD34D]"
        >
          {index + 1} / {count}
        </p>
      </div>
    </div>
  );
}
