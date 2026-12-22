import type { RoomPhase, TeamId, XoState } from '../shared/types.ts';
import type { Lang } from '../i18n.ts';

interface XoBoardProps {
  lang: Lang;
  xo: XoState;
  phase: RoomPhase;
  currentTurn: TeamId;
  canControl: boolean;
  team1Name: string;
  team2Name: string;
  onMove: (cellIndex: number) => void;
}

/** SVG beam line coordinates in a 300x300 viewBox for each winning combo */
const LINE_COORDS: Record<string, [number, number, number, number]> = {
  '0,1,2': [28, 50, 272, 50],
  '3,4,5': [28, 150, 272, 150],
  '6,7,8': [28, 250, 272, 250],
  '0,3,6': [50, 28, 50, 272],
  '1,4,7': [150, 28, 150, 272],
  '2,5,8': [250, 28, 250, 272],
  '0,4,8': [32, 32, 268, 268],
  '2,4,6': [268, 32, 32, 268],
};

function XMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} fill="none">
      <line
        x1="22"
        y1="22"
        x2="78"
        y2="78"
        stroke="currentColor"
        strokeWidth="14"
        strokeLinecap="round"
      />
      <line
        x1="78"
        y1="22"
        x2="22"
        y2="78"
        stroke="currentColor"
        strokeWidth="14"
        strokeLinecap="round"
      />
    </svg>
  );
}

function OMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} fill="none">
      <circle cx="50" cy="50" r="29" stroke="currentColor" strokeWidth="14" />
    </svg>
  );
}

export function XoBoard({
  lang,
  xo,
  phase,
  currentTurn,
  canControl,
  team1Name,
  team2Name,
  onMove,
}: XoBoardProps) {
  const isAr = lang === 'ar';
  const winKey = xo.winningLine ? [...xo.winningLine].sort((a, b) => a - b).join(',') : '';
  const beam = winKey ? LINE_COORDS[winKey] : null;
  const activeName = currentTurn === 'team1' ? team1Name : team2Name;
  const activeSymbol = currentTurn === 'team1' ? 'X' : 'O';
  const canPlaceNow = phase === 'AIMING' && canControl;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-b from-[#071124] via-[#050b16] to-[#040811] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.65)] sm:p-10">
      {/* Subtle ambient glow matching active turn */}
      <div
        className={`pointer-events-none absolute -top-28 left-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full blur-3xl transition-colors duration-500 ${
          currentTurn === 'team1' ? 'bg-[#0070d1]/25' : 'bg-[#e11d48]/22'
        }`}
      />

      {/* Top Round / Player Legend */}
      <div className="relative z-10 mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs font-bold">
          <span className="rounded-full border border-white/12 bg-white/[0.06] px-3 py-1 font-mono text-slate-200">
            {isAr ? `الجولة ${xo.roundNumber}` : `ROUND ${xo.roundNumber}`}
          </span>
          <span
            className={`text-sm font-semibold ${
              currentTurn === 'team1' ? 'text-[#5eb1ff]' : 'text-rose-400'
            }`}
          >
            {phase === 'AIMING'
              ? canControl
                ? isAr
                  ? `اختر مربعاً لوضع ${activeSymbol}`
                  : `Pick a square to place ${activeSymbol}`
                : isAr
                ? `بانتظار ${activeName} (${activeSymbol})...`
                : `Waiting for ${activeName} (${activeSymbol})...`
              : phase === 'GOAL'
              ? xo.lastRoundWinner === 'draw'
                ? isAr
                  ? 'تعادل! جاري بدء جولة جديدة'
                  : 'Draw! Starting next round'
                : isAr
                ? 'فوز بالجولة!'
                : 'Round Won!'
              : isAr
              ? `دور ${activeName}`
              : `${activeName}'s Turn`}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs font-semibold">
          <div className="flex items-center gap-1.5 text-[#5eb1ff]">
            <XMark className="h-4 w-4" />
            <span>{team1Name}</span>
          </div>
          <span className="text-white/20">/</span>
          <div className="flex items-center gap-1.5 text-rose-400">
            <OMark className="h-4 w-4" />
            <span>{team2Name}</span>
          </div>
        </div>
      </div>

      {/* 3x3 Neon Glass Grid */}
      <div className="relative mx-auto aspect-square w-full max-w-[440px]">
        <div className="grid h-full w-full grid-cols-3 grid-rows-3 gap-3 sm:gap-3.5">
          {xo.board.map((cell, idx) => {
            const isWinCell = Boolean(xo.winningLine?.includes(idx));
            const isLast = xo.lastMoveIndex === idx;
            const clickable = canPlaceNow && cell === null;

            return (
              <button
                key={idx}
                type="button"
                disabled={!clickable}
                onClick={() => onMove(idx)}
                className={`group relative flex items-center justify-center rounded-2xl border transition-all duration-200 ${
                  isWinCell
                    ? cell === 'team1'
                      ? 'border-[#5eb1ff] bg-[#0070d1]/30 shadow-[0_0_32px_rgba(56,152,255,0.5)]'
                      : 'border-rose-400 bg-rose-500/25 shadow-[0_0_32px_rgba(244,63,94,0.45)]'
                    : isLast
                    ? 'border-white/40 bg-white/[0.08]'
                    : clickable
                    ? 'cursor-pointer border-white/15 bg-white/[0.045] hover:scale-[1.03] hover:border-white/75 hover:bg-white/[0.11] hover:shadow-[0_0_24px_rgba(255,255,255,0.12)]'
                    : 'cursor-default border-white/10 bg-white/[0.025]'
                }`}
              >
                {cell === 'team1' && (
                  <XMark className="animate-modal-rise h-[56%] w-[56%] text-[#3898ff] drop-shadow-[0_0_18px_rgba(56,152,255,0.7)]" />
                )}
                {cell === 'team2' && (
                  <OMark className="animate-modal-rise h-[56%] w-[56%] text-[#fb7185] drop-shadow-[0_0_18px_rgba(251,113,133,0.7)]" />
                )}
                {cell === null && clickable && (
                  <div className="opacity-0 transition-opacity duration-150 group-hover:opacity-35">
                    {currentTurn === 'team1' ? (
                      <XMark className="h-14 w-14 text-[#3898ff] sm:h-16 sm:w-16" />
                    ) : (
                      <OMark className="h-14 w-14 text-[#fb7185] sm:h-16 sm:w-16" />
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Winning Beam Overlay */}
        {beam && (
          <svg
            viewBox="0 0 300 300"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <line
              x1={beam[0]}
              y1={beam[1]}
              x2={beam[2]}
              y2={beam[3]}
              stroke={xo.lastRoundWinner === 'team1' ? '#7cc4ff' : '#fda4af'}
              strokeWidth="12"
              strokeLinecap="round"
              className="drop-shadow-[0_0_18px_rgba(255,255,255,0.85)]"
            />
          </svg>
        )}
      </div>
    </div>
  );
}
