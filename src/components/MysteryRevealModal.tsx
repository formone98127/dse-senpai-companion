import { spriteObjectPosition, spritePath, type Senpai } from '../lib/gameData';
import type { MysterySenpaiMeta } from '../lib/seriousGame';

interface MysteryRevealModalProps {
  senpai: Senpai;
  meta: MysterySenpaiMeta;
  onClose: () => void;
}

export default function MysteryRevealModal({
  senpai,
  meta,
  onClose,
}: MysteryRevealModalProps) {
  const src = spritePath(senpai, 'DEFAULT');
  const pos = spriteObjectPosition(senpai.id, 'DEFAULT');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="神秘學姐現身"
      data-testid="mystery-reveal-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/70 p-4 backdrop-blur-xs"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="reveal-card-enter w-full max-w-xs overflow-hidden rounded-3xl border-2 bg-white shadow-2xl"
        style={{ borderColor: meta.accentColor }}
      >
        {/* 頂部立繪預覽 */}
        <div
          className="relative h-48 w-full overflow-hidden"
          style={{
            background: `linear-gradient(180deg, ${senpai.badgeBg ?? '#FEF3C7'} 0%, #FFFFFF 100%)`,
          }}
        >
          <img
            src={src}
            alt={senpai.name}
            className="h-full w-full object-cover"
            style={{ objectPosition: pos }}
          />
          <div className="absolute inset-x-0 top-2.5 flex items-center justify-center gap-1.5">
            <span className="rounded-full bg-gray-900/85 px-2.5 py-0.5 text-[10px] font-black text-amber-300 shadow">
              ✨ 神秘學姐偶遇現身
            </span>
            <span
              className="rounded-full px-2.5 py-0.5 text-[10px] font-black text-gray-950 shadow"
              style={{ backgroundColor: meta.accentColor }}
            >
              {meta.personaTag}
            </span>
          </div>
        </div>

        {/* Persona 介紹卡內容 */}
        <div className="px-5 pb-4 pt-3 text-center">
          <div className="flex items-baseline justify-center gap-1.5">
            <h2 className="text-xl font-black text-gray-900">{senpai.name}</h2>
            <span className="text-xs font-bold text-gray-500">{senpai.title}</span>
          </div>
          <p className="mt-1 text-[11px] font-semibold text-gray-600">{meta.personaLine}</p>
          <div className="mt-2.5 rounded-2xl bg-amber-50/90 px-3 py-2 text-left text-xs leading-snug text-gray-800">
            「{meta.revealGreeting}」
          </div>
          <button
            type="button"
            data-testid="mystery-reveal-close"
            onClick={onClose}
            className="mt-3.5 w-full rounded-xl bg-gray-900 py-2.5 text-xs font-black text-amber-300 shadow active:scale-[0.98]"
          >
            ✨ 歡迎加入伴讀名單
          </button>
        </div>
      </div>
    </div>
  );
}
