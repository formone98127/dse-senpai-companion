import { useEffect } from 'react';
import { galleryPath, type GalleryUnlock } from '../lib/gameData';
import { EARLY_BOOST_BONUS, EARLY_BOOST_CORRECT_LIMIT } from '../lib/earlyBoost';

export interface FirstPhotoToastData {
  senpaiName: string;
  accentColor?: string;
  photo: GalleryUnlock;
  affectionDelta: number;
  boosted: boolean;
  extraUnlockedCount: number;
}

interface FirstPhotoToastProps {
  data: FirstPhotoToastData;
  onClose: () => void;
}

export default function FirstPhotoToast({ data, onClose }: FirstPhotoToastProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const accent = data.accentColor ?? '#FBBF24';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="解鎖第一張相"
      data-testid="first-photo-toast"
      onClick={e => {
        e.stopPropagation();
        onClose();
      }}
      className="first-photo-backdrop fixed inset-0 z-[85] flex items-center justify-center bg-[#0B0914]/92 px-4 py-5 backdrop-blur-sm"
    >
      <div
        aria-hidden="true"
        className="first-photo-glow pointer-events-none absolute left-1/2 top-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background: `radial-gradient(circle, ${accent}44 0%, ${accent}14 45%, transparent 72%)`,
        }}
      />

      <div
        onClick={e => e.stopPropagation()}
        className="first-photo-card relative z-10 flex max-h-[90dvh] w-full max-w-[356px] flex-col items-center overflow-y-auto rounded-3xl border border-[#FCD34D]/45 bg-[#1A1626] px-5 pb-5 pt-4 text-center text-[#FAF4E8] shadow-[0_24px_60px_rgba(0,0,0,0.68)]"
      >
        <span className="type-label inline-flex items-center rounded-full border border-[#FCD34D]/50 bg-[#FCD34D]/15 px-3 py-0.5 font-black text-[#FCD34D]">
          開局見相 · 首拍紀念
        </span>

        <h2
          data-testid="first-photo-toast-title"
          className="type-title mt-2 font-black tracking-tight text-[#FFF8EB]"
        >
          解鎖第一張相！
        </h2>

        <p className="type-meta mt-1 font-semibold text-[#E2DDD5]">
          {data.senpaiName} 送你第一張專屬生活照
          {data.affectionDelta > 0 && (
            <span className="type-label ml-1.5 inline-flex items-center rounded-full bg-[#881337] px-2 py-0.5 font-extrabold text-[#FFE4E6]">
              +{data.affectionDelta} 好感{data.boosted ? ` · 新手+${EARLY_BOOST_BONUS}` : ''}
            </span>
          )}
        </p>

        {/* 拍立得相框預覽 */}
        <div className="relative mt-3.5 w-[200px] rounded-2xl bg-[#FAF4E8] p-2.5 pb-3 shadow-[0_14px_32px_rgba(0,0,0,0.55)] ring-2 ring-[#FCD34D]/60">
          <div className="relative overflow-hidden rounded-xl bg-[#1A1622]" style={{ aspectRatio: '3 / 4' }}>
            <img
              src={galleryPath(data.photo.image)}
              alt={data.photo.title}
              className="h-full w-full object-cover"
            />
            <span className="type-label absolute left-2 top-2 rounded-full bg-[#14121A]/85 px-2.5 py-0.5 font-black text-[#FCD34D] shadow">
              #01 {data.senpaiName}
            </span>
          </div>
          <p className="type-meta mt-2 font-black text-[#18161F]">{data.photo.title}</p>
        </div>

        <p className="type-body-compact mt-3 max-w-[300px] text-[#FAF4E8]">
          「{data.photo.diary}」
        </p>

        {(data.boosted || data.extraUnlockedCount > 0) && (
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
            {data.boosted && (
              <span className="type-label rounded-full border border-[#FCD34D]/45 bg-[#78350F]/55 px-3 py-1 font-bold text-[#FEF3C7]">
                頭 {EARLY_BOOST_CORRECT_LIMIT} 題答啱額外 +{EARLY_BOOST_BONUS} 好感
              </span>
            )}
            {data.extraUnlockedCount > 0 && (
              <span className="type-label rounded-full border border-emerald-400/45 bg-[#065F46]/65 px-3 py-1 font-bold text-[#ECFDF5]">
                同步解鎖 +{data.extraUnlockedCount} 張相
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          data-testid="first-photo-toast-close"
          onClick={onClose}
          className="type-body mt-4 min-h-[50px] w-full rounded-2xl bg-gradient-to-r from-[#FBBF24] via-[#F59E0B] to-[#FBBF24] px-4 py-2.5 font-black text-[#14121A] shadow-lg transition active:scale-[0.98]"
        >
          收進相冊，繼續答題
        </button>
      </div>
    </div>
  );
}
