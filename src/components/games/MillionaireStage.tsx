import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  LogOut,
  Phone,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type {
  AnswerFeedback,
  ClientRole,
  MillionaireState,
  PublicQuestion,
  RoomPhase,
} from '../../shared/types.ts';
import { formatPrize } from '../../shared/gameEngines.ts';
import type { Lang } from '../../i18n.ts';

interface MillionaireStageProps {
  lang: Lang;
  state: MillionaireState;
  question: PublicQuestion | null;
  phase: RoomPhase;
  feedback: AnswerFeedback | null;
  role: ClientRole;
  canAnswer: boolean;
  contestantName: string;
  timerRemaining: number;
  timerTotal: number;
  onSubmitAnswer: (option: string) => void;
  onUseLifeline: (kind: 'fifty' | 'audience' | 'phone') => void;
  onWalkAway: () => void;
  onRematch: () => void;
  onLeave: () => void;
}

const LETTERS_EN = ['A', 'B', 'C', 'D', 'E', 'F'];
const LETTERS_AR = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

/** Authentic hexagonal beveled TV-show lozenge clip-path */
const LOZENGE_CLIP =
  'polygon(22px 0%, calc(100% - 22px) 0%, 100% 50%, calc(100% - 22px) 100%, 22px 100%, 0% 50%)';

