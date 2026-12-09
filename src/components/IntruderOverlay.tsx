import MathText from './MathText';
import { spritePath, spriteObjectPosition, type Senpai } from '../lib/gameData';

interface IntruderOverlayProps {
  senpai: Senpai;
  line: string;
}

/** ★7 雙姐亂入：舞台右側彈簧滑入拍立得 overlay（置於主對話氣泡上方，唔遮主學姐面同氣泡字） */
export default function IntruderOverlay({ senpai, line }: IntruderOverlayProps) {
  const accent = senpai.themeColor ?? '#FFB85C';
  return (
    <div
      data-testid="intruder-overlay"
      data-intruder-id={senpai.id}
      className="intruder-enter pointer-events-auto flex max-w-[248px] items-center gap-2 rounded-lg border border-[#D6C7AE] bg-[#FAF4E8] p-1.5 pb-2 text-[#18161F] shadow-[0_10px_24px_rgba(8,6,14,0.58)]"
      onClick={e => e.stopPropagation()}
    >
      <div className="min-w-0 flex-1 pl-0.5">
        <div className="mb-0.5 flex items-center gap-1">
          <span
            className="rounded-xs px-1.5 py-0.5 text-[9px] font-black leading-none text-[#FAF4E8]"
            style={{ backgroundColor: accent }}
          >
            💥 {senpai.name} 亂入
          </span>
        </div>
        <p className="line-clamp-2 text-[11px] font-medium leading-snug text-[#18161F]">
          <MathText text={line} />
        </p>
      </div>
      {/* 拍立得相框縮圖 */}
      <div className="shrink-0 rounded-xs border border-[#D6C7AE]/80 bg-white p-1 pb-2 shadow-xs">
        <img
          src={spritePath(senpai, 'DEFAULT')}
          alt={senpai.name}
          className="h-12 w-11 rounded-[2px] object-cover"
          style={{
            objectPosition: spriteObjectPosition(senpai.id, 'DEFAULT'),
          }}
        />
      </div>
    </div>
  );
}
