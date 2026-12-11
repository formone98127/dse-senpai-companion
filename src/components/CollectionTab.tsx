import { useState } from 'react';
import MathText from './MathText';
import { activeSenpais, upcomingSenpais, galleryPath, pack, type GalleryUnlock } from '../lib/gameData';
import type { UserProfile } from '../lib/engine';
import { IconHeart, IconLock, IconStar } from './uiIcons';

interface Props {
  profile: UserProfile;
  revealedSenpais?: Record<string, boolean>;
  onToggleStar: (id: string) => void;
}

export default function CollectionTab({ profile, revealedSenpais = {}, onToggleStar }: Props) {
  const [subTab, setSubTab] = useState<'gallery' | 'notes'>('gallery');
  const [lightbox, setLightbox] = useState<GalleryUnlock | null>(null);
  const [starOnly, setStarOnly] = useState(false);

  const visibleSenpais = [
    ...activeSenpais,
    ...upcomingSenpais.filter(s => Boolean(revealedSenpais[s.id])),
  ];

  const isGalleryUnlocked = (senpaiId: string, requiredAffection: number, galleryId: string) => {
    const p = profile.senpaiProgress[senpaiId];
    if (!p) return false;
    return p.affection >= requiredAffection || p.unlockedGalleryIds.includes(galleryId);
  };
  const isNoteUnlocked = (noteId: string) =>
    Object.values(profile.senpaiProgress).some(p => p.unlockedCheatSheetIds.includes(noteId));

  const notes = pack.cheatSheets.filter(n =>
    starOnly ? profile.starredCheatSheets.includes(n.id) : true
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#FDF8F3] text-[#18161F]">
      <div className="flex flex-wrap items-center gap-2 px-4 pt-2.5">
        <button
          type="button"
          onClick={() => setSubTab('gallery')}
          className={`type-meta min-h-[44px] min-w-[44px] rounded-full px-4 font-bold transition ${
            subTab === 'gallery'
              ? 'bg-[#92400E] text-white'
              : 'border border-stone-300 bg-white text-[#1F2937]'
          }`}
        >
          生活照圖鑑
        </button>
        <button
          type="button"
          onClick={() => setSubTab('notes')}
          className={`type-meta min-h-[44px] min-w-[44px] rounded-full px-4 font-bold transition ${
            subTab === 'notes'
              ? 'bg-[#92400E] text-white'
              : 'border border-stone-300 bg-white text-[#1F2937]'
          }`}
        >
          手寫秘笈
        </button>
        {subTab === 'notes' && (
          <button
            type="button"
            onClick={() => setStarOnly(v => !v)}
            className={`type-label ml-auto inline-flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-full px-3.5 font-bold transition ${
              starOnly
                ? 'bg-[#BE123C] text-white'
                : 'border border-[#BE123C] bg-white text-[#9F1239]'
            }`}
          >
            <IconStar size={14} filled={starOnly} />
            <span>必睇</span>
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5 pt-3">
        {subTab === 'gallery' && (
          <div className="space-y-5">
            {visibleSenpais.map(s => {
              const aff = profile.senpaiProgress[s.id]?.affection ?? 0;
              const items = s.unlockables ?? [];
              const openCount = items.filter(u =>
                isGalleryUnlocked(s.id, u.requiredAffection, u.gallery.id)
              ).length;
              return (
                <div key={s.id}>
                  <div className="mb-2.5 flex items-baseline justify-between">
                    <h2 className="type-body flex items-center gap-2 font-black text-[#18161F]">
                      <span>{s.name}</span>
                      <span className="type-meta inline-flex items-center gap-1 font-bold text-[#9F1239]">
                        <IconHeart size={14} className="text-[#BE123C]" />
                        <span>{aff}</span>
                      </span>
                    </h2>
                    <span className="type-meta font-bold tabular-nums text-[#4B5563]">
                      {openCount}/{items.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {items.map(u => {
                      const unlocked = isGalleryUnlocked(
                        s.id,
                        u.requiredAffection,
                        u.gallery.id
                      );
                      return (
                        <button
                          key={u.gallery.id}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => setLightbox(u.gallery)}
                          className="relative overflow-hidden rounded-2xl border border-stone-200 bg-[#1A1622] text-left"
                          style={{ aspectRatio: '3 / 4' }}
                        >
                          <img
                            src={galleryPath(u.gallery.image)}
                            alt={u.gallery.title}
                            loading="lazy"
                            decoding="async"
                            className={`h-full w-full object-cover ${
                              unlocked ? '' : 'scale-110 blur-md brightness-50'
                            }`}
                          />
                          {!unlocked && (
                            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/35 px-2 text-center">
                              <IconLock size={20} className="text-[#FAF4E8]" />
                              <span className="type-label inline-flex items-center gap-1 rounded-full bg-[#14121A]/85 px-2.5 py-0.5 font-extrabold tabular-nums text-[#FCD34D]">
                                <IconHeart size={12} className="text-[#FB7185]" />
                                <span>{u.requiredAffection}</span>
                              </span>
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-[#14121A]/85 px-2.5 py-2">
                            <p className="type-label font-bold text-[#FAF4E8]">
                              {u.gallery.title}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {subTab === 'notes' && (
          <div className="space-y-3.5">
            {notes.map(n => {
              const unlocked = isNoteUnlocked(n.id);
              const starred = profile.starredCheatSheets.includes(n.id);
              return (
                <div
                  key={n.id}
                  className={`grid-paper relative rounded-2xl border-2 p-4 shadow-sm ${
                    unlocked ? 'border-amber-400' : 'border-stone-300'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h2 className="type-body font-black text-[#18161F]">{n.title}</h2>
                      <p className="type-meta mb-2.5 mt-0.5 text-[#4B5563]">{n.subtitle}</p>
                      {unlocked ? (
                        <>
                          <div className="space-y-2">
                            {n.formulas.map(f => (
                              <div
                                key={f.label}
                                className="rounded-xl bg-white/85 px-3 py-2"
                              >
                                <div className="type-label font-bold text-[#4B5563]">
                                  {f.label}
                                </div>
                                <div className="type-body-compact mt-0.5 font-semibold text-[#18161F]">
                                  <MathText
                                    text={f.content ?? f.latex ?? ''}
                                    className="hl-marker"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="mt-2.5 space-y-2">
                            {n.trapNotes.map((t, i) => (
                              <div
                                key={i}
                                className="trap-sticky type-meta rounded-xl px-3 py-2 font-semibold text-[#991B1B]"
                              >
                                <MathText text={t} />
                              </div>
                            ))}
                          </div>
                        </>
                      ) : (
                        <p className="type-meta flex items-center justify-center gap-1.5 py-4 text-center font-bold text-[#4B5563]">
                          <IconLock size={15} />
                          <span>好感度 Lv.2 解鎖（答對約 5 題）</span>
                        </p>
                      )}
                    </div>
                    {unlocked && (
                      <button
                        type="button"
                        onClick={() => onToggleStar(n.id)}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-amber-300 bg-white text-[#B45309]"
                        aria-label={starred ? '取消收藏秘笈' : '收藏秘笈'}
                      >
                        <IconStar size={20} filled={starred} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B0914]/92 p-5"
          onClick={() => setLightbox(null)}
        >
          <img
            src={galleryPath(lightbox.image)}
            alt={lightbox.title}
            className="max-h-[60dvh] w-auto rounded-2xl shadow-2xl"
          />
          <h3 className="type-title mt-4 font-black text-[#FAF4E8]">{lightbox.title}</h3>
          <p className="type-body mt-2 max-w-sm text-center text-[#FEF3C7]">
            {lightbox.diary}
          </p>
          <button
            type="button"
            className="type-body-compact mt-5 min-h-[48px] min-w-[120px] rounded-full bg-[#FBBF24] px-6 py-2.5 font-black text-[#14121A]"
            onClick={() => setLightbox(null)}
          >
            關閉
          </button>
        </div>
      )}
    </div>
  );
}
