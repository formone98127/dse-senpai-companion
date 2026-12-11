import { activeSenpais, upcomingSenpais, spritePath } from '../lib/gameData';
import { calculateSenpaiLevel, LEVEL_THRESHOLDS, type UserProfile } from '../lib/engine';
import { MYSTERY_SENPAI_META } from '../lib/seriousGame';
import { IconHeart, IconLock, senpaiAccentOnLight } from './uiIcons';

interface Props {
  profile: UserProfile;
  revealedSenpais?: Record<string, boolean>;
  onSelect: (id: string) => void;
  onVote: (id: string) => void;
}

function nextThreshold(affection: number): number | null {
  const next = LEVEL_THRESHOLDS.find(t => t.minAffection > affection);
  return next ? next.minAffection : null;
}

export default function SenpaisTab({ profile, revealedSenpais = {}, onSelect, onVote }: Props) {
  const revealedMystery = upcomingSenpais.filter(s => Boolean(revealedSenpais[s.id]));
  const lockedUpcoming = upcomingSenpais.filter(s => !revealedSenpais[s.id]);
  const unlockedList = [...activeSenpais, ...revealedMystery];

  return (
    <div className="safe-top-pad h-full overflow-y-auto bg-[#FDF8F3] px-4 pb-6 pt-3 text-[#18161F]">
      <h1 className="type-title mb-3 font-black text-[#18161F]">學姐一覽</h1>

      <div className="space-y-3">
        {unlockedList.map(s => {
          const p = profile.senpaiProgress[s.id];
          const affection = p?.affection ?? 0;
          const level = calculateSenpaiLevel(affection);
          const nth = nextThreshold(affection);
          const pct = nth ? Math.min(100, (affection / nth) * 100) : 100;
          const selected = profile.selectedSenpaiId === s.id;
          const isMysteryRevealed = s.status === 'coming_soon';
          const mysteryMeta = MYSTERY_SENPAI_META[s.id];
          const accentText = senpaiAccentOnLight(s.id);

          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelect(s.id)}
              className={`flex min-h-[104px] w-full items-center gap-3.5 rounded-2xl border-2 p-3.5 text-left transition active:scale-[0.99] ${
                selected
                  ? 'border-[#B45309] bg-[#FEF3C7]/60'
                  : 'border-stone-200 bg-white'
              }`}
            >
              <img
                src={spritePath(s, 'DEFAULT')}
                alt={s.name}
                className="h-24 w-20 shrink-0 rounded-xl object-cover object-top"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="type-label rounded-md px-2 py-0.5 font-extrabold"
                    style={{ background: s.badgeBg ?? '#FEF3C7', color: accentText }}
                  >
                    {s.number}
                  </span>
                  <span className="type-body font-black text-[#18161F]">{s.name}</span>
                  {selected && (
                    <span className="type-label rounded-full bg-[#92400E] px-2.5 py-0.5 font-bold text-white">
                      伴讀中
                    </span>
                  )}
                  {isMysteryRevealed && (
                    <span className="type-label rounded-full bg-violet-100 px-2.5 py-0.5 font-bold text-[#5B21B6]">
                      偶遇解鎖
                    </span>
                  )}
                </div>
                <p className="type-meta mt-0.5 font-bold text-[#374151]">
                  {isMysteryRevealed ? (mysteryMeta?.personaTag ?? s.title) : s.title}
                </p>
                <p className="type-meta mt-1 text-[#4B5563]">{s.specialty}</p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="type-label font-extrabold text-[#9F1239]">Lv.{level}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-200">
                    <div
                      className="h-full rounded-full bg-[#BE123C]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="type-label inline-flex items-center gap-1 font-bold tabular-nums text-[#374151]">
                    <IconHeart size={13} className="text-[#BE123C]" />
                    <span>{affection}/{nth ?? '滿級'}</span>
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {lockedUpcoming.length > 0 && (
        <div className="mt-5">
          <h2 className="type-body mb-2.5 font-black text-[#374151]">
            神秘學姐（完局有機會偶遇）
          </h2>
          <div className="space-y-2.5">
            {lockedUpcoming.map(s => {
              const voted = profile.votedUpcomingSenpais.includes(s.id);
              return (
                <div
                  key={s.id}
                  className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-3.5"
                >
                  <div
                    aria-hidden="true"
                    className="flex h-20 w-16 shrink-0 items-center justify-center rounded-xl bg-stone-800 text-[#FAF4E8]"
                  >
                    <IconLock size={22} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="type-body-compact font-bold text-[#18161F]">
                      {s.name} · {s.title}
                    </div>
                    <p className="type-meta mt-0.5 text-[#4B5563]">{s.specialty}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onVote(s.id)}
                    className={`type-label min-h-[44px] min-w-[76px] shrink-0 rounded-full px-3.5 font-bold transition active:scale-95 ${
                      voted
                        ? 'bg-[#BE123C] text-white'
                        : 'border-2 border-[#BE123C] bg-white text-[#9F1239]'
                    }`}
                  >
                    {voted ? '已期待' : '期待'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
