import { useEffect, useRef, useState } from 'react';
import MathText from './MathText';

const DURATION_MS = 10_000; // 急救卡閱讀倒數（10 秒）

export interface RemedialCardLine {
  label: string;
  text: string;
}

/**
 * 急救拆解卡 Modal：底部滑出 Bottom Sheet（數據驅動，無需影片）。
 * 顯示 ① 原文高亮句 ② 逐詞拆解對照 ③ 學姐口訣。
 * 進度 ≥ 80% 解鎖「明晒！去做 1 條超簡單確認題」。
 */
export default function RemedialModal({
  title,
  lines = [],
  onDone,
}: {
  title: string;
  lines?: RemedialCardLine[];
  onDone: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const doneRef = useRef(false);

  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => {
      const p = Math.min(1, (performance.now() - start) / DURATION_MS);
      setProgress(p);
      if (p >= 1) window.clearInterval(timer);
    }, 50);
    return () => window.clearInterval(timer);
  }, []);

  const pct = Math.round(progress * 100);
  const remaining = Math.max(0, Math.ceil((DURATION_MS * (1 - progress)) / 1000));
  const canContinue = progress >= 0.8;
  if (canContinue && !doneRef.current) doneRef.current = true;

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/50" onClick={e => e.stopPropagation()}>
      <div className="sheet-enter w-full rounded-t-3xl bg-white p-4 pb-6 shadow-2xl">
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-gray-300" />
        <h3 className="mb-1 text-center text-base font-bold text-gray-800">{title}</h3>
        <p className="mb-2 text-center text-xs text-gray-500">15 秒急救拆解卡 · 剩餘 {remaining} 秒</p>

        {/* 數據驅動急救拆解卡：高亮句＋逐詞拆解＋學姐口訣 */}
        <div className="mb-3 space-y-1.5 rounded-2xl bg-amber-50 p-2.5">
          {lines.length > 0 ? (
            lines.map((l, i) => (
              <div key={i} className="flex items-baseline gap-2">
                <span className="shrink-0 rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-black text-amber-900">
                  {l.label}
                </span>
                <span className="min-w-0 text-[12.5px] font-semibold leading-snug text-gray-800">
                  <MathText text={l.text} />
                </span>
              </div>
            ))
          ) : (
            <p className="text-[12.5px] font-semibold text-gray-700">深呼吸，睇清楚字詞本義同上下文，再逐一排走錯嘅選項！</p>
          )}
        </div>

        <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-gray-200">
          <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-100" style={{ width: `${pct}%` }} />
        </div>

        <button
          type="button"
          disabled={!canContinue}
          onClick={onDone}
          className={`w-full rounded-xl py-3 text-base font-bold transition ${
            canContinue ? 'bg-emerald-500 text-white active:scale-98' : 'bg-gray-200 text-gray-400'
          }`}
        >
          {canContinue ? '明晒！去做 1 條超簡單確認題 ✅' : `睇埋少少先（${pct}% / 80% 解鎖）`}
        </button>
      </div>
    </div>
  );
}
