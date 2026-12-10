import { useState, useEffect, useRef, useCallback } from 'react';
import MathText from './MathText';
import RollingNumber from './RollingNumber';
import { spritePath, spriteObjectPosition, type Senpai } from '../lib/gameData';

export interface RushQuestion {
  id: string;
  stem: string;
  hint: string;
  options: { id: string; text: string; isCorrect: boolean }[];
}

export interface RushRevealedSprite {
  src: string;
  pos: string;
  filter?: string;
  tint?: string;
  isFallback: boolean;
  accentColor: string;
  personaTag: string;
}

interface RushModeProps {
  runId: number;
  questions: RushQuestion[];
  senpai: Senpai;
  isRevealed?: boolean;
  revealedSprite?: RushRevealedSprite;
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

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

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

/** ★3 狂熱快閃：30 秒連續出題、+2 好感即時入帳、暖金計時軌、最後 5 秒紅呼吸震屏 */
export default function RushMode({
  runId,
  questions,
  senpai,
  isRevealed = false,
  revealedSprite,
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
  const isUnrevealedMystery = senpai.status === 'coming_soon' && !isRevealed;
  const isRevealedNewSenpai = senpai.status === 'coming_soon' && isRevealed && !!revealedSprite;
  const spriteMood = flash?.isCorrect ? 'AMAZED_COMBO' : 'DEFAULT';

  return (
    <div
      data-testid="rush-mode"
      className={`relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden ${isLastFive ? 'rush-shake' : ''}`}
    >
      {/* 最後 5 秒紅呼吸外框光暈 */}
      {isLastFive && <div aria-hidden="true" className="rush-last5-vignette absolute inset-0 z-30" />}

      {/* 頂部暖金計時軌（0 0 8px #FFB85C） */}
      <div className="relative z-20 h-2 w-full shrink-0 overflow-hidden bg-[#241E30]">
        <div
          data-testid="rush-timer-bar"
          className={`h-full transition-[width] duration-75 ease-linear ${
            isLastFive ? 'rush-gold-track--danger' : 'rush-gold-track'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* 舞台（含疊頂快閃毛玻璃單行狀態列） */}
      <section className="relative h-[clamp(220px,36dvh,300px)] w-full shrink-0 overflow-hidden bg-[#14121A]">
        {/* 疊頂毛玻璃單行狀態列 */}
        <header className="night-top-hud absolute inset-x-0 top-0 z-20 flex h-10 items-center justify-between gap-2 px-3">
          <div className="flex items-center gap-1.5">
            <span
              data-testid="rush-timer-text"
              className={`text-xs font-black tabular-nums ${
                isLastFive ? 'text-rose-400' : 'text-[#FFB85C]'
              }`}
            >
              ⏱ {secText}s
            </span>
            <span
              data-testid="rush-double-badge"
              className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-black leading-none ${
                isLastFive
                  ? 'border-rose-400/70 bg-rose-500/25 text-rose-200'
                  : 'border-[#FFB85C]/50 bg-[#FFB85C]/15 text-[#FFD79A]'
              }`}
            >
              ⚡×2
            </span>
            <span
              data-testid="rush-senpai-badge"
              className="truncate text-[11px] font-semibold text-[#F8F4EC]/85"
            >
              {isUnrevealedMystery ? '❓ 神秘學姐' : senpai.name}·{turnQuestionCount + 1}/{questionsPerTurn}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-[11px] font-bold">
            <span data-testid="rush-score" className="text-emerald-300 tabular-nums">
              ✓<RollingNumber value={correctCount} />
            </span>
            <span className="text-[#FFB85C] tabular-nums">🏆{pb}</span>
            <span className="text-rose-300 tabular-nums">♥{totalAffection}</span>
          </div>
        </header>

        <div key={rotationKey} className="stage-fade absolute inset-0">
          {isUnrevealedMystery ? (
            <div className="mystery-silhouette-wrap absolute inset-0">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(99,102,241,0.34) 0%, rgba(99,102,241,0.08) 52%, transparent 74%)',
                }}
              />
              <img
                src={silhouetteSrc}
                alt="神秘學姐剪影"
                className="sprite-img mystery-silhouette absolute inset-0 h-full w-full"
                style={{ objectPosition: silhouettePos, filter: 'brightness(0) contrast(1.2)' }}
              />
            </div>
          ) : isRevealedNewSenpai && revealedSprite ? (
            <>
              <img
                src={revealedSprite.src}
                alt={senpai.name}
                className="sprite-img absolute inset-0 h-full w-full"
                style={{
                  objectPosition: revealedSprite.pos,
                  filter: revealedSprite.filter,
                }}
              />
              {revealedSprite.tint && (
                <div
                  aria-hidden="true"
                  className="stage-temp-tint pointer-events-none absolute inset-0 z-[1]"
                  style={{ backgroundColor: revealedSprite.tint }}
                />
              )}
              {revealedSprite.isFallback && (
                <div
                  className="revealed-nameplate pointer-events-none absolute bottom-[64px] left-3 z-[8] flex items-center gap-1.5 rounded-md border px-2 py-0.5"
                  style={{ borderColor: `${revealedSprite.accentColor}80` }}
                >
                  <span
                    className="h-3 w-1 rounded-full"
                    style={{ backgroundColor: revealedSprite.accentColor }}
                  />
                  <span className="text-[10px] font-black text-[#FAF4E8]">{senpai.name}</span>
                  <span className="text-[9px] font-semibold text-[#F8F4EC]/70">{revealedSprite.personaTag}</span>
                </div>
              )}
            </>
          ) : (
            <img
              src={spritePath(senpai, spriteMood)}
              alt={senpai.name}
              className="sprite-img absolute inset-0 h-full w-full"
              style={{ objectPosition: spriteObjectPosition(senpai.id, spriteMood) }}
            />
          )}
        </div>

