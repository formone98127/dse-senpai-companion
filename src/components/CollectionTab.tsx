import { useState } from 'react';
import MathText from './MathText';
import { activeSenpais, upcomingSenpais, galleryPath, pack, type GalleryUnlock } from '../lib/gameData';
import type { UserProfile } from '../lib/engine';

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

  const notes = pack.cheatSheets.filter(n => (starOnly ? profile.starredCheatSheets.includes(n.id) : true));

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center gap-2 px-4 pt-2">
        <button
          type="button"
          onClick={() => setSubTab('gallery')}
          className={`rounded-full px-4 py-1.5 text-sm font-bold ${subTab === 'gallery' ? 'bg-amber-500 text-white' : 'bg-white text-gray-600 border'}`}
        >
          📸 生活照圖鑑
        </button>
        <button
          type="button"
          onClick={() => setSubTab('notes')}
          className={`rounded-full px-4 py-1.5 text-sm font-bold ${subTab === 'notes' ? 'bg-amber-500 text-white' : 'bg-white text-gray-600 border'}`}
        >
          📝 手寫秘笈
        </button>
        {subTab === 'notes' && (
          <button
            type="button"
            onClick={() => setStarOnly(v => !v)}
            className={`ml-auto rounded-full px-3 py-1.5 text-xs font-bold ${starOnly ? 'bg-rose-500 text-white' : 'bg-white text-rose-400 border border-rose-300'}`}
          >
            ⭐ 考前必睇
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-3">
        {subTab === 'gallery' && (
          <div className="space-y-4">
            {visibleSenpais.map(s => {
              const aff = profile.senpaiProgress[s.id]?.affection ?? 0;
              const items = s.unlockables ?? [];
              const openCount = items.filter(u => isGalleryUnlocked(s.id, u.requiredAffection, u.gallery.id)).length;
              return (
                <div key={s.id}>
                  <div className="mb-2 flex items-baseline justify-between">
                    <h3 className="text-sm font-bold text-gray-800">
                      {s.name} <span className="text-xs font-normal text-rose-500">{aff} ♥</span>
                    </h3>
                    <span className="text-[11px] font-semibold tabular-nums text-gray-500">
                      {openCount}/{items.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {items.map(u => {
                      const unlocked = isGalleryUnlocked(s.id, u.requiredAffection, u.gallery.id);
                      return (
                        <button
                          key={u.gallery.id}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => setLightbox(u.gallery)}
                          className="relative overflow-hidden rounded-xl border border-gray-200 bg-white"
                          style={{ aspectRatio: '3 / 4' }}
                        >
                          <img
                            src={galleryPath(u.gallery.image)}
                            alt={u.gallery.title}
                            loading="lazy"
                            decoding="async"
                            className={`h-full w-full object-cover ${unlocked ? '' : 'scale-110 blur-md brightness-50'}`}
                          />
                          {!unlocked && (
                            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-black/25 px-1 text-center">
                              <span className="text-base leading-none">🔒</span>
                              <span className="rounded-full bg-black/65 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-amber-300">
                                {u.requiredAffection} ♥
                              </span>
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-black/55 px-1.5 py-1 text-left">
                            <p className="truncate text-[10px] font-bold text-white">{u.gallery.title}</p>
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
          <div className="space-y-3">
            {notes.map(n => {
              const unlocked = isNoteUnlocked(n.id);
              const starred = profile.starredCheatSheets.includes(n.id);
              return (
                <div key={n.id} className={`grid-paper relative rounded-xl border-2 p-3 shadow ${unlocked ? 'border-amber-300' : 'border-gray-300 opacity-60'}`}>
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-gray-800">{n.title}</h3>
                      <p className="mb-2 text-[10px] text-gray-500">{n.subtitle}</p>
                      {unlocked ? (
                        <>
                          <div className="space-y-1">
                            {n.formulas.map(f => (
                              <div key={f.label} className="flex items-baseline gap-2 rounded bg-white/60 px-2 py-1">
                                <span className="w-[46%] shrink-0 text-[11px] leading-tight text-gray-600">{f.label}</span>
                                <span className="overflow-x-auto text-sm">
                                  <MathText text={f.content ?? f.latex ?? ''} className="hl-marker" />
                                </span>
                              </div>
                            ))}
                          </div>
                          <div className="mt-2 space-y-1.5">
                            {n.trapNotes.map((t, i) => (
                              <div key={i} className="trap-sticky rounded-md px-2 py-1.5 text-[11px] leading-snug text-red-700">
                                <MathText text={t} />
                              </div>
                            ))}
                          </div>
                        </>
                      ) : (
                        <p className="py-4 text-center text-xs text-gray-400">🔒 好感度 Lv.2 解鎖（答對約 5 題）</p>
                      )}
                    </div>
                    {unlocked && (
                      <button
                        type="button"
                        onClick={() => onToggleStar(n.id)}
                        className="shrink-0 text-lg leading-none"
                        aria-label="star"
                      >
                        {starred ? '⭐' : '☆'}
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
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-6" onClick={() => setLightbox(null)}>
          <img src={galleryPath(lightbox.image)} alt={lightbox.title} className="max-h-[65%] w-auto rounded-2xl" />
          <h3 className="mt-4 text-base font-bold text-white">{lightbox.title}</h3>
          <p className="mt-2 max-w-xs text-center text-sm leading-relaxed text-amber-100">📖 {lightbox.diary}</p>
          <button type="button" className="mt-5 rounded-full bg-white/20 px-6 py-2 text-sm text-white" onClick={() => setLightbox(null)}>
            關閉
          </button>
        </div>
      )}
    </div>
  );
}
