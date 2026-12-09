import MathText from './MathText';
import { spritePath, spriteObjectPosition, type Senpai } from '../lib/gameData';

interface IntruderOverlayProps {
  senpai: Senpai;
  line: string;
}

/** ★7 雙姐亂入：舞台右下角細圖 overlay（置於主對話氣泡上方，唔遮主學姐面同氣泡字） */
export default function IntruderOverlay({ senpai, line }: IntruderOverlayProps) {
  const accent = senpai.themeColor ?? '#F59E0B';
  return (
    <div
      data-testid="intruder-overlay"
      data-intruder-id={senpai.id}
      className="intruder-enter pointer-events-auto flex max-w-[242px] items-end gap-1.5 rounded-2xl border-2 bg-white/95 p-1.5 shadow-lg backdrop-blur-xs"
      style={{ borderColor: accent }}
      onClick={e => e.stopPropagation()}
    >
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 flex items-center gap-1">
          <span
            className="rounded-full px-1.5 py-0.5 text-[9px] font-black leading-none text-white"
            style={{ backgroundColor: accent }}
          >
            💥 {senpai.name} 亂入
          </span>
        </div>
        <p className="line-clamp-3 text-[11px] font-medium leading-snug text-gray-800">
          <MathText text={line} />
        </p>
      </div>
      <img
        src={spritePath(senpai, 'DEFAULT')}
        alt={senpai.name}
        className="h-14 w-12 shrink-0 rounded-xl border-2 object-cover shadow-xs"
        style={{
          borderColor: accent,
          objectPosition: spriteObjectPosition(senpai.id, 'DEFAULT'),
        }}
      />
    </div>
  );
}
