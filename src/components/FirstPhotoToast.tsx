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

/**
 * 開局見相：全新玩家第一次答啱 → 立即解鎖第一張相＋全屏儀式感 toast「📸 解鎖第一張相！」
 * 同時適用於 /（App.tsx）與 /demo（DemoApp.tsx）
 */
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

  const accent = data.accentColor ?? '#FFB85C';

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
      className="first-photo-backdrop fixed inset-0 z-[85] flex items-center justify-center bg-[#0B0914]/90 px-5 py-6 backdrop-blur-sm"
    >
      {/* 背景暖金聚光 */}
      <div
        aria-hidden="true"
        className="first-photo-glow pointer-events-none absolute left-1/2 top-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background: `radial-gradient(circle, ${accent}44 0%, ${accent}14 45%, transparent 72%)`,
        }}
      />

      <div
        onClick={e => e.stopPropagation()}
        className="first-photo-card relative z-10 flex w-full max-w-[330px] flex-col items-center rounded-3xl border border-[#FFB85C]/45 bg-gradient-to-b from-[#1E192B] via-[#171322] to-[#120F1B] px-5 pb-5 pt-4 text-center text-[#FAF4E8] shadow-[0_24px_60px_rgba(0,0,0,0.68)]"
      >
        {/* 儀式頂徽 */}
        <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB85C]/50 bg-[#FFB85C]/15 px-3 py-0.5 text-[10px] font-black tracking-widest text-[#FFD79A]">
          ✨ 開局見相 · 首拍紀念 ✨
        </span>

        {/* 主標題（嚴格包含指定文案） */}
        <h2
          data-testid="first-photo-toast-title"
          className="mt-2.5 text-xl font-black tracking-tight text-[#FFF8EB] drop-shadow"
        >
          📸 解鎖第一張相！
        </h2>

        <p className="mt-1 text-[11px] font-semibold text-[#F8F4EC]/75">
          {data.senpaiName} 送你第一張專屬生活照
          {data.affectionDelta > 0 && (
            <span className="ml-1.5 inline-flex items-center rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-300">
              +{data.affectionDelta} ♥{data.boosted ? ` · 新手+${EARLY_BOOST_BONUS}` : ''}
            </span>
          )}
        </p>

        {/* 拍立得相框預覽 */}
        <div className="relative mt-3.5 w-[184px] rounded-2xl bg-[#FAF4E8] p-2 pb-3 shadow-[0_14px_32px_rgba(0,0,0,0.55)] ring-2 ring-[#FFB85C]/60">
          <div className="relative overflow-hidden rounded-xl bg-[#1A1622]" style={{ aspectRatio: '3 / 4' }}>
            <img
              src={galleryPath(data.photo.image)}
              alt={data.photo.title}
              className="h-full w-full object-cover"
            />
            <span
              className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[9.5px] font-black text-[#14121A] shadow"
              style={{ backgroundColor: accent }}
            >
              #01 {data.senpaiName}
            </span>
          </div>
          <p className="mt-2 truncate text-xs font-black text-[#18161F]">{data.photo.title}</p>
        </div>

        {/* 學姐日記一句 */}
        <p className="mt-3 line-clamp-2 max-w-[270px] text-xs leading-relaxed text-[#F8F4EC]/85">
          📖「{data.photo.diary}」
        </p>

        {/* 新手加倍／額外解鎖提示 */}
        {(data.boosted || data.extraUnlockedCount > 0) && (
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
            {data.boosted && (
              <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                ⚡ 頭 {EARLY_BOOST_CORRECT_LIMIT} 題答啱額外 +{EARLY_BOOST_BONUS}♥ 進行中
              </span>
            )}
            {data.extraUnlockedCount > 0 && (
              <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
                🎁 同步再解鎖 +{data.extraUnlockedCount} 張已收進相冊
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          data-testid="first-photo-toast-close"
          onClick={onClose}
          className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#F59E0B] via-[#FFB85C] to-[#F59E0B] py-2.5 text-sm font-black text-[#18161F] shadow-lg transition active:scale-[0.98]"
        >
          收進相冊，繼續衝刺 →
        </button>
      </div>
    </div>
  );
}
