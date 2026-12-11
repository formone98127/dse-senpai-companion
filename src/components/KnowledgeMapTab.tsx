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

type FilterMode = 'all' | 'P1A' | 'P1B' | 'P2A' | 'P2B' | 'done';

// 單位 → 卷別（P1A/P1B/P2A/P2B）
const uScopeById: Record<string, string> = Object.fromEntries(
  knowledgeUnits.map(u => [u.id, u.paperScope ?? 'P1A'])
);
const SCOPE_LABEL: Record<string, string> = {
  P1A: '卷一甲·範文',
  P1B: '卷一乙·閱讀能力',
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
      scope[(uScopeById[p.unitId] ?? 'P1A')] = (scope[(uScopeById[p.unitId] ?? 'P1A')] ?? 0) + 1;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completedSet]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredUnits = useMemo(() => {
    return knowledgeUnits
      .map(u => {
        const pts = u.points.filter(p => {
          const scope = uScopeById[u.id];
          if ((filter === 'P1A' || filter === 'P1B' || filter === 'P2A' || filter === 'P2B') && scope !== filter)
            return false;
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
    <div className="flex h-full flex-col overflow-hidden bg-[#FDF8F3]">
      {/* 頂部總覽卡 */}
      <div className="shrink-0 border-b border-amber-200/70 bg-white/95 px-3.5 pb-2.5 pt-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-extrabold text-gray-900">🗺️ DSE 中文科知識地圖</h1>
            <p className="text-[11px] text-gray-500">
              {counts.all} 個知識點 · 18 單位 · 指定文言篇章＋閱讀＋寫作
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50 px-2.5 py-1 text-right">
            <div className="text-xs font-extrabold text-emerald-700">
              ✅ {counts.done} / {counts.playable}
            </div>
            <div className="text-[10px] font-semibold text-emerald-600">{progressPct}% 完成</div>
          </div>
        </div>

        {/* 進度條 */}
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-amber-100">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* 搜尋欄 */}
        <div className="mt-2">
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="搜尋知識點（如 小學、語譯、師說、修辭）…"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs text-gray-800 outline-none focus:border-amber-400 focus:bg-white"
          />
        </div>

        {/* 篩選徽章列 */}
        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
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
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                filter === key
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 20 單位知識點列表 */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5">
        {filteredUnits.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center text-xs text-gray-500">
            暫時未有符合條件嘅知識點，試下切換篩選或清除搜尋字眼啦～
          </div>
        ) : (
          <div className="space-y-2.5 pb-4">
            {filteredUnits.map(u => {
              const isCollapsed = filter === 'all' && !normalizedQuery && Boolean(collapsedUnits[u.id]);
              const unitDone = u.points.filter(p => completedSet.has(p.id)).length;
              const unitPlayable = u.points.filter(p => getQuestionsForPoint(p.id).length > 0).length;

              return (
                <div
                  key={u.id}
                  className="overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleUnit(u.id)}
                    className="flex w-full items-center justify-between gap-2 bg-amber-50/60 px-3 py-2.5 text-left"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 rounded-lg bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                        U{String(u.unitNumber).padStart(2, '0')}
                      </span>
                      <span className="truncate text-xs font-extrabold text-gray-800">{u.name}</span>
                      <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">
                        {SCOPE_LABEL[uScopeById[u.id] ?? 'P1A']}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 text-[10px] font-bold text-gray-500">
                      {unitPlayable > 0 ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-700">
                          {unitDone}/{unitPlayable} 題點
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500">
                          即將推出
                        </span>
                      )}
                      <span>{isCollapsed ? '▸' : '▾'}</span>
                    </div>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-gray-100">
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
                            className={`flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition active:bg-amber-50 ${
                              isActive
                                ? 'bg-amber-50/70'
                                : hasQuestions
                                  ? 'hover:bg-gray-50'
                                  : 'bg-gray-50/50 opacity-75'
                            }`}
                          >
                            {/* 完成打勾狀態 */}
                            <span
                              aria-label={isDone ? '已完成' : hasQuestions ? '可練習' : '即將推出'}
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                isDone
                                  ? 'bg-emerald-500 text-white'
                                  : hasQuestions
                                    ? 'border-2 border-amber-400 bg-white text-amber-500'
                                    : 'border border-gray-300 bg-gray-100 text-gray-400'
                              }`}
                            >
                              {isDone ? '✓' : hasQuestions ? '•' : '🔒'}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-bold leading-snug text-gray-900">
                                  <span className="mr-1 font-mono text-[10px] text-gray-400">
                                    {p.cacg}
                                  </span>
                                  {p.name}
                                </span>
                                <span
                                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                    hasQuestions
                                      ? 'bg-sky-50 text-sky-700'
                                      : 'bg-gray-100 text-gray-400'
                                  }`}
                                >
                                  {hasQuestions
                                    ? `${unlockedQs.length}/${qs.length} 題 · ≤${TIER_CONFIGS[highestUnlockedTier].code}`
                                    : 'Phase 2'}
                                </span>
                              </div>

                              {/* 徽章列：levelTier（core／star）＋作答狀態 */}
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                <span
                                  className={`rounded-md px-1.5 py-0.5 text-[9px] font-extrabold ${
                                    p.levelTier === 'star'
                                      ? 'bg-violet-100 text-violet-700'
                                      : 'bg-emerald-100 text-emerald-700'
                                  }`}
                                >
                                  {p.levelTier === 'star' ? '⭐ 奪星' : '✦ 核心'}
                                </span>
                                {typeof mastery === 'number' && hasQuestions && (
                                  <span className="ml-auto text-[9px] font-semibold text-gray-400">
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