        {/* 暖光斜照 + 暗角 */}
        <div aria-hidden="true" className="stage-warm-lamp pointer-events-none absolute inset-0 z-[2]" />
        <div aria-hidden="true" className="stage-vignette pointer-events-none absolute inset-0 z-[3]" />

        {/* IM 私訊風快閃應援氣泡 */}
        <div className="pointer-events-none absolute inset-x-3 bottom-4 z-10">
          <div className="im-bubble flex items-end justify-between gap-2 rounded-2xl rounded-bl-sm px-3 py-1.5">
            <p className="line-clamp-2 text-[11px] font-medium leading-snug text-[#F8F4EC]">
              {isLastFive
                ? `🔥 最後 5 秒衝刺！${isUnrevealedMystery ? '神秘學姐' : senpai.name} 幫你打氣！`
                : isUnrevealedMystery
                  ? `❓ 神秘學姐出題！答啱 1 題即現身 · 完 2 題送 🎁 獎券！`
                  : `⚡ 狂熱快閃：答啱即刻 +${RUSH_AFFECTION_PER_HIT}♥，目前 ${affection}♥`}
            </p>
            <span className="shrink-0 text-[9px] tabular-nums text-[#FFB85C]/80">23:47 ✓✓</span>
          </div>
        </div>

        {floatHit !== null && (
          <span
            key={floatHit}
            className="night-affection-float absolute right-4 top-12 z-20 text-sm font-black text-[#FFB85C] drop-shadow"
          >
            +{RUSH_AFFECTION_PER_HIT} ♥ ⚡×2
          </span>
        )}
      </section>

      {/* 題目試卷（-mt-3 壓上舞台） */}
      <section className="relative z-10 -mt-3 flex min-h-0 flex-[1_1_28%] flex-col overflow-hidden px-3 pb-1 pt-0.5">
        <div className="exam-paper flex min-h-[80px] flex-1 flex-col overflow-hidden rounded-xl px-3.5 py-2.5">
          <div className="relative z-[1] mb-1 flex shrink-0 items-center justify-between">
            <span className="text-[10px] font-extrabold tracking-wide text-[#92400E]">
              ⚡ 快閃速答 · {roundItem.q.id}
            </span>
            <span className="text-[10px] font-semibold text-[#57534E]">無 SPAM 限制</span>
          </div>
          <div className="relative z-[1] min-h-0 flex-1 overflow-x-auto overflow-y-auto text-[15px] leading-relaxed text-[#18161F]">
            <MathText text={roundItem.q.stem} />
          </div>
        </div>
      </section>

      {/* 3 條紙列選項 */}
      <section className="relative z-10 flex min-h-0 flex-[1_1_28%] flex-col justify-center gap-2 overflow-hidden px-3 pb-2 pt-1">
        {roundItem.opts.map((o, idx) => {
          const isPicked = flash?.optId === o.id;
          const isRight = isPicked && o.isCorrect;
          const isWrong = isPicked && !o.isCorrect;
          return (
            <button
              key={o.id}
              type="button"
              data-testid="rush-option"
              data-correct={o.isCorrect ? 'true' : 'false'}
              disabled={!active || !!flash}
              onClick={() => handleAnswer(o.id)}
              className={`paper-option flex min-h-[44px] max-h-[58px] flex-1 items-center gap-2.5 rounded-lg px-3 py-1.5 text-left ${
                isRight ? 'paper-option--highlight border-[#059669]/60' : ''
              } ${isWrong ? 'paper-option--wrong border-[#E11D48]/60' : ''}`}
            >
              <span
                className={`relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] text-xs font-extrabold ${
                  isRight
                    ? 'border-[#059669] bg-[#059669] text-[#FAF4E8]'
                    : isWrong
                      ? 'border-[#E11D48] text-[#E11D48]'
                      : 'border-[#18161F]/55 text-[#18161F]'
                }`}
              >
                {OPTION_LETTERS[idx] ?? idx + 1}
              </span>
              <div className="relative z-[1] min-w-0 flex-1 overflow-x-auto text-[15px] font-semibold leading-tight text-[#18161F]">
                <MathText text={o.text} />
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
