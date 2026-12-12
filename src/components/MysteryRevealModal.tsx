import { type Senpai } from '../lib/gameData';
import { getCharacterKeyForSenpai, getSenpaiShowcasePhoto } from '../lib/stageRotation';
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
  const src = getSenpaiShowcasePhoto(senpai);
  const characterKey = getCharacterKeyForSenpai(senpai);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="神秘學姐現身"
      data-testid="mystery-reveal-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0914]/84 p-4 backdrop-blur-xs"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="reveal-card-enter max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-3xl border-2 bg-[#1A1626] text-[#FAF4E8] shadow-2xl"
        style={{ borderColor: meta.accentColor }}
      >
        <div className="relative h-56 w-full overflow-hidden bg-[#14121A]">
          <img
            data-character={characterKey}
            src={src}
            alt={senpai.name}
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover"
            style={{ objectPosition: '50% 18%' }}
          />
          <div className="stage-fullbleed-scrim pointer-events-none absolute inset-0" />
          <div className="absolute inset-x-3 top-3 flex flex-wrap items-center justify-center gap-1.5">
            <span className="type-label rounded-full bg-[#14121A]/88 px-3 py-1 font-black text-[#FCD34D] shadow">
              神秘學姐偶遇現身
            </span>
            <span className="type-label rounded-full bg-[#FBBF24] px-3 py-1 font-black text-[#14121A] shadow">
              {meta.personaTag}
            </span>
          </div>
        </div>

        <div className="px-5 pb-5 pt-4 text-center">
          <div className="flex flex-wrap items-baseline justify-center gap-2">
            <h2 className="type-title font-black text-[#FAF4E8]">{senpai.name}</h2>
            <span className="type-meta font-bold text-[#D6D0C6]">{senpai.title}</span>
          </div>
          <p className="type-meta mt-1.5 font-semibold text-[#E2DDD5]">{meta.personaLine}</p>
          <div className="type-body-compact mt-3 rounded-2xl border border-white/15 bg-[#251F33] px-4 py-3 text-left text-[#FAF4E8]">
            「{meta.revealGreeting}」
          </div>
          <button
            type="button"
            data-testid="mystery-reveal-close"
            onClick={onClose}
            className="type-body mt-4 min-h-[50px] w-full rounded-2xl bg-[#FBBF24] px-4 py-2.5 font-black text-[#14121A] shadow active:scale-[0.98]"
          >
            歡迎加入伴讀名單
          </button>
        </div>
      </div>
    </div>
  );
}
