import { useMemo, useState } from 'react';
import {
  allPoints,
  getQuestionsForPoint,
  getQuestionsForPointUpToTier,
  knowledgeUnits,
  type KnowledgePoint,
} from '../lib/packsData';
import type { Tier, UserKnowledgeState } from '../lib/engine';
import { TIER_CONFIGS } from '../lib/tierLadder';
import {
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconLock,
  IconSearch,
} from './uiIcons';

type FilterMode = 'all' | 'P1A' | 'P1B' | 'P2A' | 'P2B' | 'done';

const uScopeById: Record<string, string> = Object.fromEntries(
  knowledgeUnits.map(u => [u.id, u.paperScope ?? 'P1A'])
);
const SCOPE_LABEL: Record<string, string> = {
  P1A: '卷一甲·範文',
  P1B: '卷一乙·閱讀',
  P2A: '卷二甲·實用寫作',
  P2B: '卷二乙·語文運用',
};

interface Props {
  completedPoints: string[];
  activePointId: string;
  highestUnlockedTier: Tier;
  knowledgeStates: Record<string, UserKnowledgeState>;
  onSelectPoint: (point: KnowledgePoint) => void;
}

export default function KnowledgeMapTab({
  completedPoints,
  activePointId,
  highestUnlockedTier,
  knowledgeStates,
  onSelectPoint,
}: Props) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [query, setQuery] = useState('');
  const [collapsedUnits, setCollapsedUnits] = useState<Record<string, boolean>>({});

  const completedSet = useMemo(() => new Set(completedPoints), [completedPoints]);

  const counts = useMemo(() => {
    const scope: Record<string, number> = { P1A: 0, P1B: 0, P2A: 0, P2B: 0 };
    let playable = 0;
    let done = 0;
    for (const p of allPoints) {
      scope[uScopeById[p.unitId] ?? 'P1A'] = (scope[uScopeById[p.unitId] ?? 'P1A'] ?? 0) + 1;
      playable++;
      if (completedSet.has(p.id)) done++;
    }
    return {
      all: allPoints.length,
      P1A: scope.P1A,
      P1B: scope.P1B,
      P2A: scope.P2A,
      P2B: scope.P2B,
      done,
      playable,
    };
  }, [completedSet]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredUnits = useMemo(() => {
    return knowledgeUnits
      .map(u => {
        const pts = u.points.filter(p => {
          const scope = uScopeById[u.id];
          if (
            (filter === 'P1A' || filter === 'P1B' || filter === 'P2A' || filter === 'P2B') &&
            scope !== filter
          ) {
            return false;
          }
          if (filter === 'done' && !completedSet.has(p.id)) return false;
          if (normalizedQuery) {
            const hay = `${p.name} ${p.cacg} ${p.id} ${u.name}`.toLowerCase();
            if (!hay.includes(normalizedQuery)) return false;
          }
          return true;
        });
        return { ...u, points: pts };
      })
      .filter(u => u.points.length > 0);
  }, [filter, normalizedQuery, completedSet]);

  const toggleUnit = (unitId: string) => {
    setCollapsedUnits(prev => ({ ...prev, [unitId]: !prev[unitId] }));
  };

  const progressPct = counts.playable > 0 ? Math.round((counts.done / counts.playable) * 100) : 0;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#FDF8F3] text-[#18161F]">
      {/* 頂部總覽卡 */}
      <div className="safe-top-pad shrink-0 border-b border-stone-200 bg-white px-4 pb-3 pt-3 shadow-2xs">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="type-title font-black text-[#18161F]">中文科知識地圖</h1>
            <p className="type-meta mt-0.5 text-[#4B5563]">
              {counts.all} 知識點 · 18 單位
            </p>
          </div>
          <div className="shrink-0 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-right">
            <div className="type-body-compact font-black tabular-nums text-[#065F46]">
              {counts.done}/{counts.playable}
            </div>
            <div className="type-label font-bold text-[#047857]">{progressPct}% 完成</div>
          </div>
        </div>

        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-amber-100">
          <div
            className="h-full rounded-full bg-[#059669] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* 搜尋欄（16px 防自動縮放，高度 ≥44px） */}
        <div className="relative mt-2.5">
          <IconSearch
            size={18}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#4B5563]"
          />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="搜尋知識點（如 師說、語譯、修辭）"
            className="type-body-compact min-h-[44px] w-full rounded-xl border border-stone-300 bg-[#FAF7F2] pl-10 pr-3 text-[#18161F] placeholder:text-[#6B7280] outline-none focus:border-[#92400E] focus:bg-white"
          />
        </div>

        {/* 篩選列（2 排整齊換行，零水平溢位，每粒 ≥44×44px，字級 ≥13px） */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          {(
            [
              ['all', `全部 ${counts.all}`],
              ['P1A', `卷一甲 ${counts.P1A}`],
              ['P1B', `卷一乙 ${counts.P1B}`],
              ['P2A', `卷二甲 ${counts.P2A}`],
              ['P2B', `卷二乙 ${counts.P2B}`],
              ['done', `已完成 ${counts.done}`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`type-label min-h-[44px] rounded-xl px-2 font-bold transition ${
                filter === key
                  ? 'bg-[#92400E] text-white shadow-xs'
                  : 'border border-stone-300 bg-stone-100 text-[#1F2937]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 單位知識點列表 */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {filteredUnits.length === 0 ? (
          <div className="type-body mt-8 rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-[#4B5563]">
            未搵到符合條件嘅知識點，請切換篩選或清除搜尋。
          </div>
        ) : (
          <div className="space-y-3 pb-4">
            {filteredUnits.map(u => {
              const isCollapsed =
                filter === 'all' && !normalizedQuery && Boolean(collapsedUnits[u.id]);
              const unitDone = u.points.filter(p => completedSet.has(p.id)).length;
              const unitPlayable = u.points.filter(p => getQuestionsForPoint(p.id).length > 0).length;

              return (
                <div
                  key={u.id}
                  className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleUnit(u.id)}
                    className="flex min-h-[54px] w-full items-center justify-between gap-2 bg-[#FEF3C7]/60 px-3.5 py-2.5 text-left"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="type-label shrink-0 rounded-lg bg-[#92400E] px-2 py-0.5 font-extrabold text-white">
                        U{String(u.unitNumber).padStart(2, '0')}
                      </span>
                      <span className="type-body-compact font-black text-[#18161F]">{u.name}</span>
                      <span className="type-label shrink-0 rounded-full bg-amber-100 px-2 py-0.5 font-bold text-[#92400E]">
                        {SCOPE_LABEL[uScopeById[u.id] ?? 'P1A']}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {unitPlayable > 0 ? (
                        <span className="type-label rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-[#065F46]">
                          {unitDone}/{unitPlayable}
                        </span>
                      ) : (
                        <span className="type-label rounded-full bg-stone-200 px-2.5 py-0.5 font-bold text-[#374151]">
                          待開放
                        </span>
                      )}
                      {isCollapsed ? (
                        <IconChevronRight size={18} className="text-[#374151]" />
                      ) : (
                        <IconChevronDown size={18} className="text-[#374151]" />
                      )}
                    </div>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-stone-100">
                      {u.points.map(p => {
                        const qs = getQuestionsForPoint(p.id);
                        const unlockedQs = getQuestionsForPointUpToTier(p.id, highestUnlockedTier);
                        const hasQuestions = qs.length > 0;
                        const isDone = completedSet.has(p.id);
                        const isActive = p.id === activePointId;
                        const mastery = knowledgeStates[p.id]?.masteryScore;

                        return (
                          <button
                            key={p.id}
                            type="button"
                            data-point-id={p.id}
                            onClick={() => onSelectPoint(p)}
                            className={`flex min-h-[60px] w-full items-start gap-3 px-3.5 py-3 text-left transition active:bg-amber-50 ${
                              isActive
                                ? 'bg-amber-50/80'
                                : hasQuestions
                                  ? 'bg-white'
                                  : 'bg-stone-50/70'
                            }`}
                          >
                            <span
                              aria-label={isDone ? '已完成' : hasQuestions ? '可練習' : '即將推出'}
                              className={`mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                                isDone
                                  ? 'bg-[#059669] text-white'
                                  : hasQuestions
                                    ? 'border-2 border-[#B45309] bg-white text-[#B45309]'
                                    : 'border border-stone-300 bg-stone-200 text-[#4B5563]'
                              }`}
                            >
                              {isDone ? (
                                <IconCheck size={14} />
                              ) : hasQuestions ? (
                                <span className="h-2 w-2 rounded-full bg-[#B45309]" />
                              ) : (
                                <IconLock size={12} />
                              )}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="type-body-compact font-bold text-[#18161F]">
                                {p.name}
                              </div>

                              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                <span
                                  className={`type-label rounded-md px-2 py-0.5 font-extrabold ${
                                    p.levelTier === 'star'
                                      ? 'bg-violet-100 text-[#5B21B6]'
                                      : 'bg-emerald-100 text-[#065F46]'
                                  }`}
                                >
                                  {p.levelTier === 'star' ? '奪星' : '核心'}
                                </span>
                                <span
                                  className={`type-label rounded-full px-2 py-0.5 font-bold ${
                                    hasQuestions
                                      ? 'bg-sky-100 text-[#075985]'
                                      : 'bg-stone-200 text-[#374151]'
                                  }`}
                                >
                                  {hasQuestions
                                    ? `${unlockedQs.length}/${qs.length} 題 · ${TIER_CONFIGS[highestUnlockedTier].code}`
                                    : '即將推出'}
                                </span>
                                {typeof mastery === 'number' && hasQuestions && (
                                  <span className="type-label ml-auto font-bold text-[#374151]">
                                    熟練 {Math.round(mastery * 100)}%
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
