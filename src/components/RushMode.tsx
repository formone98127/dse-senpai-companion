import { useState, useEffect, useRef, useCallback } from 'react';
import MathText from './MathText';
import { spritePath, spriteObjectPosition, type Senpai } from '../lib/gameData';

export interface RushQuestion {
  id: string;
  stem: string;
  hint: string;
  options: { id: string; text: string; isCorrect: boolean }[];
}

interface RushModeProps {
  runId: number;
  questions: RushQuestion[];
  senpai: Senpai;
  rotationKey: string;
  turnQuestionCount: number;
  questionsPerTurn: number;
  silhouetteSrc: string;
  silhouettePos: string;
  affection: number;
  totalAffection: number;
  pb: number;
  active: boolean;
  onAnswer: (isCorrect: boolean) => void;
  onTimeUp: (correctCount: number) => void;
}

export const RUSH_DURATION_MS = 30_000;
export const RUSH_AFFECTION_PER_HIT = 2;

function pickRandomQuestion(
  questions: RushQuestion[],
  prevId?: string
): { q: RushQuestion; opts: RushQuestion['options'] } {
  const pool =
    questions.length > 1 && prevId
      ? questions.filter(q => q.id !== prevId)
      : questions;
  const q = pool[Math.floor(Math.random() * pool.length)];
  const opts = [...q.options];
  for (let i = opts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [opts[i], opts[j]] = [opts[j], opts[i]];
  }
  return { q, opts };
}

