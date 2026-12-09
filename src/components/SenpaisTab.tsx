import { activeSenpais, upcomingSenpais, spritePath } from '../lib/gameData';
import { calculateSenpaiLevel, LEVEL_THRESHOLDS, type UserProfile } from '../lib/engine';

interface Props {
  profile: UserProfile;
  onSelect: (id: string) => void;
  onVote: (id: string) => void;
}

function nextThreshold(affection: number): number | null {
  const next = LEVEL_THRESHOLDS.find(t => t.minAffection > affection);
  return next ? next.minAffection : null;
}

export default function SenpaisTab({ profile, onSelect, onVote }: Props) {
  return (
    <div className="h-full overflow-y-auto px-4 pb-6 pt-2">
      <h2 className="mb-3 text-lg font-bold text-gray-800">💖 學姐一覽</h2>

      {activeSenpais.map(s => {
        const p = profile.senpaiProgress[s.id];
        const affection = p?.affection ?? 0;
        const level = calculateSenpaiLevel(affection);
        const nth = nextThreshold(affection);
        const pct = nth ? Math.min(100, (affection / nth) * 100) : 100;
        const selected = profile.selectedSenpaiId === s.id;
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onSelect(s.id)}
            className={`mb-3 flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition active:scale-98 ${
              selected ? 'border-amber-400 bg-amber-50' : 'border-gray-200 bg-white'
            }`}
          >
            <img src={spritePath(s, 'DEFAULT')} alt={s.name} className="h-20 w-16 shrink-0 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ background: s.badgeBg, color: s.themeColor }}>
                  {s.number}
                </span>
                <span className="text-base font-bold text-gray-800">{s.name}</span>
                <span className="truncate text-xs text-gray-500">{s.title}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-gray-600">{s.specialty}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="text-xs font-bold text-rose-500">Lv.{level}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200">
                  <div className="h-full rounded-full bg-rose-400" style={{ width: `${pct}%` }} />
                </div>
                <span className="text-[10px] text-gray-500">
                  {affection}/{nth ?? 'MAX'} ♥
                </span>
              </div>
            </div>
          </button>
        );
      })}

      <h3 className="mb-2 mt-4 text-sm font-bold text-gray-400">🔒 Coming Soon（投票解鎖下位學姐）</h3>
      {upcomingSenpais.map(s => {
        const voted = profile.votedUpcomingSenpais.includes(s.id);
        return (
          <div key={s.id} className="mb-2 flex items-center gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-3">
            <div className="silhouette flex h-20 w-16 shrink-0 items-center justify-center rounded-xl bg-gray-300 text-2xl">
              🚫
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-gray-500">{s.name} · {s.title}</div>
              <p className="mt-0.5 text-xs text-gray-400">{s.specialty}</p>
            </div>
            <button
              type="button"
              onClick={() => onVote(s.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${
                voted ? 'bg-rose-500 text-white' : 'bg-white text-rose-500 border border-rose-300'
              }`}
            >
              {voted ? '❤️ 已期待' : '🗳️ 投票期待'}
            </button>
          </div>
        );
      })}
    </div>
  );
}
