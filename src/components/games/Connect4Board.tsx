import { useState } from 'react';
import type { Connect4State, RoomPhase, TeamId } from '../../shared/types.ts';
import type { Lang } from '../../i18n.ts';

interface Connect4BoardProps {
  lang: Lang;
  state: Connect4State;
  phase: RoomPhase;
  currentTurn: TeamId;
  canControl: boolean;
  team1Name: string;
  team2Name: string;
  onDrop: (column: number) => void;
}

export function Connect4Board({
  lang,
  state,
  phase,
  currentTurn,
  canControl,
  team1Name,
  team2Name,
  onDrop,
}: Connect4BoardProps) {
  const [hoverCol, setHoverCol] = useState<number | null>(null);
  const activeCanPlay = phase === 'AIMING' && canControl;
  const activeName = currentTurn === 'team1' ? team1Name : team2Name;

  const isWinningCell = (r: number, c: number) =>
    Boolean(state.winningCells?.some(([wr, wc]) => wr === r && wc === c));

  const isColumnFull = (col: number) => state.board[0]?.[col] !== null;

  return (
    <div className="ps-glass relative flex flex-col items-center justify-center overflow-hidden rounded-3xl px-4 py-6 sm:px-8 sm:py-8">
      {/* Subtle Ambient Stadium Glow */}
      <div
        className={`pointer-events-none absolute -top-24 h-56 w-56 rounded-full blur-[90px] transition-colors duration-500 ${
          currentTurn === 'team1' ? 'bg-[#0070d1]/25' : 'bg-rose-500/25'
        }`}
      />

      {/* Turn / Round Header */}
      <div className="relative z-10 mb-5 flex w-full max-w-[520px] items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-300">
          <span
            className={`h-3 w-3 rounded-full ${
              currentTurn === 'team1'
                ? 'bg-[#3898ff] shadow-[0_0_12px_#3898ff]'
                : 'bg-rose-500 shadow-[0_0_12px_#f43f5e]'
            }`}
          />
          <span className="truncate max-w-[240px]">
            {phase === 'GOAL'
              ? state.lastRoundWinner === 'draw'
                ? lang === 'ar'
                  ? 'تعادل!'
                  : 'Draw Round!'
                : lang === 'ar'
                ? `${state.lastRoundWinner === 'team1' ? team1Name : team2Name} فاز بالجولة!`
                : `${state.lastRoundWinner === 'team1' ? team1Name : team2Name} wins the round!`
              : activeCanPlay
              ? lang === 'ar'
                ? 'دورك — اختر عموداً لإسقاط القرص'
                : 'Your turn — click a column to drop'
              : phase === 'AIMING'
              ? lang === 'ar'
                ? `${activeName} يختار عموداً...`
                : `${activeName} is choosing a column...`
              : lang === 'ar'
              ? `الجولة ${state.roundNumber}`
              : `Round ${state.roundNumber}`}
          </span>
        </div>
        <div className="font-mono text-xs font-bold text-slate-400">
          R{state.roundNumber}
        </div>
      </div>

      {/* Drop Column Indicator Strip */}
      <div
        dir="ltr"
        className="relative z-10 mb-2 grid w-full max-w-[520px] grid-cols-7 gap-2 px-3 sm:px-4"
      >
        {Array.from({ length: state.cols }).map((_, col) => {
          const full = isColumnFull(col);
          const highlighted = activeCanPlay && !full && hoverCol === col;
          return (
            <button
              key={col}
              type="button"
              disabled={!activeCanPlay || full}
              onMouseEnter={() => setHoverCol(col)}
              onMouseLeave={() => setHoverCol(null)}
              onClick={() => activeCanPlay && !full && onDrop(col)}
              aria-label={`Drop in column ${col + 1}`}
              className="flex h-8 items-center justify-center rounded-lg transition-all disabled:cursor-default"
            >
              <span
                className={`h-6 w-6 rounded-full transition-all duration-150 ${
                  highlighted
                    ? currentTurn === 'team1'
                      ? 'scale-110 bg-gradient-to-br from-[#5eb1ff] to-[#0070d1] shadow-[0_0_18px_rgba(56,152,255,0.85)]'
                      : 'scale-110 bg-gradient-to-br from-rose-400 to-rose-600 shadow-[0_0_18px_rgba(244,63,94,0.85)]'
                    : 'bg-white/[0.06] opacity-40'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Glass Board Frame */}
      <div
        dir="ltr"
        className="relative z-10 w-full max-w-[520px] rounded-3xl border border-white/15 bg-gradient-to-b from-[#0f2547]/90 via-[#0a1b36]/95 to-[#061124] p-3 shadow-[0_24px_70px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.18)] sm:p-4"
      >
        <div className="grid grid-cols-7 gap-2 sm:gap-2.5">
          {state.board.map((row, rIdx) =>
            row.map((cell, cIdx) => {
              const win = isWinningCell(rIdx, cIdx);
              const isLast =
                state.lastDrop?.row === rIdx && state.lastDrop?.col === cIdx;
              const colFull = isColumnFull(cIdx);
              const colHovered = activeCanPlay && !colFull && hoverCol === cIdx;

              return (
                <button
                  key={`${rIdx}-${cIdx}`}
                  type="button"
                  disabled={!activeCanPlay || colFull}
                  onMouseEnter={() => setHoverCol(cIdx)}
                  onMouseLeave={() => setHoverCol(null)}
                  onClick={() => activeCanPlay && !colFull && onDrop(cIdx)}
                  className={`relative aspect-square w-full rounded-full transition-all duration-150 ${
                    cell === null
                      ? colHovered
                        ? 'bg-[#040a15]/80 ring-2 ring-white/25'
                        : 'bg-[#040a15]/85 shadow-[inset_0_4px_10px_rgba(0,0,0,0.8)]'
                      : 'bg-[#040a15]/85'
                  } ${activeCanPlay && !colFull ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {cell && (
                    <span
                      className={`block h-full w-full rounded-full transition-transform ${
                        cell === 'team1'
                          ? 'bg-gradient-to-br from-[#68bdff] via-[#0070d1] to-[#004590] shadow-[inset_0_3px_6px_rgba(255,255,255,0.45),0_0_16px_rgba(0,112,209,0.5)]'
                          : 'bg-gradient-to-br from-rose-300 via-rose-500 to-rose-800 shadow-[inset_0_3px_6px_rgba(255,255,255,0.4),0_0_16px_rgba(244,63,94,0.5)]'
                      } ${
                        win
                          ? 'scale-105 ring-4 ring-[#00ff85] shadow-[0_0_28px_rgba(0,255,133,0.9)]'
                          : isLast
                          ? 'animate-modal-rise ring-2 ring-white/75'
                          : ''
                      }`}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Team Key */}
      <div className="relative z-10 mt-5 flex items-center gap-6 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded-full bg-gradient-to-br from-[#68bdff] to-[#0055ad]" />
          <span className="font-semibold text-white">{team1Name}</span>
        </div>
        <span className="text-white/20">vs</span>
        <div className="flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded-full bg-gradient-to-br from-rose-300 to-rose-700" />
          <span className="font-semibold text-white">{team2Name}</span>
        </div>
      </div>
    </div>
  );
}