/** ★3 狂熱快閃：30 秒連續出題、+2 好感即時入帳、頂部紅→黃計時條、最後 5 秒震屏 */
export default function RushMode({
  runId,
  questions,
  senpai,
  rotationKey,
  turnQuestionCount,
  questionsPerTurn,
  silhouetteSrc,
  silhouettePos,
  affection,
  totalAffection,
  pb,
  active,
  onAnswer,
  onTimeUp,
}: RushModeProps) {
  const [timeLeftMs, setTimeLeftMs] = useState(RUSH_DURATION_MS);
  const [correctCount, setCorrectCount] = useState(0);
  const [roundItem, setRoundItem] = useState(() => pickRandomQuestion(questions));
  const [flash, setFlash] = useState<{ optId: string; isCorrect: boolean } | null>(null);
  const [floatHit, setFloatHit] = useState<number | null>(null);

  const correctRef = useRef(0);
  const settledRef = useRef(false);
  const nextTimerRef = useRef<number | null>(null);
  const floatSeqRef = useRef(0);
  const onTimeUpRef = useRef(onTimeUp);
  onTimeUpRef.current = onTimeUp;

  // 新一局開始：重設倒數與題目
  useEffect(() => {
    if (!active) return;
    if (nextTimerRef.current) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    settledRef.current = false;
    correctRef.current = 0;
    setCorrectCount(0);
    setFlash(null);
    setFloatHit(null);
    setTimeLeftMs(RUSH_DURATION_MS);
    setRoundItem(pickRandomQuestion(questions));

    const deadline = performance.now() + RUSH_DURATION_MS;
    const id = window.setInterval(() => {
      const rem = Math.max(0, deadline - performance.now());
      setTimeLeftMs(rem);
      if (rem <= 0 && !settledRef.current) {
        settledRef.current = true;
        window.clearInterval(id);
        onTimeUpRef.current(correctRef.current);
      }
    }, 50);

    return () => {
      window.clearInterval(id);
      if (nextTimerRef.current) {
        window.clearTimeout(nextTimerRef.current);
        nextTimerRef.current = null;
      }
    };
  }, [runId, active, questions]);

  const handleAnswer = useCallback(
    (optId: string) => {
      if (!active || settledRef.current || flash) return;
      const opt = roundItem.opts.find(o => o.id === optId);
      if (!opt) return;

      setFlash({ optId, isCorrect: opt.isCorrect });

      if (opt.isCorrect) {
        correctRef.current += 1;
        setCorrectCount(correctRef.current);
        const seq = ++floatSeqRef.current;
        setFloatHit(seq);
        window.setTimeout(() => setFloatHit(cur => (cur === seq ? null : cur)), 700);
      }
      onAnswer(opt.isCorrect);

      const currentId = roundItem.q.id;
      nextTimerRef.current = window.setTimeout(() => {
        nextTimerRef.current = null;
        if (settledRef.current) return;
        setFlash(null);
        setRoundItem(pickRandomQuestion(questions, currentId));
      }, opt.isCorrect ? 150 : 210);
    },
    [active, flash, roundItem, onAnswer, questions]
  );

  const pct = Math.max(0, Math.min(100, (timeLeftMs / RUSH_DURATION_MS) * 100));
  const secText = (timeLeftMs / 1000).toFixed(1);
  const isLastFive = active && timeLeftMs > 0 && timeLeftMs <= 5000;
  const isMystery = senpai.status === 'coming_soon';
  const spriteMood = flash?.isCorrect ? 'AMAZED_COMBO' : 'DEFAULT';
  const stageBg = isMystery
    ? 'linear-gradient(180deg, #E0E7FF 0%, #EDE9FE 52%, #fdf8f3 100%)'
    : `linear-gradient(180deg, ${senpai.badgeBg ?? '#FEF3C7'} 0%, #fdf8f3 100%)`;

  return (
    <div
      data-testid="rush-mode"
      className={`flex min-h-0 flex-1 flex-col overflow-hidden ${isLastFive ? 'rush-shake' : ''}`}
    >
      {/* 頂部計時條：紅→黃漸變 */}
      <div className="h-2.5 w-full shrink-0 overflow-hidden bg-gray-200">
        <div
          data-testid="rush-timer-bar"
          className="h-full bg-gradient-to-r from-rose-600 via-orange-500 to-amber-300 transition-[width] duration-75 ease-linear"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* 快閃狀態列 */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 px-3">
        <div className="flex items-center gap-1.5">
          <span
            data-testid="rush-timer-text"
            className={`rounded-full px-2.5 py-1 text-xs font-black tabular-nums shadow-xs ${
              isLastFive
                ? 'animate-pulse bg-rose-600 text-white'
                : 'bg-white text-rose-600'
            }`}
          >
            ⏱ {secText}s
          </span>
          <span
            data-testid="rush-double-badge"
            className={`rounded-full bg-gradient-to-r from-amber-500 to-rose-500 px-2 py-0.5 text-[11px] font-black text-white shadow-xs ${
              isLastFive ? 'scale-105 animate-pulse' : ''
            }`}
          >
            ⚡×2
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-bold">
          <span data-testid="rush-score" className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-700">
            ✓ {correctCount}
          </span>
          <span className="rounded-full bg-amber-50 px-2 py-1 text-[11px] text-amber-700">
            🏆 {pb}
          </span>
          <span className="rounded-full bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-500">
            💞 {totalAffection}♥
          </span>
        </div>
      </header>

      {/* 精簡學姐應援舞台（跟隨每 2 題輪流考） */}
      <section
        className="relative min-h-[110px] flex-[1_1_22dvh] max-h-[24dvh] overflow-hidden rounded-t-3xl"
        style={{ background: stageBg }}
      >
        <div key={rotationKey} className="stage-fade absolute inset-0">
          {isMystery ? (
            <div className="mystery-silhouette-wrap absolute inset-0">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-300/40 blur-2xl"
              />
              <img
                src={silhouetteSrc}
                alt={`${senpai.name}（神秘突襲官）`}
                className="sprite-img mystery-silhouette absolute inset-0 h-full w-full"
                style={{ objectPosition: silhouettePos, filter: 'brightness(0) contrast(1.2)' }}
              />
            </div>
          ) : (
            <img
              src={spritePath(senpai, spriteMood)}
              alt={senpai.name}
              className="sprite-img absolute inset-0 h-full w-full"
              style={{ objectPosition: spriteObjectPosition(senpai.id, spriteMood) }}
            />
          )}
        </div>
        <div className="absolute left-3 top-2 z-10 flex items-center gap-1.5">
          <span
            data-testid="rush-senpai-badge"
            className={`rounded-full px-2 py-0.5 text-[10px] font-black shadow-xs ${
              isMystery ? 'bg-gray-900/85 text-amber-300' : 'bg-white/90 text-gray-800'
            }`}
          >
            {isMystery ? `? 神秘突襲：${senpai.name}` : `👤 ${senpai.name} 學姐`} ({turnQuestionCount + 1}/{questionsPerTurn})
          </span>
          <span className="rounded-full bg-white/85 px-1.5 py-0.5 text-[10px] font-bold text-rose-500 shadow-xs">
            {affection} ♥
          </span>
        </div>
        <div className="absolute inset-x-3 bottom-1.5 z-10 flex items-center justify-between rounded-2xl bg-white/90 px-3 py-1.5 shadow backdrop-blur-xs">
          <p className="text-xs font-bold text-gray-800">
            {isLastFive
              ? `🔥 最後 5 秒衝刺！${senpai.name} 幫你打氣！`
              : isMystery
                ? `🕶️ 神秘突襲官 ${senpai.name} 出題！答完 2 題送 🎁 獎券！`
                : `⚡ 狂熱快閃：答啱即刻 +${RUSH_AFFECTION_PER_HIT}♥，每 2 題換學姐！`}
          </p>
        </div>
        {floatHit !== null && (
          <span
            key={floatHit}
            className="affection-float absolute right-4 top-3 text-base font-black text-rose-500"
          >
            +{RUSH_AFFECTION_PER_HIT} ♥ ⚡×2
          </span>
        )}
      </section>

      {/* 題目卡 */}
      <section className="flex max-h-[30%] min-h-0 shrink-0 flex-col px-3 py-2">
        <div className="flex min-h-[82px] max-h-full flex-col overflow-hidden rounded-2xl border-2 border-amber-300 bg-white p-3 shadow">
          <div className="mb-1 flex shrink-0 items-center justify-between">
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-700">
              ⚡ 快閃速答 · {roundItem.q.id}
            </span>
            <span className="text-[10px] font-bold text-gray-400">無 SPAM 限制</span>
          </div>
          <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto text-[15px] leading-relaxed text-gray-900">
            <MathText text={roundItem.q.stem} />
          </div>
        </div>
      </section>

      {/* 選項區 */}
      <section className="flex min-h-0 flex-[1_0_auto] flex-col justify-center px-3 pb-2 pt-0.5">
        <div className="grid grid-cols-1 gap-2">
          {roundItem.opts.map(o => {
            const isPicked = flash?.optId === o.id;
            const cls = isPicked
              ? o.isCorrect
                ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                : 'border-rose-400 bg-rose-50 text-rose-600'
              : 'border-gray-200 bg-white text-gray-800 shadow-xs';
            return (
              <button
                key={o.id}
                type="button"
                data-testid="rush-option"
                data-correct={o.isCorrect ? 'true' : 'false'}
                disabled={!active || !!flash}
                onClick={() => handleAnswer(o.id)}
                className={`flex min-h-[48px] max-h-[64px] items-center justify-center overflow-auto rounded-xl border-2 px-3 py-2.5 text-center text-base font-bold leading-tight transition active:scale-97 ${cls}`}
              >
                <MathText text={o.text} />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