export function MillionaireStage({
  lang,
  state,
  question,
  phase,
  feedback,
  role,
  canAnswer,
  contestantName,
  timerRemaining,
  timerTotal,
  onSubmitAnswer,
  onUseLifeline,
  onWalkAway,
  onRematch,
  onLeave,
}: MillionaireStageProps) {
  const isAr = lang === 'ar';
  const letters = isAr ? LETTERS_AR : LETTERS_EN;

  // Authentic "Final Answer?" confirmation suspense state
  const [selectedPending, setSelectedPending] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [walkConfirm, setWalkConfirm] = useState(false);

  // Clear pending selection whenever the question or phase changes
  useEffect(() => {
    setSelectedPending(null);
    setConfirming(false);
    setWalkConfirm(false);
  }, [question?.id, phase]);

  const currentLevel = state.team1Level; // 0..15 questions answered correctly
  const currentQNum = Math.min(15, currentLevel + 1);
  const activePrize = state.ladder[Math.min(14, currentLevel)] || 100;
  const guaranteedPrize =
    currentLevel > 9
      ? state.ladder[9]
      : currentLevel > 4
      ? state.ladder[4]
      : 0;

  const lifelines = state.team1Lifelines;
  const isFeedback = phase === 'ANSWER_FEEDBACK' && feedback !== null;
  const isFinished = phase === 'FINISHED';

  const handleSelectOption = (opt: string) => {
    if (!canAnswer || phase !== 'QUESTION' || confirming) return;
    if (state.hiddenOptions.includes(opt)) return;
    if (selectedPending === opt) {
      // Second click locks final answer immediately
      handleLockFinalAnswer();
      return;
    }
    setSelectedPending(opt);
  };

  const handleLockFinalAnswer = () => {
    if (!selectedPending || !canAnswer || phase !== 'QUESTION' || confirming) return;
    setConfirming(true);
    const chosen = selectedPending;
    // Brief dramatic TV-show suspense lock-in before submitting
    window.setTimeout(() => {
      onSubmitAnswer(chosen);
    }, 650);
  };

  // Keyboard shortcuts (1-4 select, Enter locks Final Answer)
  useEffect(() => {
    if (!canAnswer || phase !== 'QUESTION' || !question) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && selectedPending && !confirming) {
        e.preventDefault();
        handleLockFinalAnswer();
        return;
      }
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < question.options.length && !confirming) {
        const opt = question.options[idx];
        if (!state.hiddenOptions.includes(opt)) {
          setSelectedPending(opt);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const timerPct =
    timerTotal > 0 ? Math.max(0, Math.min(100, (timerRemaining / timerTotal) * 100)) : 0;

  const ladderRows = state.ladder
    .map((amount, idx) => ({ amount, idx, qNum: idx + 1 }))
    .reverse();

  return (
    <div className="relative flex min-h-[calc(100vh-5.5rem)] w-full flex-col overflow-hidden rounded-[2rem] border border-indigo-400/25 bg-[#050826] text-white shadow-[0_28px_90px_rgba(0,0,0,0.85)]">
      {/* Dramatic TV Studio Radial Spotlights & Concentric Rings */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_38%_34%,rgba(59,130,246,0.28),transparent_46%),radial-gradient(circle_at_38%_34%,rgba(99,102,241,0.22),transparent_68%),radial-gradient(circle_at_82%_20%,rgba(245,158,11,0.12),transparent_48%),linear-gradient(180deg,#080d3d_0%,#050723_52%,#020312_100%)]" />
      {/* Sweeping angled studio beams */}
      <div className="pointer-events-none absolute -top-20 left-[12%] h-[130%] w-48 -skew-x-[18deg] bg-gradient-to-b from-sky-300/10 via-indigo-400/5 to-transparent" />
      <div className="pointer-events-none absolute -top-20 left-[48%] h-[130%] w-48 skew-x-[18deg] bg-gradient-to-b from-sky-300/10 via-indigo-400/5 to-transparent" />

      {/* Top Studio Header: Classic Lifelines + Contestant + Walk Away */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-indigo-300/15 bg-black/25 px-5 py-3.5 backdrop-blur-md">
        {/* Contestant & Current Tier */}
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-amber-400/75 bg-gradient-to-b from-[#1a1554] to-[#0a0826] font-display text-lg font-black text-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.35)]">
            $
          </div>
          <div>
            <div className="font-display text-sm font-extrabold text-white sm:text-base">
              {contestantName}
            </div>
            <div className="text-[11px] font-semibold text-amber-300/90">
              {isAr
                ? `السؤال ${currentQNum} من 15 · قيمة السؤال ${formatPrize(activePrize)}`
                : `Question ${currentQNum} of 15 · Playing for ${formatPrize(activePrize)}`}
            </div>
          </div>
        </div>

        {/* Classic Iconic 3 Lifelines */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            disabled={!canAnswer || phase !== 'QUESTION' || !lifelines.fifty || (question?.options.length || 0) < 3}
            onClick={() => onUseLifeline('fifty')}
            title={isAr ? 'حذف إجابتين (50:50)' : '50:50'}
            className={`relative flex h-11 min-w-[66px] items-center justify-center rounded-full border-2 px-3 font-display text-sm font-black transition-all ${
              canAnswer && phase === 'QUESTION' && lifelines.fifty && (question?.options.length || 0) >= 3
                ? 'border-sky-300 bg-gradient-to-b from-[#14308a] to-[#0a144a] text-white shadow-[0_0_18px_rgba(56,189,248,0.4)] hover:scale-105 hover:border-amber-300 cursor-pointer'
                : 'border-white/15 bg-black/40 text-slate-500 cursor-not-allowed opacity-55'
            }`}
          >
            50:50
            {!lifelines.fifty && (
              <X className="absolute inset-0 m-auto h-7 w-7 text-rose-500/85 stroke-[3]" />
            )}
          </button>

          <button
            type="button"
            disabled={!canAnswer || phase !== 'QUESTION' || !lifelines.audience}
            onClick={() => onUseLifeline('audience')}
            title={isAr ? 'مساعدة الجمهور' : 'Ask the Audience'}
            className={`relative flex h-11 min-w-[54px] items-center justify-center gap-1 rounded-full border-2 px-3 text-xs font-bold transition-all ${
              canAnswer && phase === 'QUESTION' && lifelines.audience
                ? 'border-sky-300 bg-gradient-to-b from-[#14308a] to-[#0a144a] text-white shadow-[0_0_18px_rgba(56,189,248,0.4)] hover:scale-105 hover:border-amber-300 cursor-pointer'
                : 'border-white/15 bg-black/40 text-slate-500 cursor-not-allowed opacity-55'
            }`}
          >
            <Users className="h-4 w-4" />
            <span className="hidden sm:inline">{isAr ? 'الجمهور' : 'Audience'}</span>
            {!lifelines.audience && (
              <X className="absolute inset-0 m-auto h-7 w-7 text-rose-500/85 stroke-[3]" />
            )}
          </button>

          <button
            type="button"
            disabled={!canAnswer || phase !== 'QUESTION' || !lifelines.phone}
            onClick={() => onUseLifeline('phone')}
            title={isAr ? 'اتصال بصديق' : 'Phone a Friend'}
            className={`relative flex h-11 min-w-[54px] items-center justify-center gap-1 rounded-full border-2 px-3 text-xs font-bold transition-all ${
              canAnswer && phase === 'QUESTION' && lifelines.phone
                ? 'border-sky-300 bg-gradient-to-b from-[#14308a] to-[#0a144a] text-white shadow-[0_0_18px_rgba(56,189,248,0.4)] hover:scale-105 hover:border-amber-300 cursor-pointer'
                : 'border-white/15 bg-black/40 text-slate-500 cursor-not-allowed opacity-55'
            }`}
          >
            <Phone className="h-4 w-4" />
            <span className="hidden sm:inline">{isAr ? 'صديق' : 'Phone'}</span>
            {!lifelines.phone && (
              <X className="absolute inset-0 m-auto h-7 w-7 text-rose-500/85 stroke-[3]" />
            )}
          </button>
        </div>

        {/* Walk Away button (only after clearing Q1) */}
        <div className="flex items-center gap-2">
          {state.team1Prize > 0 && phase === 'QUESTION' && (canAnswer || role === 'teacher') && (
            walkConfirm ? (
              <div className="flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-amber-500/20 px-2 py-1">
                <button
                  type="button"
                  onClick={onWalkAway}
                  className="rounded-full bg-amber-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-300"
                >
                  {isAr ? `تأكيد (${formatPrize(state.team1Prize)})` : `Keep ${formatPrize(state.team1Prize)}`}
                </button>
                <button
                  type="button"
                  onClick={() => setWalkConfirm(false)}
                  className="rounded-full px-2 py-1 text-[11px] font-bold text-slate-200 hover:text-white"
                >
                  {isAr ? 'تراجع' : 'No'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setWalkConfirm(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/12 px-3.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                {isAr ? 'انسحاب' : 'Walk Away'}
              </button>
            )
          )}
        </div>
      </div>

      {/* Main Authentic Two-Column TV Show Stage */}
      <div className="relative z-10 grid flex-1 gap-5 p-5 lg:grid-cols-[1fr_272px] lg:p-6">
        {/* Left/Center Stage: Medallion + Timer + Lifeline Charts + Question & 2x2 Lozenges */}
        <div className="flex flex-col justify-between gap-5">
          {/* Center Studio Emblem + Live Timer */}
          <div className="flex flex-col items-center justify-center pt-2 text-center">
            {/* Concentric iconic gold-blue TV logo halo */}
            <div className="relative flex h-28 w-28 items-center justify-center sm:h-36 sm:w-36">
              <div className="absolute inset-0 rounded-full border-2 border-indigo-400/35 animate-pulse" />
              <div className="absolute inset-2.5 rounded-full border-2 border-amber-400/45" />
              <div className="absolute inset-5 rounded-full bg-gradient-to-b from-[#1a2472] to-[#080c36] shadow-[0_0_40px_rgba(59,130,246,0.45)] flex flex-col items-center justify-center border border-sky-300/40">
                <span className="font-mono text-2xl font-black tabular-nums text-white sm:text-3xl">
                  {phase === 'QUESTION' ? timerRemaining : currentQNum}
                </span>
                <span className="text-[9px] font-bold uppercase tracking-widest text-amber-300">
                  {phase === 'QUESTION' ? (isAr ? 'ثانية' : 'SEC') : `Q${currentQNum}/15`}
                </span>
              </div>
              {/* Circular SVG timer progress ring */}
              {phase === 'QUESTION' && (
                <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 120 120">
                  <circle
                    cx="60"
                    cy="60"
                    r="56"
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="4"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="56"
                    fill="none"
                    stroke={timerRemaining <= 7 ? '#f43f5e' : '#fbbf24'}
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={351.85}
                    strokeDashoffset={351.85 * (1 - timerPct / 100)}
                    className="transition-all duration-300"
                  />
                </svg>
              )}
            </div>

            <div className="mt-3 font-mono text-xl font-black tracking-wide text-amber-300 drop-shadow-[0_0_16px_rgba(251,191,36,0.45)] sm:text-2xl">
              {formatPrize(activePrize)}
            </div>

            {/* Active Lifeline Visual Panels (Audience Histogram & Phone a Friend Bubble) */}
            <div className="mt-3 flex w-full max-w-2xl flex-wrap items-stretch justify-center gap-3">
              {state.audiencePoll && state.audiencePoll.length > 0 && (
                <div className="w-full max-w-sm rounded-2xl border border-sky-400/45 bg-[#081242]/92 p-3.5 shadow-[0_12px_36px_rgba(0,0,0,0.55)]">
                  <div className="mb-2 flex items-center justify-center gap-1.5 text-[11px] font-bold text-amber-300">
                    <Users className="h-3.5 w-3.5" />
                    {isAr ? 'نتائج تصويت الجمهور' : 'Studio Audience Poll'}
                  </div>
                  <div className="flex h-24 items-end justify-around gap-3 px-2">
                    {state.audiencePoll.map((bar, idx) => (
                      <div key={idx} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                        <span className="font-mono text-[11px] font-black text-white tabular-nums">
                          {bar.pct}%
                        </span>
                        <div className="flex w-full flex-1 items-end overflow-hidden rounded-t-md bg-white/10">
                          <div
                            className="w-full rounded-t-md bg-gradient-to-t from-sky-500 via-cyan-300 to-amber-200 transition-all duration-700"
                            style={{ height: `${Math.max(4, bar.pct)}%` }}
                          />
                        </div>
                        <span className="text-xs font-extrabold text-amber-300">
                          {letters[idx] || idx + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {state.phoneHint && (
                <div className="flex w-full max-w-sm items-center gap-3 rounded-2xl border border-emerald-400/45 bg-[#072638]/92 p-3.5 text-start shadow-[0_12px_36px_rgba(0,0,0,0.55)]">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                    <Phone className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 text-xs leading-relaxed text-emerald-50">
                    <div className="font-bold text-amber-300">
                      {isAr ? 'صديقك على الخط:' : 'Your Friend Says:'}
                    </div>
                    <p className="mt-0.5">
                      {isAr
                        ? `أنا واثق بنسبة ${state.phoneHint.confidence}% أن الإجابة الصحيحة هي (${state.phoneHint.letter}): ${state.phoneHint.option}`
                        : `I'm about ${state.phoneHint.confidence}% sure it's ${state.phoneHint.letter}: ${state.phoneHint.option}`}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Authentic Question & 2x2 Answer Lozenges */}
          {question ? (
            <div className="mx-auto w-full max-w-4xl space-y-3.5">
              {/* Main Question Lozenge */}
              <div
                className="relative mx-auto w-full bg-gradient-to-b from-sky-300/75 via-indigo-400/60 to-sky-300/75 p-[2px] shadow-[0_0_32px_rgba(59,130,246,0.3)]"
                style={{ clipPath: LOZENGE_CLIP }}
              >
                <div
                  className="flex min-h-[96px] flex-col items-center justify-center bg-gradient-to-b from-[#0b1350] via-[#070c38] to-[#050826] px-10 py-5 text-center"
                  style={{ clipPath: LOZENGE_CLIP }}
                >
                  {question.image && (
                    <img
                      src={question.image}
                      alt="Question diagram"
                      referrerPolicy="no-referrer"
                      className="mb-3 max-h-36 rounded-xl bg-white/95 p-1.5 object-contain"
                    />
                  )}
                  <div
                    dir="auto"
                    className="font-display text-lg font-extrabold leading-[1.45] text-white sm:text-xl lg:text-2xl"
                  >
                    {question.question}
                  </div>
                </div>
              </div>

              {/* 2×2 Hexagonal Answer Lozenge Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {question.options.map((opt, idx) => {
                  const isHidden = state.hiddenOptions.includes(opt);
                  const isSelected = selectedPending === opt;
                  const isCorrectChoice =
                    Boolean(question.correctAnswer) &&
                    opt.trim().toLowerCase() === question.correctAnswer!.trim().toLowerCase();
                  const isSelectedWrong =
                    isFeedback && !feedback.isCorrect && feedback.selectedOption === opt;
                  const isSelectedCorrect =
                    isFeedback && feedback.isCorrect && feedback.selectedOption === opt;

                  let outerBg = 'from-sky-300/65 via-indigo-400/45 to-sky-300/65';
                  let innerBg = 'from-[#0c1659] via-[#080f42] to-[#05092b] hover:from-[#162888] hover:to-[#0a1659]';
                  let letterColor = 'text-amber-400';

                  if (isFeedback) {
                    if (isCorrectChoice || isSelectedCorrect) {
                      outerBg = 'from-emerald-200 via-emerald-400 to-emerald-200';
                      innerBg = 'from-emerald-600 via-emerald-700 to-emerald-900 animate-pulse';
                      letterColor = 'text-white';
                    } else if (isSelectedWrong) {
                      outerBg = 'from-rose-300 via-rose-500 to-rose-300';
                      innerBg = 'from-rose-700 via-rose-800 to-rose-950';
                      letterColor = 'text-white';
                    } else {
                      outerBg = 'from-white/15 via-white/10 to-white/15';
                      innerBg = 'from-[#060921] to-[#040617] opacity-55';
                    }
                  } else if (isSelected) {
                    outerBg = 'from-amber-200 via-amber-400 to-yellow-200';
                    innerBg = confirming
                      ? 'from-amber-500 via-orange-500 to-amber-600 animate-pulse'
                      : 'from-amber-500 via-amber-600 to-orange-700';
                    letterColor = 'text-slate-950';
                  } else if (role === 'teacher' && isCorrectChoice) {
                    outerBg = 'from-emerald-300 via-emerald-400 to-emerald-300';
                    innerBg = 'from-[#0a2f3a] to-[#071f2e]';
                    letterColor = 'text-emerald-300';
                  }

                  if (isHidden) {
                    outerBg = 'from-white/10 to-white/10';
                    innerBg = 'from-[#05081d] to-[#030514] opacity-25';
                  }

                  return (
                    <button
                      key={`${question.id}_${idx}`}
                      type="button"
                      disabled={!canAnswer || phase !== 'QUESTION' || isHidden || confirming}
                      onClick={() => handleSelectOption(opt)}
                      className={`group relative w-full bg-gradient-to-b p-[2px] transition-all duration-150 ${outerBg} ${
                        !isHidden && canAnswer && phase === 'QUESTION' && !confirming
                          ? 'cursor-pointer hover:scale-[1.015]'
                          : 'cursor-default'
                      }`}
                      style={{ clipPath: LOZENGE_CLIP }}
                    >
                      <div
                        className={`flex min-h-[60px] items-center justify-between gap-2 bg-gradient-to-b px-8 py-3 text-start transition-colors ${innerBg}`}
                        style={{ clipPath: LOZENGE_CLIP }}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className={`font-display text-base font-black shrink-0 ${letterColor}`}>
                            ◆ {letters[idx] || idx + 1}:
                          </span>
                          <span
                            dir="auto"
                            className={`truncate font-display text-sm font-bold sm:text-base ${
                              isHidden
                                ? 'text-transparent select-none'
                                : isSelected
                                ? 'text-slate-950'
                                : 'text-white'
                            }`}
                          >
                            {isHidden ? '—' : opt}
                          </span>
                        </div>
                        {isFeedback && isCorrectChoice && (
                          <Check className="h-5 w-5 shrink-0 text-white stroke-[3]" />
                        )}
                        {isFeedback && isSelectedWrong && (
                          <X className="h-5 w-5 shrink-0 text-white stroke-[3]" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Authentic "Final Answer?" Lock-in Bar */}
              <div className="flex min-h-[48px] items-center justify-center pt-1">
                {phase === 'QUESTION' && selectedPending && canAnswer ? (
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={confirming}
                      onClick={handleLockFinalAnswer}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-amber-200 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 px-7 py-2 text-sm font-black text-slate-950 shadow-[0_0_28px_rgba(251,191,36,0.55)] transition hover:scale-[1.03] disabled:opacity-75 cursor-pointer"
                    >
                      <Sparkles className="h-4 w-4" />
                      {confirming
                        ? isAr
                          ? 'جاري التحقق...'
                          : 'Locking Answer...'
                        : isAr
                        ? 'جواب نهائي؟ نعم، ثبّت الإجابة!'
                        : 'Final Answer? Lock It In!'}
                    </button>
                    {!confirming && (
                      <button
                        type="button"
                        onClick={() => setSelectedPending(null)}
                        className="rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/12 cursor-pointer"
                      >
                        {isAr ? 'تغيير' : 'Change'}
                      </button>
                    )}
                  </div>
                ) : isFeedback ? (
                  <div
                    className={`rounded-full border px-5 py-2 text-sm font-extrabold ${
                      feedback.isCorrect
                        ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100'
                        : 'border-rose-400/55 bg-rose-500/20 text-rose-100'
                    }`}
                  >
                    {feedback.isCorrect
                      ? isAr
                        ? `إجابة صحيحة! ربحت ${formatPrize(state.team1Prize)}`
                        : `Correct! You've won ${formatPrize(state.team1Prize)}`
                      : feedback.timedOut
                      ? isAr
                        ? `انتهى الوقت! تخرج بمبلغ ${formatPrize(state.team1Prize)}`
                        : `Time's up! Leaving with ${formatPrize(state.team1Prize)}`
                      : isAr
                      ? `إجابة خاطئة! تخرج بمبلغ ${formatPrize(state.team1Prize)}`
                      : `Wrong answer! Leaving with ${formatPrize(state.team1Prize)}`}
                  </div>
                ) : (
                  <p className="text-xs font-medium text-indigo-200/75">
                    {canAnswer
                      ? isAr
                        ? 'اختر إجابتك ثم ثبّت الجواب النهائي'
                        : 'Select an option, then lock in your Final Answer'
                      : isAr
                      ? 'بانتظار إجابة المتسابق...'
                      : `Waiting for ${contestantName}...`}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-indigo-200/70">
              {isAr ? 'جاري تجهيز السؤال التالي...' : 'Preparing next question...'}
            </div>
          )}
        </div>

        {/* Right Side: Authentic Vertical 15-Tier TV Prize Ladder */}
        <aside className="flex flex-col justify-between rounded-2xl border border-indigo-400/30 bg-[#040722]/90 p-3.5 shadow-[inset_0_0_24px_rgba(59,130,246,0.12)]">
          <div className="mb-2 text-center text-[10px] font-black uppercase tracking-[0.18em] text-amber-300/85">
            {isAr ? 'سلّم الجوائز' : 'PRIZE LADDER'}
          </div>
          <div className="flex flex-1 flex-col justify-between gap-1">
            {ladderRows.map(({ amount, idx, qNum }) => {
              const isSafe = state.safeIndices.includes(idx) || idx === 14;
              const isCurrent = idx === currentLevel && !isFinished;
              const isCleared = idx < currentLevel;
              return (
                <div
                  key={idx}
                  className={`flex items-center justify-between rounded-lg px-3 py-1 font-mono text-xs font-extrabold tabular-nums transition-all sm:text-[13px] ${
                    isCurrent
                      ? 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.55)] scale-[1.03]'
                      : isCleared
                      ? 'text-emerald-300'
                      : isSafe
                      ? 'text-white'
                      : 'text-amber-400/85'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-4 text-end opacity-75">{qNum}</span>
                    <span className={`text-[9px] ${isCleared ? 'text-emerald-300' : isCurrent ? 'text-slate-950' : 'text-amber-400/50'}`}>
                      {isCleared ? '◆' : isCurrent ? '◆' : '·'}
                    </span>
                  </div>
                  <span>{formatPrize(amount)}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-3 border-t border-white/10 pt-2.5 text-center text-[11px] font-semibold text-indigo-200">
            {isAr ? 'الرصيد المضمون:' : 'Guaranteed:'}{' '}
            <span className="font-mono font-black text-amber-300">{formatPrize(guaranteedPrize)}</span>
          </div>
        </aside>
      </div>

      {/* Authentic Golden Cheque Finish Overlay */}
      {isFinished && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020417]/88 p-4 backdrop-blur-lg">
          <div className="animate-modal-rise w-full max-w-lg rounded-[2rem] border-2 border-amber-300/75 bg-gradient-to-b from-[#17124a] via-[#0c0a2c] to-[#06051a] p-7 text-center shadow-[0_0_70px_rgba(251,191,36,0.32)]">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-300 bg-amber-400/18 text-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.5)]">
              <Trophy className="h-9 w-9" />
            </div>

            <div className="text-xs font-black uppercase tracking-[0.2em] text-amber-300">
              {state.wonMillion
                ? isAr
                  ? 'مبروك! مليونير!'
                  : 'JACKPOT MILLIONAIRE!'
                : state.walkedAway
                ? isAr
                  ? 'انسحاب ذكي'
                  : 'WALKED AWAY'
                : isAr
                ? 'انتهت الجولة'
                : 'GAME OVER'}
            </div>

            <h2 className="mt-2 font-display text-2xl font-extrabold text-white sm:text-3xl">
              {contestantName}
            </h2>

            {/* Authentic Golden Prize Cheque */}
            <div className="my-5 rounded-2xl border-2 border-amber-300/80 bg-gradient-to-br from-[#fef9c3] via-[#fde68a] to-[#f59e0b] p-5 text-slate-950 shadow-inner">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest opacity-70">
                <span>{isAr ? 'شيك الجائزة الرسمية' : 'OFFICIAL PRIZE CHEQUE'}</span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" /> Q{currentLevel}/15
                </span>
              </div>
              <div className="mt-2 font-mono text-4xl font-black tracking-tight tabular-nums sm:text-5xl">
                {formatPrize(state.team1Prize)}
              </div>
              <div className="mt-2 text-xs font-bold opacity-80">
                {isAr ? `يُصرف للمتسابق: ${contestantName}` : `Pay to the order of: ${contestantName}`}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {role === 'teacher' && (
                <button
                  type="button"
                  onClick={onRematch}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-amber-400 px-6 py-2.5 text-sm font-black text-slate-950 hover:bg-amber-300 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  {isAr ? 'إعادة اللعب' : 'Play Again'}
                </button>
              )}
              <button
                type="button"
                onClick={onLeave}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/20 bg-white/[0.08] px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/[0.15] cursor-pointer"
              >
                {isAr ? 'العودة للرئيسية' : 'Back Home'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
