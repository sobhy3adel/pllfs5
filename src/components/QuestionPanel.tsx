import { useEffect } from 'react';
import { Check, Clock, Flame, Shield, Sparkles, Users, X } from 'lucide-react';
import type {
  AnswerFeedback,
  ClientRole,
  DoubleStrategy,
  MillionaireAudienceBar,
  MillionaireLifelines,
  PublicQuestion,
  RoomPhase,
  TeamId,
} from '../shared/types.ts';
import { COPY, type Lang } from '../i18n.ts';

interface QuestionPanelProps {
  lang: Lang;
  question: PublicQuestion;
  phase: RoomPhase;
  feedback: AnswerFeedback | null;
  activeTeam: TeamId;
  activeTeamName: string;
  role: ClientRole;
  canAnswer: boolean;
  timerRemaining: number;
  timerTotal: number;
  compactForTeacher?: boolean;
  onSubmit: (option: string) => void;
  /** Optional Millionaire lifeline controls */
  hiddenOptions?: string[];
  audiencePoll?: MillionaireAudienceBar[] | null;
  dipArmed?: boolean;
  dipWrongOption?: string | null;
  lifelines?: MillionaireLifelines | null;
  onUseLifeline?: (kind: 'fifty' | 'audience' | 'dip') => void;
  /** Optional Double or Nothing strategy badge */
  strategyBadge?: DoubleStrategy | null;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function QuestionPanel({
  lang,
  question,
  phase,
  feedback,
  activeTeam,
  activeTeamName,
  role,
  canAnswer,
  timerRemaining,
  timerTotal,
  compactForTeacher = false,
  onSubmit,
  hiddenOptions = [],
  audiencePoll = null,
  dipArmed = false,
  dipWrongOption = null,
  lifelines = null,
  onUseLifeline,
  strategyBadge = null,
}: QuestionPanelProps) {
  const t = COPY[lang];
  const isAr = lang === 'ar';
  const isTrueToken = (val: string) => {
    const low = val.trim().toLowerCase();
    return (
      low === 'true' ||
      low === 't' ||
      low === 'yes' ||
      low === 'y' ||
      low === '1' ||
      low === '√' ||
      low === '✓' ||
      low === '✔' ||
      low === 'صح' ||
      low === 'صواب' ||
      low === 'صحيح' ||
      low === 'ص'
    );
  };
  const isFalseToken = (val: string) => {
    const low = val.trim().toLowerCase();
    return (
      low === 'false' ||
      low === 'f' ||
      low === 'no' ||
      low === 'n' ||
      low === '0' ||
      low === '×' ||
      low === '✗' ||
      low === '✘' ||
      low === 'x' ||
      low === 'خطأ' ||
      low === 'خطا' ||
      low === 'غلط' ||
      low === 'خ'
    );
  };
  const hasKnownTfPair =
    question.options.length === 2 &&
    question.options.some(isTrueToken) &&
    question.options.some(isFalseToken);
  const isTrueFalse = question.questionType === 'tf' || hasKnownTfPair;

  useEffect(() => {
    if (!canAnswer || phase !== 'QUESTION') return;
    const handler = (e: KeyboardEvent) => {
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < question.options.length) {
        const opt = question.options[idx];
        if (hiddenOptions.includes(opt) || dipWrongOption === opt) return;
        onSubmit(opt);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [canAnswer, phase, question.options, onSubmit, hiddenOptions, dipWrongOption]);

  const progress = timerTotal > 0 ? Math.max(0, Math.min(100, (timerRemaining / timerTotal) * 100)) : 0;
  const barColor =
    timerRemaining <= 6 ? 'bg-rose-500' : timerRemaining <= 12 ? 'bg-amber-400' : 'bg-[#3898ff]';

  const teamAccentText = activeTeam === 'team1' ? 'text-sky-300' : 'text-rose-300';
  const isFeedback = phase === 'ANSWER_FEEDBACK' && feedback;

  return (
    <div
      className={`animate-modal-rise w-full border border-white/15 bg-[#091122]/92 text-slate-100 shadow-[0_28px_90px_rgba(0,0,0,0.82)] backdrop-blur-2xl ${
        compactForTeacher ? 'rounded-2xl p-5' : 'max-w-3xl rounded-[2rem] p-7 sm:p-10'
      }`}
    >
      {/* Clean Header */}
      <div className="mb-4 flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2.5 truncate">
          <span className={`font-display text-sm font-bold sm:text-base ${teamAccentText}`}>
            {t.turnOf(activeTeamName)}
          </span>
          <span className="text-white/20" aria-hidden="true">·</span>
          <span className="truncate text-xs font-medium text-slate-400 sm:text-sm">
            {question.lesson}
          </span>
        </div>

        <div
          className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-sm font-bold tabular-nums sm:text-base ${
            timerRemaining <= 6
              ? 'border-rose-500/60 bg-rose-500/18 text-rose-200'
              : 'border-white/15 bg-white/[0.06] text-white'
          }`}
        >
          <Clock className={`h-4 w-4 ${timerRemaining <= 6 ? 'text-rose-400' : 'text-[#3898ff]'}`} />
          <span>{timerRemaining}s</span>
        </div>
      </div>

      {phase === 'QUESTION' && (
        <div className="mb-6 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full transition-all duration-300 ${barColor}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Prominent Clear Question Text */}
      <div className="mb-2 text-[11px] font-bold uppercase tracking-widest text-sky-300/80">
        {isTrueFalse ? (isAr ? 'صح أم خطأ' : 'True or False') : isAr ? 'اختر الإجابة الصحيحة' : 'Multiple Choice'}
      </div>
      <div
        dir="auto"
        className={`mb-7 font-display font-bold leading-[1.45] text-white ${
          compactForTeacher ? 'text-lg' : 'text-xl sm:text-2xl lg:text-[28px]'
        }`}
      >
        {question.question}
      </div>

      {question.image && (
        <div className="mb-6 flex justify-center overflow-hidden rounded-2xl border border-white/15 bg-white/95 p-3 shadow-inner">
          <img
            src={question.image}
            alt="Question diagram"
            referrerPolicy="no-referrer"
            className="max-h-52 w-auto object-contain"
          />
        </div>
      )}

      {/* Strategy Badge & Millionaire Lifelines */}
      {(strategyBadge || (lifelines && onUseLifeline)) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
          {strategyBadge ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-extrabold ${
                strategyBadge === 'risk'
                  ? 'border-rose-400/50 bg-rose-500/20 text-rose-100'
                  : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
              }`}
            >
              {strategyBadge === 'risk' ? <Flame className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
              {strategyBadge === 'risk'
                ? isAr
                  ? 'مجازفة ×2 (+6 / −3)'
                  : 'Risk ×2 (+6 / −3)'
                : isAr
                ? 'آمن ×1 (+3 / 0)'
                : 'Safe ×1 (+3 / 0)'}
            </span>
          ) : (
            <span />
          )}

          {lifelines && onUseLifeline && phase === 'QUESTION' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canAnswer || !lifelines.fifty || question.options.length < 3}
                onClick={() => onUseLifeline('fifty')}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition-all ${
                  canAnswer && lifelines.fifty && question.options.length >= 3
                    ? 'border-amber-400/60 bg-amber-500/18 text-amber-100 hover:bg-amber-500/30 cursor-pointer'
                    : 'border-white/10 bg-white/[0.03] text-slate-500 line-through cursor-not-allowed'
                }`}
              >
                50:50
              </button>
              <button
                type="button"
                disabled={!canAnswer || !lifelines.audience}
                onClick={() => onUseLifeline('audience')}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition-all ${
                  canAnswer && lifelines.audience
                    ? 'border-indigo-400/60 bg-indigo-500/18 text-indigo-100 hover:bg-indigo-500/30 cursor-pointer'
                    : 'border-white/10 bg-white/[0.03] text-slate-500 line-through cursor-not-allowed'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                {isAr ? 'الجمهور' : 'Audience'}
              </button>
              <button
                type="button"
                disabled={!canAnswer || !lifelines.dip || dipArmed}
                onClick={() => onUseLifeline('dip')}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition-all ${
                  dipArmed
                    ? 'border-cyan-300 bg-cyan-500/30 text-cyan-50 shadow-[0_0_16px_rgba(34,211,238,0.4)]'
                    : canAnswer && lifelines.dip
                    ? 'border-cyan-400/60 bg-cyan-500/18 text-cyan-100 hover:bg-cyan-500/30 cursor-pointer'
                    : 'border-white/10 bg-white/[0.03] text-slate-500 line-through cursor-not-allowed'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {dipArmed ? (isAr ? 'مفعّلة!' : 'Armed!') : isAr ? 'فرصة ثانية' : '2nd Try'}
              </button>
            </div>
          )}
        </div>
      )}

      {audiencePoll && audiencePoll.length > 0 && (
        <div className="mb-5 rounded-2xl border border-indigo-400/30 bg-indigo-950/45 p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-indigo-200">
            <Users className="h-3.5 w-3.5" />
            {isAr ? 'تصويت الجمهور' : 'Audience Poll'}
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {audiencePoll.map((bar, i) => (
              <div key={i} className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-white">
                  <span>{OPTION_LETTERS[i] || i + 1}</span>
                  <span className="font-mono text-amber-300">{bar.pct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-amber-300 transition-all duration-500"
                    style={{ width: `${bar.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {dipWrongOption && phase === 'QUESTION' && (
        <div className="mb-4 rounded-xl border border-cyan-400/35 bg-cyan-500/12 px-4 py-2 text-center text-xs font-bold text-cyan-100">
          {isAr
            ? 'استُهلكت الفرصة الأولى — لديك محاولة ثانية أخيرة!'
            : 'First try missed — take your 2nd try!'}
        </div>
      )}

      {/* Answer Options (Oversized Dedicated True/False or Crisp Large MCQ Cards) */}
      <div className={`grid grid-cols-1 gap-3.5 ${isTrueFalse ? 'sm:grid-cols-2' : 'sm:grid-cols-2'}`}>
        {question.options.map((opt, idx) => {
          const isHidden = hiddenOptions.includes(opt);
          const isDipWrong = dipWrongOption === opt;
          const letter = OPTION_LETTERS[idx] || String(idx + 1);
          const matchedTrue = isTrueToken(opt);
          const matchedFalse = isFalseToken(opt);
          const isTrueBtn =
            isTrueFalse && (hasKnownTfPair ? matchedTrue : matchedTrue || (!matchedFalse && idx === 0));
          const isFalseBtn = isTrueFalse && !isTrueBtn;
          const isCorrectChoice =
            Boolean(question.correctAnswer) &&
            opt.trim().toLowerCase() === question.correctAnswer!.trim().toLowerCase();
          const isSelectedWrong =
            isFeedback && !feedback.isCorrect && feedback.selectedOption === opt;
          const isSelectedCorrect =
            isFeedback && feedback.isCorrect && feedback.selectedOption === opt;

          let stateStyle = isTrueFalse
            ? isTrueBtn
              ? 'border-emerald-400/35 bg-emerald-500/[0.1] text-white hover:border-emerald-300 hover:bg-emerald-500/[0.22] hover:shadow-[0_0_28px_rgba(16,185,129,0.28)]'
              : 'border-rose-400/35 bg-rose-500/[0.1] text-white hover:border-rose-300 hover:bg-rose-500/[0.22] hover:shadow-[0_0_28px_rgba(244,63,94,0.28)]'
            : 'border-white/14 bg-white/[0.05] text-white hover:border-white hover:bg-white/[0.14] hover:shadow-[0_0_26px_rgba(255,255,255,0.16)]';

          if (isFeedback) {
            if (isCorrectChoice || isSelectedCorrect) {
              stateStyle = 'border-emerald-400 bg-emerald-500/28 text-white shadow-[0_0_28px_rgba(16,185,129,0.35)]';
            } else if (isSelectedWrong) {
              stateStyle = 'border-rose-400 bg-rose-500/28 text-white shadow-[0_0_28px_rgba(244,63,94,0.3)]';
            } else {
              stateStyle = 'border-white/8 bg-white/[0.02] text-slate-500';
            }
          } else if (role === 'teacher' && isCorrectChoice) {
            stateStyle = 'border-emerald-400/80 bg-emerald-500/22 text-emerald-50';
          } else if (!canAnswer) {
            stateStyle = 'border-white/10 bg-white/[0.03] text-slate-300 cursor-default';
          }

          if (isHidden) {
            stateStyle = 'border-white/5 bg-white/[0.01] text-slate-600 line-through opacity-35 cursor-not-allowed';
          } else if (isDipWrong) {
            stateStyle = 'border-rose-500/45 bg-rose-500/15 text-rose-200 line-through opacity-60 cursor-not-allowed';
          }

          return (
            <button
              key={`${question.id}_${idx}`}
              type="button"
              disabled={!canAnswer || phase !== 'QUESTION' || isHidden || isDipWrong}
              onClick={() => onSubmit(opt)}
              className={`flex w-full items-center justify-between gap-4 rounded-2xl border-2 px-5 text-start transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                isTrueFalse
                  ? compactForTeacher
                    ? 'min-h-[60px] py-3'
                    : 'min-h-[84px] justify-center py-5 text-center'
                  : compactForTeacher
                  ? 'min-h-[54px] py-2.5'
                  : 'min-h-[68px] py-4'
              } ${stateStyle}`}
            >
              <div
                className={`flex min-w-0 items-center gap-3.5 ${
                  isTrueFalse && !compactForTeacher ? 'justify-center' : 'flex-1'
                }`}
              >
                {isTrueFalse ? (
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                      isFalseBtn ? 'bg-rose-500/25 text-rose-300' : 'bg-emerald-500/25 text-emerald-300'
                    }`}
                  >
                    {isFalseBtn ? <X className="h-6 w-6 stroke-[3]" /> : <Check className="h-6 w-6 stroke-[3]" />}
                  </span>
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/14 font-mono text-sm font-black text-white">
                    {letter}
                  </span>
                )}
                <span
                  dir="auto"
                  className={`font-display font-bold leading-snug ${
                    isTrueFalse
                      ? compactForTeacher
                        ? 'text-base'
                        : 'text-xl sm:text-2xl'
                      : compactForTeacher
                      ? 'text-sm'
                      : 'text-base sm:text-lg'
                  }`}
                >
                  {opt}
                </span>
              </div>

              {!isTrueFalse &&
                ((isFeedback && isCorrectChoice) || (role === 'teacher' && isCorrectChoice) ? (
                  <Check className="h-5 w-5 shrink-0 text-emerald-400" />
                ) : isSelectedWrong ? (
                  <X className="h-5 w-5 shrink-0 text-rose-400" />
                ) : null)}
            </button>
          );
        })}
      </div>

      <div className="mt-6 text-center text-sm font-semibold sm:text-base">
        {isFeedback ? (
          feedback.isCorrect ? (
            <p className="text-emerald-300">{t.feedbackRight(activeTeamName)}</p>
          ) : feedback.timedOut ? (
            <p className="text-rose-300">{t.feedbackTimeout}</p>
          ) : (
            <p className="text-rose-300">{t.feedbackWrong}</p>
          )
        ) : canAnswer ? (
          <p className="text-sky-300">{t.promptAnswerRight}</p>
        ) : role === 'teacher' ? (
          <p className="text-xs text-slate-400">{t.promptTeacherHint}</p>
        ) : (
          <p className="text-slate-400">{t.promptWait(activeTeamName)}</p>
        )}
      </div>
    </div>
  );
}
