import { useEffect, useRef, useState } from 'react';

const DURATION_MS = 10_000; // 模擬 45 秒教學片 → 10 秒倒數示範

/**
 * 急救動畫 Modal：底部滑出 Bottom Sheet。
 * 無實體 MP4 時，內建動態 SVG 拋物線判別式 Δ<0 視覺示範 + 10 秒倒數。
 * 播放進度 ≥ 80% 解鎖「明晒！去做 1 條超簡單確認題」。
 */
export default function RemedialModal({ title, onDone }: { title: string; onDone: () => void }) {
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
        <p className="mb-2 text-center text-xs text-gray-500">45 秒視覺拆解（示範版 10 秒）· 剩餘 {remaining} 秒</p>

        {/* 動態 SVG：拋物線 y = x² + Δ 上落掃，展示 Δ 由 >0 變 <0（冇實根） */}
        <div className="mb-3 rounded-2xl bg-amber-50 p-2">
          <svg viewBox="0 0 320 180" className="h-40 w-full">
            <line x1="20" y1="90" x2="300" y2="90" stroke="#92400e" strokeWidth="2" />
            <line x1="160" y1="10" x2="160" y2="170" stroke="#d4d4d8" strokeWidth="1" strokeDasharray="4 4" />
            <text x="290" y="105" fontSize="12" fill="#92400e">x</text>
            <text x="168" y="20" fontSize="12" fill="#a1a1aa">y</text>
            {/* 拋物線 d 由 3 段貝茲近似：Δ>0（兩交點）→ Δ=0 → Δ<0（浮起冇交點） */}
            <path fill="none" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" d="M 60 160 Q 160 100 260 160">
              <animate
                attributeName="d"
                dur="9s"
                repeatCount="indefinite"
                values="M 60 150 Q 160 130 260 150;
                        M 60 150 Q 160 110 260 150;
                        M 60 140 Q 160 60  260 140;
                        M 60 150 Q 160 130 260 150"
              />
            </path>
            <text x="22" y="30" fontSize="13" fontWeight="bold" fill="#b45309">Δ：兩交點 → 相切 → 冇交點</text>
            <text x="22" y="50" fontSize="13" fill="#dc2626" fontWeight="bold">
              沒有實根 ⇒ Δ &lt; 0
            </text>
          </svg>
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
