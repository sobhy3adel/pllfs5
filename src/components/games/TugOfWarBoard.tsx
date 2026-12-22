import { Flame } from 'lucide-react';
import type { RoomPhase, TeamId, TugState } from '../../shared/types.ts';
import type { Lang } from '../../i18n.ts';

interface TugOfWarBoardProps {
  lang: Lang;
  state: TugState;
  phase: RoomPhase;
  currentTurn: TeamId;
  canControl: boolean;
  team1Name: string;
  team2Name: string;
  onPull: () => void;
}

export function TugOfWarBoard({
  lang,
  state,
  phase,
  currentTurn,
  canControl,
  team1Name,
  team2Name,
  onPull,
}: TugOfWarBoardProps) {
  const activeCanPull = phase === 'AIMING' && canControl;
  const activeName = currentTurn === 'team1' ? team1Name : team2Name;

  // Position range: -target .. +target (negative = team1 left, positive = team2 right)
  const pct = 50 + (state.position / Math.max(1, state.target)) * 42;
  const slots = Array.from({ length: state.target * 2 + 1 }, (_, i) => i - state.target);

  return (
    <div className="ps-glass relative flex flex-col items-center justify-center overflow-hidden rounded-3xl px-5 py-10 sm:px-10 sm:py-12">
      {/* Side Team Glows */}
      <div className="pointer-events-none absolute -left-24 top-1/2 h-64 w-64 -translate-y-1/2 rounded-full bg-[#0070d1]/20 blur-[90px]" />
      <div className="pointer-events-none absolute -right-24 top-1/2 h-64 w-64 -translate-y-1/2 rounded-full bg-rose-500/20 blur-[90px]" />

      {/* Header */}
      <div className="relative z-10 mb-8 flex w-full max-w-[680px] items-center justify-between">
        <div className="text-start">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#5eb1ff]">
            {lang === 'ar' ? 'الفريق الأول' : 'Team 1'}
          </div>
          <div className="font-display text-lg font-extrabold text-white sm:text-xl">
            {team1Name}
          </div>
        </div>
        <div className="text-center font-mono text-xs text-slate-400">
          {lang === 'ar'
            ? `اسحب ${state.target} خطوات للفوز`
            : `Pull ${state.target} steps to win`}
        </div>
        <div className="text-end">
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
            {lang === 'ar' ? 'الفريق الثاني' : 'Team 2'}
          </div>
          <div className="font-display text-lg font-extrabold text-white sm:text-xl">
            {team2Name}
          </div>
        </div>
      </div>

      {/* Neon Rope Track */}
      <div dir="ltr" className="relative z-10 w-full max-w-[680px] py-10">
        {/* Finish Zones */}
        <div className="absolute left-0 top-0 bottom-0 w-[10%] rounded-l-2xl border-r border-[#3898ff]/50 bg-[#0070d1]/20" />
        <div className="absolute right-0 top-0 bottom-0 w-[10%] rounded-r-2xl border-l border-rose-500/50 bg-rose-500/20" />

        {/* Rope Line */}
        <div className="relative h-4 w-full overflow-hidden rounded-full border border-white/20 bg-[#1a2233] shadow-[inset_0_2px_8px_rgba(0,0,0,0.8)]">
          <div
            className="h-full w-full opacity-90"
            style={{
              backgroundImage:
                'repeating-linear-gradient(-45deg, #f59e0b 0px, #f59e0b 10px, #b45309 10px, #b45309 20px)',
            }}
          />
        </div>

        {/* Step Markers */}
        <div className="mt-4 flex items-center justify-between px-[8%]">
          {slots.map((s) => (
            <span
              key={s}
              className={`h-2.5 w-2.5 rounded-full transition-all ${
                s === 0
                  ? 'h-3.5 w-3.5 bg-white'
                  : s === state.position
                  ? 'scale-125 bg-[#00ff85]'
                  : s < 0
                  ? 'bg-[#3898ff]/45'
                  : 'bg-rose-500/45'
              }`}
            />
          ))}
        </div>

        {/* Glowing Center Knot */}
        <div
          style={{ left: `${pct}%` }}
          className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-[65%] transition-all duration-500 ease-out"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-[#00ff85] to-[#0070d1] shadow-[0_0_32px_rgba(0,255,133,0.85)]">
            <span className="font-mono text-sm font-black text-slate-950">
              {Math.abs(state.position)}
            </span>
          </div>
        </div>
      </div>

      {/* Action Control */}
      <div className="relative z-10 mt-6 flex flex-col items-center gap-3">
        {activeCanPull ? (
          <button
            type="button"
            onClick={onPull}
            className={`inline-flex min-h-[58px] items-center gap-3 rounded-full px-10 py-3 font-display text-lg font-extrabold text-white shadow-[0_14px_40px_rgba(0,0,0,0.5)] transition-all hover:scale-105 active:scale-95 ${
              currentTurn === 'team1'
                ? 'bg-gradient-to-r from-[#0070d1] to-[#3898ff] ring-2 ring-white/50'
                : 'bg-gradient-to-r from-rose-600 to-rose-400 ring-2 ring-white/50'
            }`}
          >
            <Flame className="h-5 w-5" />
            {lang === 'ar' ? 'اسحب الحبل الآن!' : 'PULL NOW!'}
          </button>
        ) : (
          <div className="text-sm font-medium text-slate-300">
            {phase === 'AIMING'
              ? lang === 'ar'
                ? `${activeName} يسحب الحبل...`
                : `${activeName} is pulling...`
              : lang === 'ar'
              ? `أجب صح لفتح سحبة ${activeName}`
              : `${activeName} answering to earn a pull`}
          </div>
        )}
      </div>
    </div>
  );
}
