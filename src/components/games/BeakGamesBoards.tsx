import { Check, Flame, Gift, Heart, Shield, Sparkles, Trophy, X, Zap } from 'lucide-react';
import type {
  DoubleState,
  DoubleStrategy,
  MillionaireState,
  MysteryState,
  QuizRaceState,
  RoomPhase,
  SurvivalState,
  TeamId,
} from '../../shared/types.ts';
import {
  DOUBLE_RISK_LOSS,
  DOUBLE_RISK_WIN,
  DOUBLE_SAFE_WIN,
  formatPrize,
} from '../../shared/gameEngines.ts';
import type { Lang } from '../../i18n.ts';

// ---------------------------------------------------------------------------
// 1. Quiz Race Board
// ---------------------------------------------------------------------------

interface QuizRaceBoardProps {
  lang: Lang;
  state: QuizRaceState;
  score: { team1: number; team2: number };
  team1Name: string;
  team2Name: string;
  activeTeam: TeamId;
}

export function QuizRaceBoard({
  lang,
  state,
  score,
  team1Name,
  team2Name,
  activeTeam,
}: QuizRaceBoardProps) {
  const isAr = lang === 'ar';
  const target = Math.max(1, state.targetScore);

  const lanes: Array<{
    team: TeamId;
    name: string;
    pts: number;
    streak: number;
    best: number;
    colorBar: string;
    glow: string;
    badge: string;
  }> = [
    {
      team: 'team1',
      name: team1Name,
      pts: score.team1,
      streak: state.team1Streak,
      best: state.bestStreak.team1,
      colorBar: 'from-sky-500 to-cyan-300',
      glow: 'shadow-[0_0_26px_rgba(56,189,248,0.45)]',
      badge: 'text-sky-300 bg-sky-500/15 border-sky-400/35',
    },
    {
      team: 'team2',
      name: team2Name,
      pts: score.team2,
      streak: state.team2Streak,
      best: state.bestStreak.team2,
      colorBar: 'from-rose-500 to-orange-300',
      glow: 'shadow-[0_0_26px_rgba(244,63,94,0.45)]',
      badge: 'text-rose-300 bg-rose-500/15 border-rose-400/35',
    },
  ];

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[2rem] border border-white/12 bg-gradient-to-br from-[#071329] via-[#0b1936] to-[#060c19] p-6 sm:p-8 shadow-2xl">
      <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-sky-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-20 h-64 w-64 rounded-full bg-amber-400/12 blur-3xl" />

      <div className="relative z-10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-300 border border-sky-400/30">
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-extrabold text-white sm:text-xl">
              {isAr ? 'سباق الأسئلة' : 'Quiz Race'}
            </h2>
            <p className="text-xs text-slate-400">
              {isAr ? `أول من يصل إلى ${target} نقاط يفوز` : `First to ${target} points wins`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3.5 py-1.5 text-xs font-bold text-amber-200">
          <Trophy className="h-3.5 w-3.5" />
          <span className="tabular-nums">{target}</span>
        </div>
      </div>

      <div className="relative z-10 my-auto space-y-6 py-4">
        {lanes.map((lane) => {
          const pct = Math.min(100, Math.round((lane.pts / target) * 100));
          const isTurn = activeTeam === lane.team;
          return (
            <div
              key={lane.team}
              className={`rounded-3xl border p-4 sm:p-5 transition-all duration-300 ${
                isTurn
                  ? 'border-white/30 bg-white/[0.08] shadow-[0_12px_40px_rgba(0,0,0,0.4)]'
                  : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`h-3 w-3 rounded-full ${
                      lane.team === 'team1' ? 'bg-sky-400' : 'bg-rose-400'
                    } ${isTurn ? 'animate-pulse' : ''}`}
                  />
                  <span className="font-display text-base font-extrabold text-white sm:text-lg">
                    {lane.name}
                  </span>
                  {lane.streak >= 2 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/18 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                      <Flame className="h-3 w-3" />
                      {lane.streak}x
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400">
                    {isAr ? `أعلى سلسلة: ${lane.best}` : `Best: ${lane.best}`}
                  </span>
                  <span className={`rounded-full border px-3 py-0.5 font-mono text-sm font-black tabular-nums ${lane.badge}`}>
                    {lane.pts} / {target}
                  </span>
                </div>
              </div>

              <div className="relative h-7 w-full overflow-hidden rounded-full border border-white/10 bg-[#050a14]">
                <div
                  className={`flex h-full items-center justify-end rounded-full bg-gradient-to-r ${lane.colorBar} ${lane.glow} pr-2.5 transition-all duration-700 ease-out`}
                  style={{ width: `${Math.max(lane.pts > 0 ? 9 : 0, pct)}%` }}
                >
                  {lane.pts > 0 && <Zap className="h-4 w-4 text-slate-950/80" />}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="relative z-10 text-center text-xs font-medium text-slate-400">
        {state.lastPoint
          ? state.lastPoint.isCorrect
            ? isAr
              ? `${state.lastPoint.team === 'team1' ? team1Name : team2Name} خطف نقطة وتقدم!`
              : `${state.lastPoint.team === 'team1' ? team1Name : team2Name} surged forward!`
            : isAr
            ? 'إجابة غير موفقة — انكسرت السلسلة وتنتقل الفرصة'
            : 'Missed — streak reset, turn passes'
          : isAr
          ? 'أجب بسرعة لتبني سلسلة الانتصارات'
          : 'Answer accurately to build your streak'}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Who Wants to Be a Millionaire Board
// ---------------------------------------------------------------------------

interface MillionaireBoardProps {
  lang: Lang;
  state: MillionaireState;
  team1Name: string;
  team2Name: string;
  activeTeam: TeamId;
}

export function MillionaireBoard({
  lang,
  state,
  team1Name,
  team2Name,
  activeTeam,
}: MillionaireBoardProps) {
  const isAr = lang === 'ar';
  const activeLevel = activeTeam === 'team1' ? state.team1Level : state.team2Level;
  const activeName = activeTeam === 'team1' ? team1Name : team2Name;

  const reversedLadder = state.ladder
    .map((amount, idx) => ({ amount, idx }))
    .reverse();

  return (
    <div className="relative flex h-full w-full flex-col gap-4 overflow-hidden rounded-[2rem] border border-amber-400/20 bg-gradient-to-b from-[#110d2e] via-[#0a081e] to-[#060512] p-5 sm:p-6 shadow-2xl">
      <div className="pointer-events-none absolute left-1/2 top-0 h-56 w-56 -translate-x-1/2 rounded-full bg-amber-400/12 blur-3xl" />

      {/* Header team prizes */}
      <div className="relative z-10 grid grid-cols-2 gap-3">
        {(
          [
            {
              team: 'team1' as TeamId,
              name: team1Name,
              prize: state.team1Prize,
              level: state.team1Level,
              eliminated: state.team1Eliminated,
              lifelines: state.team1Lifelines,
            },
            {
              team: 'team2' as TeamId,
              name: team2Name,
              prize: state.team2Prize,
              level: state.team2Level,
              eliminated: state.team2Eliminated,
              lifelines: state.team2Lifelines,
            },
          ]
        ).map((item) => {
          const isTurn = activeTeam === item.team && !item.eliminated;
          return (
            <div
              key={item.team}
              className={`rounded-2xl border p-3.5 transition-all ${
                item.eliminated
                  ? 'border-rose-500/25 bg-rose-950/20 opacity-75'
                  : isTurn
                  ? 'border-amber-400/60 bg-amber-500/10 shadow-[0_0_24px_rgba(245,158,11,0.18)]'
                  : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-display text-sm font-extrabold text-white">
                  {item.name}
                </span>
                {item.eliminated ? (
                  <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                    {isAr ? 'خارج' : 'OUT'}
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-amber-300">Q{Math.min(15, item.level + 1)}</span>
                )}
              </div>
              <div className="mt-1 font-mono text-lg font-black tabular-nums text-amber-300 sm:text-xl">
                {formatPrize(item.prize)}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'fifty', label: '50:50', ok: item.lifelines.fifty },
                    { key: 'audience', label: isAr ? 'جمهور' : 'Poll', ok: item.lifelines.audience },
                    { key: 'dip', label: isAr ? 'فرصة 2' : '2nd', ok: item.lifelines.dip },
                  ]
                ).map((lf) => (
                  <span
                    key={lf.key}
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      lf.ok
                        ? 'border-indigo-400/40 bg-indigo-500/15 text-indigo-100'
                        : 'border-white/10 bg-white/[0.02] text-slate-500 line-through'
                    }`}
                  >
                    {lf.label}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Gold Prize Ladder */}
      <div className="relative z-10 flex-1 overflow-y-auto pr-1">
        <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-amber-300/80">
          <span>{isAr ? `سلّم الجائزة — ${activeName}` : `Prize Ladder — ${activeName}`}</span>
          <span>{isAr ? 'المحطات الآمنة: $1,000 / $32,000' : 'Safe: $1,000 / $32,000'}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
          {reversedLadder.map(({ amount, idx }) => {
            const isSafe = state.safeIndices.includes(idx);
            const isCurrent = idx === activeLevel;
            const isCleared = idx < activeLevel;
            return (
              <div
                key={idx}
                className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-xs font-bold tabular-nums transition-all ${
                  isCurrent
                    ? 'border-amber-300 bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.45)] scale-[1.03]'
                    : isCleared
                    ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                    : isSafe
                    ? 'border-amber-400/40 bg-indigo-950/60 text-amber-200'
                    : 'border-white/10 bg-white/[0.03] text-slate-300'
                }`}
              >
                <span className="opacity-70">{idx + 1}</span>
                <span>{formatPrize(amount)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {state.lastOutcome && (
        <div
          className={`relative z-10 rounded-xl border px-3.5 py-2 text-center text-xs font-bold ${
            state.lastOutcome.isCorrect
              ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          {state.lastOutcome.isCorrect
            ? isAr
              ? `إجابة صحيحة! الجائزة الحالية ${formatPrize(state.lastOutcome.prize)}`
              : `Correct! Locked at ${formatPrize(state.lastOutcome.prize)}`
            : isAr
            ? `خرج من السباق عند المحطة الآمنة ${formatPrize(state.lastOutcome.prize)}`
            : `Eliminated! Drops to safe haven ${formatPrize(state.lastOutcome.prize)}`}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Survival Board
// ---------------------------------------------------------------------------

interface SurvivalBoardProps {
  lang: Lang;
  state: SurvivalState;
  team1Name: string;
  team2Name: string;
  activeTeam: TeamId;
}

export function SurvivalBoard({
  lang,
  state,
  team1Name,
  team2Name,
  activeTeam,
}: SurvivalBoardProps) {
  const isAr = lang === 'ar';

  const fighters: Array<{
    team: TeamId;
    name: string;
    lives: number;
    eliminated: boolean;
    accent: string;
  }> = [
    {
      team: 'team1',
      name: team1Name,
      lives: state.team1Lives,
      eliminated: state.team1Eliminated,
      accent: 'from-sky-500/20 to-indigo-500/5 border-sky-400/40',
    },
    {
      team: 'team2',
      name: team2Name,
      lives: state.team2Lives,
      eliminated: state.team2Eliminated,
      accent: 'from-rose-500/20 to-orange-500/5 border-rose-400/40',
    },
  ];

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[2rem] border border-rose-500/20 bg-gradient-to-br from-[#1d0811] via-[#12050c] to-[#080306] p-6 sm:p-8 shadow-2xl">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-600/15 blur-3xl" />

      <div className="relative z-10 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold text-white sm:text-xl">
            {isAr ? 'البقاء للأقوى' : 'Survival'}
          </h2>
          <p className="text-xs text-rose-200/70">
            {isAr ? 'كل خطأ يخصم قلباً — الصفر يعني الخروج!' : 'Each mistake costs a heart — zero means eliminated!'}
          </p>
        </div>
        <span className="rounded-full border border-rose-400/35 bg-rose-500/15 px-3.5 py-1 font-mono text-xs font-bold text-rose-200">
          {isAr ? `الجولة ${state.roundNumber}` : `Round ${state.roundNumber}`}
        </span>
      </div>

      <div className="relative z-10 my-auto grid grid-cols-1 gap-4 py-6 sm:grid-cols-2">
        {fighters.map((f) => {
          const isTurn = activeTeam === f.team && !f.eliminated;
          return (
            <div
              key={f.team}
              className={`flex flex-col items-center justify-center rounded-3xl border bg-gradient-to-b p-6 text-center transition-all duration-300 ${
                f.eliminated
                  ? 'border-white/10 from-slate-900/80 to-black/70 opacity-60 grayscale'
                  : isTurn
                  ? `${f.accent} shadow-[0_0_32px_rgba(244,63,94,0.22)] scale-[1.02]`
                  : 'border-white/10 from-white/[0.04] to-transparent'
              }`}
            >
              <span className="font-display text-lg font-extrabold text-white">{f.name}</span>
              <div className="mt-4 flex items-center justify-center gap-2.5">
                {Array.from({ length: state.maxLives }).map((_, i) => {
                  const alive = i < f.lives;
                  return (
                    <Heart
                      key={i}
                      className={`h-9 w-9 transition-all duration-300 ${
                        alive
                          ? 'fill-rose-500 text-rose-300 drop-shadow-[0_0_12px_rgba(244,63,94,0.7)]'
                          : 'fill-transparent text-slate-600 scale-90'
                      }`}
                    />
                  );
                })}
              </div>
              <div className="mt-4 text-xs font-bold uppercase tracking-widest">
                {f.eliminated ? (
                  <span className="text-rose-400">{isAr ? 'تم إقصاؤه' : 'ELIMINATED'}</span>
                ) : isTurn ? (
                  <span className="text-amber-300">{isAr ? 'الدور الحالي' : 'IN DANGER — YOUR TURN'}</span>
                ) : (
                  <span className="text-emerald-300/80">{isAr ? `${f.lives} قلوب متبقية` : `${f.lives} lives left`}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="relative z-10 text-center text-xs font-medium text-rose-200/75">
        {state.lastHit
          ? state.lastHit.survived
            ? isAr
              ? `${state.lastHit.team === 'team1' ? team1Name : team2Name} نجا بجدارة!`
              : `${state.lastHit.team === 'team1' ? team1Name : team2Name} survived the round!`
            : isAr
            ? `${state.lastHit.team === 'team1' ? team1Name : team2Name} خسر قلباً (${state.lastHit.livesLeft} متبقية)`
            : `${state.lastHit.team === 'team1' ? team1Name : team2Name} lost a heart (${state.lastHit.livesLeft} left)`
          : isAr
          ? 'ابقَ صامداً حتى يسقط منافسك'
          : 'Stay alive until your opponent falls'}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Double or Nothing Board
// ---------------------------------------------------------------------------

interface DoubleBoardProps {
  lang: Lang;
  state: DoubleState;
  score: { team1: number; team2: number };
  team1Name: string;
  team2Name: string;
  activeTeam: TeamId;
  activeTeamName: string;
  phase: RoomPhase;
  canChoose: boolean;
  onChooseStrategy: (strategy: DoubleStrategy) => void;
}

export function DoubleOrNothingBoard({
  lang,
  state,
  score,
  team1Name,
  team2Name,
  activeTeam,
  activeTeamName,
  phase,
  canChoose,
  onChooseStrategy,
}: DoubleBoardProps) {
  const isAr = lang === 'ar';
  const showChooser = phase === 'AIMING' && state.pendingChoice;

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[2rem] border border-violet-400/20 bg-gradient-to-br from-[#170c22] via-[#100d24] to-[#071819] p-6 sm:p-8 shadow-2xl">
      <div className="pointer-events-none absolute -left-20 top-10 h-60 w-60 rounded-full bg-rose-500/16 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 bottom-10 h-60 w-60 rounded-full bg-emerald-500/14 blur-3xl" />

      {/* Scoreboard */}
      <div className="relative z-10 grid grid-cols-3 items-center gap-3">
        <div
          className={`rounded-2xl border p-3 text-center ${
            activeTeam === 'team1'
              ? 'border-sky-400/60 bg-sky-500/12'
              : 'border-white/10 bg-white/[0.03]'
          }`}
        >
          <div className="truncate text-xs font-bold text-slate-300">{team1Name}</div>
          <div className="font-mono text-2xl font-black text-white tabular-nums">{score.team1}</div>
        </div>
        <div className="text-center">
          <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
            {isAr ? 'الهدف' : 'TARGET'}
          </div>
          <div className="font-mono text-xl font-black text-amber-200 tabular-nums">
            {state.targetScore}
          </div>
        </div>
        <div
          className={`rounded-2xl border p-3 text-center ${
            activeTeam === 'team2'
              ? 'border-rose-400/60 bg-rose-500/12'
              : 'border-white/10 bg-white/[0.03]'
          }`}
        >
          <div className="truncate text-xs font-bold text-slate-300">{team2Name}</div>
          <div className="font-mono text-2xl font-black text-white tabular-nums">{score.team2}</div>
        </div>
      </div>

      {/* Strategy Selection */}
      <div className="relative z-10 my-auto py-4">
        {showChooser ? (
          <div className="mx-auto max-w-xl">
            <div className="mb-5 text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-500/12 px-4 py-1 text-xs font-bold text-amber-200">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{isAr ? `دور ${activeTeamName}` : `${activeTeamName}'s Turn`}</span>
              </div>
              <h3 className="mt-3 font-display text-xl font-extrabold text-white sm:text-2xl">
                {isAr ? 'اختر استراتيجيتك قبل ظهور السؤال' : 'Choose Your Strategy Before the Question'}
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <button
                type="button"
                disabled={!canChoose}
                onClick={() => onChooseStrategy('risk')}
                className={`group flex flex-col items-center justify-center rounded-3xl border-2 p-6 text-center transition-all ${
                  canChoose
                    ? 'border-rose-400/60 bg-rose-500/12 hover:border-rose-300 hover:bg-rose-500/22 hover:scale-[1.03] hover:shadow-[0_0_32px_rgba(244,63,94,0.35)] cursor-pointer'
                    : 'border-white/12 bg-white/[0.03] opacity-70 cursor-default'
                }`}
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/25 text-rose-200">
                  <Flame className="h-6 w-6" />
                </span>
                <span className="mt-3 font-display text-xl font-black text-white">
                  {isAr ? 'مجازفة ×2' : 'Risk ×2'}
                </span>
                <span className="mt-1 font-mono text-sm font-bold text-rose-200">
                  +{DOUBLE_RISK_WIN} / −{DOUBLE_RISK_LOSS}
                </span>
                <span className="mt-2 text-[11px] text-slate-300">
                  {isAr ? 'مكافأة مضاعفة لكن الخطأ يخصم 3 نقاط' : 'Double reward, but wrong costs 3 pts'}
                </span>
              </button>

              <button
                type="button"
                disabled={!canChoose}
                onClick={() => onChooseStrategy('safe')}
                className={`group flex flex-col items-center justify-center rounded-3xl border-2 p-6 text-center transition-all ${
                  canChoose
                    ? 'border-emerald-400/60 bg-emerald-500/12 hover:border-emerald-300 hover:bg-emerald-500/22 hover:scale-[1.03] hover:shadow-[0_0_32px_rgba(16,185,129,0.35)] cursor-pointer'
                    : 'border-white/12 bg-white/[0.03] opacity-70 cursor-default'
                }`}
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/25 text-emerald-200">
                  <Shield className="h-6 w-6" />
                </span>
                <span className="mt-3 font-display text-xl font-black text-white">
                  {isAr ? 'آمن ×1' : 'Safe ×1'}
                </span>
                <span className="mt-1 font-mono text-sm font-bold text-emerald-200">
                  +{DOUBLE_SAFE_WIN} / 0
                </span>
                <span className="mt-2 text-[11px] text-slate-300">
                  {isAr ? 'نقاط مضمونة بدون أي خصم عند الخطأ' : 'Steady points with zero penalty'}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 text-center">
            {state.currentStrategy && (
              <div
                className={`inline-flex items-center gap-2 rounded-full border px-5 py-2 font-display text-sm font-extrabold ${
                  state.currentStrategy === 'risk'
                    ? 'border-rose-400/50 bg-rose-500/20 text-rose-100'
                    : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                }`}
              >
                {state.currentStrategy === 'risk' ? <Flame className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
                <span>
                  {state.currentStrategy === 'risk'
                    ? isAr
                      ? `مجازفة ×2 (+${DOUBLE_RISK_WIN} / −${DOUBLE_RISK_LOSS})`
                      : `Risk ×2 (+${DOUBLE_RISK_WIN} / −${DOUBLE_RISK_LOSS})`
                    : isAr
                    ? `آمن ×1 (+${DOUBLE_SAFE_WIN} / 0)`
                    : `Safe ×1 (+${DOUBLE_SAFE_WIN} / 0)`}
                </span>
              </div>
            )}
            <p className="text-sm text-slate-400">
              {isAr ? 'السؤال مفتوح الآن — بالتوفيق!' : 'Question is live — good luck!'}
            </p>
          </div>
        )}
      </div>

      <div className="relative z-10 text-center text-xs font-medium text-slate-300">
        {state.lastResult
          ? isAr
            ? `${state.lastResult.team === 'team1' ? team1Name : team2Name}: ${
                state.lastResult.delta >= 0 ? `+${state.lastResult.delta}` : state.lastResult.delta
              } نقطة (${state.lastResult.strategy === 'risk' ? 'مجازفة' : 'آمن'})`
            : `${state.lastResult.team === 'team1' ? team1Name : team2Name}: ${
                state.lastResult.delta >= 0 ? `+${state.lastResult.delta}` : state.lastResult.delta
              } pts (${state.lastResult.strategy === 'risk' ? 'Risk' : 'Safe'})`
          : isAr
          ? 'فكر جيداً قبل اختيار المخاطرة أو الأمان'
          : 'Weigh risk vs reward before every question'}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Mystery Box Board (12 Glowing Boxes)
// ---------------------------------------------------------------------------

interface MysteryBoxBoardProps {
  lang: Lang;
  state: MysteryState;
  score: { team1: number; team2: number };
  team1Name: string;
  team2Name: string;
  activeTeam: TeamId;
  activeTeamName: string;
  phase: RoomPhase;
  canPick: boolean;
  onPickBox: (boxIndex: number) => void;
}

export function MysteryBoxBoard({
  lang,
  state,
  score,
  team1Name,
  team2Name,
  activeTeam,
  activeTeamName,
  phase,
  canPick,
  onPickBox,
}: MysteryBoxBoardProps) {
  const isAr = lang === 'ar';
  const remaining = state.boxes.filter((b) => b.status === 'closed').length;
  const pickPhase = phase === 'AIMING';

  return (
    <div className="relative flex h-full w-full flex-col justify-between gap-4 overflow-hidden rounded-[2rem] border border-amber-400/20 bg-gradient-to-br from-[#170e2e] via-[#0e0a1f] to-[#080512] p-5 sm:p-7 shadow-2xl">
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-64 w-64 -translate-x-1/2 rounded-full bg-amber-400/12 blur-3xl" />

      {/* Header */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
            <Gift className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-extrabold text-white">
              {isAr ? 'صندوق المفاجآت' : 'Mystery Box'}
            </h2>
            <p className="text-xs text-slate-400">
              {pickPhase
                ? isAr
                  ? `دور ${activeTeamName} — اختر صندوقاً مغلقاً`
                  : `${activeTeamName}'s turn — pick a sealed box`
                : isAr
                ? `متبقي ${remaining} صندوقاً مغلقاً`
                : `${remaining} boxes remaining`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs font-bold">
          <span className="rounded-full border border-sky-400/35 bg-sky-500/12 px-3 py-1 text-sky-200">
            {team1Name}: {score.team1}
          </span>
          <span className="rounded-full border border-rose-400/35 bg-rose-500/12 px-3 py-1 text-rose-200">
            {team2Name}: {score.team2}
          </span>
        </div>
      </div>

      {/* 4×3 Glowing Box Grid */}
      <div className="relative z-10 grid flex-1 grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-3.5 content-center">
        {state.boxes.map((box) => {
          const isClosed = box.status === 'closed';
          const isOpen = box.status === 'open';
          const isRevealedRight = box.status === 'revealed' && box.isCorrect === true;
          const isRevealedWrong = box.status === 'revealed' && box.isCorrect === false;

          let cardClass =
            'border-violet-400/40 bg-gradient-to-br from-[#2a1a52]/90 to-[#140d2b]/90 text-white hover:border-amber-300 hover:shadow-[0_0_24px_rgba(251,191,36,0.35)]';
          if (isOpen) {
            cardClass =
              'border-amber-300 bg-gradient-to-br from-amber-400/30 to-yellow-600/20 text-amber-100 shadow-[0_0_28px_rgba(251,191,36,0.5)] scale-[1.03]';
          } else if (isRevealedRight) {
            cardClass =
              'border-emerald-400/70 bg-gradient-to-br from-emerald-500/30 to-emerald-900/40 text-emerald-100';
          } else if (isRevealedWrong) {
            cardClass =
              'border-rose-400/65 bg-gradient-to-br from-rose-500/28 to-rose-950/45 text-rose-100';
          } else if (!canPick || !pickPhase) {
            cardClass = 'border-white/12 bg-white/[0.04] text-slate-300';
          }

          return (
            <button
              key={box.index}
              type="button"
              disabled={!isClosed || !pickPhase || !canPick}
              onClick={() => onPickBox(box.index)}
              className={`relative flex min-h-[76px] sm:min-h-[96px] flex-col items-center justify-center rounded-2xl border-2 p-2 transition-all duration-200 ${cardClass} ${
                isClosed && pickPhase && canPick ? 'cursor-pointer hover:-translate-y-0.5' : 'cursor-default'
              }`}
            >
              {isClosed && (
                <>
                  <span className="font-mono text-xl font-black text-amber-300 sm:text-2xl">
                    {box.index + 1}
                  </span>
                  <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-200/75">
                    {isAr ? 'افتح' : 'OPEN'}
                  </span>
                </>
              )}
              {isOpen && (
                <>
                  <Sparkles className="h-6 w-6 animate-pulse text-amber-300" />
                  <span className="mt-1 text-[10px] font-bold text-amber-200">
                    {isAr ? 'مفتوح' : 'ACTIVE'}
                  </span>
                </>
              )}
              {isRevealedRight && (
                <>
                  <Check className="h-7 w-7 text-emerald-300 stroke-[3]" />
                  <span className="mt-1 max-w-full truncate text-[10px] font-bold text-emerald-100">
                    {box.ownerName || (box.owner === 'team1' ? team1Name : team2Name)}
                  </span>
                </>
              )}
              {isRevealedWrong && (
                <>
                  <X className="h-7 w-7 text-rose-300 stroke-[3]" />
                  <span className="mt-1 max-w-full truncate text-[10px] font-bold text-rose-100">
                    {box.ownerName || (box.owner === 'team1' ? team1Name : team2Name)}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>

      <div className="relative z-10 text-center text-xs font-medium text-slate-400">
        {isAr
          ? `صندوق ${activeTeam === 'team1' ? 'أزرق' : 'أحمر'} • كل إجابة صحيحة تحجز الصندوق باسم فريقك (+1)`
          : 'Every right answer claims the box for your team (+1 pt)'}
      </div>
    </div>
  );
}
