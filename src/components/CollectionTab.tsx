import { useCallback, useMemo, useState } from 'react';
import MathText from './MathText';
import GalleryLightbox, { type LightboxPhoto } from './GalleryLightbox';
import { roster, galleryPath, pack } from '../lib/gameData';
import type { UserProfile } from '../lib/engine';
import {
  ALL_REWARD_ITEMS,
  REWARD_ITEM_BY_ID,
  REWARD_TIERS,
  REWARD_TIER_LABELS,
  getAllCollectedGalleryIds,
  getRewardPool,
  getTierPoolProgress,
  type RewardPoolItem,
  type RewardTier,
} from '../lib/rewardBag';
import { IconHeart, IconLock, IconStar } from './uiIcons';

interface Props {
  profile: UserProfile;
  currentTier?: RewardTier;
  highestUnlockedTier?: RewardTier;
  revealedSenpais?: Record<string, boolean>;
  onToggleStar: (id: string) => void;
}

export default function CollectionTab({
  profile,
  currentTier = 0,
  highestUnlockedTier = 0,
  onToggleStar,
}: Props) {
  const [subTab, setSubTab] = useState<'gallery' | 'notes'>('gallery');
  const [selectedPool, setSelectedPool] = useState<RewardTier | 'all'>(currentTier);
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [starOnly, setStarOnly] = useState(false);

  const collectedIds = useMemo(() => getAllCollectedGalleryIds(profile), [profile]);

  const activeTierForProgress: RewardTier =
    selectedPool === 'all' ? currentTier : selectedPool;

  const poolStats = useMemo(
    () => getTierPoolProgress(activeTierForProgress, collectedIds),
    [activeTierForProgress, collectedIds]
  );

  const totalCollectedAll = useMemo(
    () => ALL_REWARD_ITEMS.reduce((acc, item) => acc + (collectedIds.has(item.id) ? 1 : 0), 0),
    [collectedIds]
  );
  const totalPhotosAll = ALL_REWARD_ITEMS.length;

  const activePoolItems = useMemo<RewardPoolItem[]>(() => {
    if (selectedPool === 'all') return [];
    return getRewardPool(selectedPool).items;
  }, [selectedPool]);

  const isGalleryUnlocked = useCallback(
    (_senpaiId: string, _requiredAffection: number, galleryId: string) => {
      return collectedIds.has(galleryId);
    },
    [collectedIds]
  );

  const unlockedPhotos = useMemo<LightboxPhoto[]>(() => {
    const sourceItems =
      selectedPool === 'all' ? ALL_REWARD_ITEMS : getRewardPool(selectedPool).items;
    return sourceItems
      .filter(item => collectedIds.has(item.id))
      .map(item => ({
        id: item.id,
        title: item.gallery.title,
        image: item.gallery.image,
        diary: item.gallery.diary,
        senpaiName: item.photoCode,
      }));
  }, [selectedPool, collectedIds]);

  const lightboxIndex = useMemo(
    () => (lightboxId ? unlockedPhotos.findIndex(item => item.id === lightboxId) : -1),
    [lightboxId, unlockedPhotos]
  );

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
          <div className="space-y-4">
            {/* 分層獎勵池收藏進度卡：清晰展示「已收集 X / N（本池）」 */}
            <section
              data-testid="gallery-pool-progress-card"
              className="rounded-2xl border border-amber-300/80 bg-white p-3.5 shadow-sm"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="type-label inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 font-extrabold text-[#92400E]">
                    {poolStats.label}
                  </span>
                  <p
                    data-testid="gallery-pool-progress-text"
                    className="type-body mt-1 font-black tabular-nums text-[#18161F]"
                  >
                    {`已收集 ${poolStats.collected} / ${poolStats.total}（本池）`}
                  </p>
                </div>
                <div className="text-right">
                  <span
                    data-testid="gallery-pool-rare-progress"
                    className="type-label inline-flex items-center rounded-full border border-amber-400 bg-amber-50 px-2.5 py-0.5 font-extrabold tabular-nums text-[#92400E]"
                  >
                    {`★ 稀有 ${poolStats.rareCollected}/${poolStats.rareTotal}`}
                  </span>
                  <p className="type-label mt-1 font-bold tabular-nums text-[#4B5563]">
                    {poolStats.remaining > 0
                      ? `尚餘 ${poolStats.remaining} 張未見`
                      : '本池已全數收集！'}
                  </p>
                </div>
              </div>

              <div
                role="progressbar"
                aria-label={`${poolStats.label}收藏進度`}
                aria-valuemin={0}
                aria-valuemax={poolStats.total}
                aria-valuenow={poolStats.collected}
                className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-stone-200"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FBBF24] transition-[width] duration-300"
                  style={{ width: `${Math.max(poolStats.collected > 0 ? 6 : 0, poolStats.pct)}%` }}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-[#4B5563]">
                <span className="type-label font-bold">切換獎勵池</span>
                <span className="type-label font-bold tabular-nums">
                  {`全圖鑑 ${totalCollectedAll} / ${totalPhotosAll}`}
                </span>
              </div>

              {/* L0–L4 ＋ 全部 切換列（每鍵 ≥44px 高、字級 ≥13px） */}
              <div
                data-testid="gallery-pool-filter-bar"
                className="mt-2 grid grid-cols-6 gap-1.5"
              >
                {REWARD_TIERS.map(t => {
                  const active = selectedPool === t;
                  const unlockedTier = t <= highestUnlockedTier;
                  return (
                    <button
                      key={t}
                      type="button"
                      data-testid={`gallery-pool-tab-${t}`}
                      onClick={() => setSelectedPool(t)}
                      aria-label={`${REWARD_TIER_LABELS[t].label}${unlockedTier ? '' : '（未達關卡）'}`}
                      className={`type-label flex min-h-[44px] items-center justify-center rounded-xl px-1 font-black transition active:scale-95 ${
                        active
                          ? 'bg-[#92400E] text-white shadow-sm'
                          : unlockedTier
                            ? 'border border-stone-300 bg-[#FDF8F3] text-[#18161F]'
                            : 'border border-stone-200 bg-stone-100 text-[#6B7280]'
                      }`}
                    >
                      {REWARD_TIER_LABELS[t].code}
                    </button>
                  );
                })}
                <button
                  type="button"
                  data-testid="gallery-pool-tab-all"
                  onClick={() => setSelectedPool('all')}
                  className={`type-label flex min-h-[44px] items-center justify-center rounded-xl px-1 font-black transition active:scale-95 ${
                    selectedPool === 'all'
                      ? 'bg-[#92400E] text-white shadow-sm'
                      : 'border border-stone-300 bg-[#FDF8F3] text-[#18161F]'
                  }`}
                >
                  全部
                </button>
              </div>
            </section>

            {/* 本池視圖（L0–L4）：展示本池 8 位學姐全數卡片 */}
            {selectedPool !== 'all' ? (
              <div className="grid grid-cols-2 gap-3" data-testid={`gallery-pool-grid-L${selectedPool}`}>
                {activePoolItems.map(item => {
                  const unlocked = collectedIds.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!unlocked}
                      data-testid={`gallery-card-${item.id}`}
                      data-unlocked={unlocked ? 'true' : 'false'}
                      data-rarity={item.isRare ? 'rare' : 'normal'}
                      onClick={() => setLightboxId(item.id)}
                      className={`relative overflow-hidden rounded-2xl bg-[#1A1622] text-left ${
                        item.isRare
                          ? 'reward-rare-gold-card'
                          : 'border border-stone-200'
                      }`}
                      style={{ aspectRatio: '3 / 4' }}
                    >
                      <img
                        src={galleryPath(item.gallery.image)}
                        alt={`${item.photoCode} ${item.gallery.title}`}
                        loading="lazy"
                        decoding="async"
                        className={`h-full w-full object-cover ${
                          unlocked ? '' : 'scale-110 blur-md brightness-50'
                        }`}
                      />
                      {item.isRare && (
                        <span className="type-label pointer-events-none absolute right-2 top-2 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FEF08A] to-[#F59E0B] px-2 py-0.5 font-black text-[#14121A] shadow">
                          ★ 稀有
                        </span>
                      )}
                      {!unlocked && (
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/35 px-2 text-center">
                          <IconLock size={20} className="text-[#FAF4E8]" />
                          <span className="type-label inline-flex items-center gap-1 rounded-full bg-[#14121A]/85 px-2.5 py-0.5 font-extrabold tabular-nums text-[#FCD34D]">
                            <span>{item.isRare ? '稀有解鎖' : '答題解鎖'}</span>
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-[#14121A]/88 px-2.5 py-2">
                        <p className="type-label font-black tabular-nums text-[#FDE68A]">
                          {item.photoCode}
                        </p>
                        <p className="type-label truncate font-bold text-[#FAF4E8]">
                          {item.gallery.title}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              /* 全圖鑑視圖：按 8 位學姐分組列出全部 96 張 */
              <div className="space-y-5">
                {roster.map(s => {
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
                          const meta = REWARD_ITEM_BY_ID[u.gallery.id];
                          const isRare = Boolean(meta?.isRare);
                          return (
                            <button
                              key={u.gallery.id}
                              type="button"
                              disabled={!unlocked}
                              data-testid={`gallery-card-${u.gallery.id}`}
                              data-unlocked={unlocked ? 'true' : 'false'}
                              data-rarity={isRare ? 'rare' : 'normal'}
                              onClick={() => setLightboxId(u.gallery.id)}
                              className={`relative overflow-hidden rounded-2xl bg-[#1A1622] text-left ${
                                isRare
                                  ? 'reward-rare-gold-card'
                                  : 'border border-stone-200'
                              }`}
                              style={{ aspectRatio: '3 / 4' }}
                            >
                              <img
                                src={galleryPath(u.gallery.image)}
                                alt={meta ? `${meta.photoCode} ${u.gallery.title}` : u.gallery.title}
                                loading="lazy"
                                decoding="async"
                                className={`h-full w-full object-cover ${
                                  unlocked ? '' : 'scale-110 blur-md brightness-50'
                                }`}
                              />
                              {isRare && (
                                <span className="type-label pointer-events-none absolute right-2 top-2 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FEF08A] to-[#F59E0B] px-2 py-0.5 font-black text-[#14121A] shadow">
                                  ★ 稀有
                                </span>
                              )}
                              {!unlocked && (
                                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/35 px-2 text-center">
                                  <IconLock size={20} className="text-[#FAF4E8]" />
                                  <span className="type-label inline-flex items-center gap-1 rounded-full bg-[#14121A]/85 px-2.5 py-0.5 font-extrabold tabular-nums text-[#FCD34D]">
                                    <span>
                                      {meta ? `${REWARD_TIER_LABELS[meta.tier].code} 解鎖` : '答題解鎖'}
                                    </span>
                                  </span>
                                </div>
                              )}
                              <div className="absolute inset-x-0 bottom-0 bg-[#14121A]/88 px-2.5 py-2">
                                {meta && (
                                  <p className="type-label font-black tabular-nums text-[#FDE68A]">
                                    {meta.photoCode}
                                  </p>
                                )}
                                <p className="type-label truncate font-bold text-[#FAF4E8]">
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

      {lightboxIndex >= 0 && (
        <GalleryLightbox
          items={unlockedPhotos}
          index={lightboxIndex}
          onIndexChange={nextIdx => {
            const next = unlockedPhotos[nextIdx];
            if (next) setLightboxId(next.id);
          }}
          onClose={() => setLightboxId(null)}
        />
      )}
    </div>
  );
}
