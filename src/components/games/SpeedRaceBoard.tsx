import { Flag, Gauge, Zap } from 'lucide-react';
import type { RaceState, RoomPhase, TeamId } from '../../shared/types.ts';
import type { Lang } from '../../i18n.ts';

interface SpeedRaceBoardProps {
  lang: Lang;
  state: RaceState;
  phase: RoomPhase;
  currentTurn: TeamId;
  canControl: boolean;
  team1Name: string;
  team2Name: string;
  onBoost: () => void;
}

/** Sleek Mini 4WD (سابق ولاحق) racing car SVG with front rollers, big rear spoiler, spinning rims, and roaring Nitro exhaust */
function Mini4wdCar({
  team,
  boosting,
  nitro,
}: {
  team: TeamId;
  boosting: boolean;
  nitro: boolean;
}) {
  const body = team === 'team1' ? '#0284c7' : '#e11d48';
  const bright = team === 'team1' ? '#38bdf8' : '#fb7185';
  const deep = team === 'team1' ? '#082f49' : '#4c0519';
  const stripe = team === 'team1' ? '#fde047' : '#ffffff';

  return (
    <div className="relative flex items-center">
      {/* Twin Nitro Exhaust Flames behind the car */}
      <div
        className={`pointer-events-none -mr-2 flex flex-col items-end gap-1 transition-all duration-300 ${
          nitro ? 'opacity-100 scale-x-150' : boosting ? 'opacity-90 scale-x-110' : 'opacity-45 scale-x-75'
        }`}
      >
        <div
          className={`h-2.5 rounded-l-full blur-[1px] ${
            nitro
              ? 'w-14 animate-pulse bg-gradient-to-l from-white via-[#00ff85] to-transparent'
              : 'w-9 bg-gradient-to-l from-amber-200 via-orange-500 to-transparent'
          }`}
        />
        <div
          className={`h-2.5 rounded-l-full blur-[1px] ${
            nitro
              ? 'w-12 animate-pulse bg-gradient-to-l from-white via-cyan-300 to-transparent'
              : 'w-8 bg-gradient-to-l from-amber-200 via-orange-500 to-transparent'
          }`}
        />
      </div>

      {/* Aerodynamic Mini 4WD Car Body */}
      <svg
        width="96"
        height="48"
        viewBox="0 0 112 56"
        className={`overflow-visible drop-shadow-[0_10px_18px_rgba(0,0,0,0.85)] ${
          nitro ? 'scale-110' : ''
        } transition-transform duration-300`}
      >
        <defs>
          <linearGradient id={`car_${team}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={bright} />
            <stop offset="55%" stopColor={body} />
            <stop offset="100%" stopColor={deep} />
          </linearGradient>
        </defs>

        {/* Ground speed shadow */}
        <ellipse cx="56" cy="48" rx="44" ry="5" fill="rgba(0,0,0,0.6)" />

        {/* Rear huge aerodynamic downforce wing */}
        <path d="M10 10 L32 10 L26 24 L14 24 Z" fill={deep} stroke={bright} strokeWidth="2" />
        <line x1="12" y1="13" x2="30" y2="13" stroke={stripe} strokeWidth="2.5" />

        {/* Sculpted Mini 4WD chassis */}
        <path
          d="M16 36 L22 21 Q38 15 62 17 L96 29 Q104 33 102 38 L18 40 Z"
          fill={`url(#car_${team})`}
          stroke="#e2e8f0"
          strokeWidth="1.6"
        />
        {/* Lightning racing stripe */}
        <path
          d="M28 29 L56 26 L52 31 L84 31 L74 35 L40 36 Z"
          fill={stripe}
          opacity="0.92"
        />

        {/* Tinted aerodynamic cockpit visor */}
        <path
          d="M42 20 Q58 14 74 23 L68 28 L42 27 Z"
          fill="#0f172a"
          stroke="#38bdf8"
          strokeWidth="1.4"
        />
        <line x1="49" y1="19" x2="62" y2="21" stroke="rgba(255,255,255,0.55)" strokeWidth="2" strokeLinecap="round" />

        {/* Headlight beam cone */}
        <polygon points="100,32 132,20 132,42" fill="rgba(254,249,195,0.22)" />

        {/* Mini 4WD Front Guide Rollers */}
        <circle cx="101" cy="34" r="5" fill={nitro ? '#00ff85' : '#fde047'} stroke="#0f172a" strokeWidth="1.5" />
        <circle cx="10" cy="33" r="4.5" fill={bright} stroke="#0f172a" strokeWidth="1.5" />

        {/* Spinning Wheels */}
        <g>
          <circle cx="30" cy="40" r="10.5" fill="#0f172a" stroke={bright} strokeWidth="2.5" />
          <circle cx="30" cy="40" r="4" fill="#f8fafc" />
          <circle cx="82" cy="40" r="10.5" fill="#0f172a" stroke={bright} strokeWidth="2.5" />
          <circle cx="82" cy="40" r="4" fill="#f8fafc" />
        </g>
      </svg>
    </div>
  );
}

export function SpeedRaceBoard({
  lang,
  state,
  phase,
  currentTurn,
  canControl,
  team1Name,
  team2Name,
  onBoost,
}: SpeedRaceBoardProps) {
  const activeCanBoost = phase === 'AIMING' && canControl;
  const activeName = currentTurn === 'team1' ? team1Name : team2Name;
  const isNitroFlash = Boolean(state.lastBoost?.isNitro);

  const renderLane = (team: TeamId, name: string, pos: number) => {
    const isBlue = team === 'team1';
    const pct = Math.max(8, Math.min(92, (pos / Math.max(1, state.trackLength)) * 84 + 8));
    const justBoosted = state.lastBoost?.team === team;
    const isNitro = justBoosted && Boolean(state.lastBoost?.isNitro);

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs sm:text-sm">
          <div className="flex items-center gap-2 font-display font-bold text-white">
            <span
              className={`h-3 w-3 rounded-full shadow ${
                isBlue ? 'bg-[#38bdf8] shadow-[#38bdf8]/70' : 'bg-rose-500 shadow-rose-500/70'
              }`}
            />
            <span>{name}</span>
            {justBoosted && state.lastBoost && (
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-black text-slate-950 animate-bounce ${
                  isNitro ? 'bg-[#00ff85]' : 'bg-amber-300'
                }`}
              >
                +{state.lastBoost.steps} {isNitro ? 'NITRO!' : state.lastBoost.steps === 2 ? 'TURBO' : ''}
              </span>
            )}
          </div>
          <span className="font-mono text-xs font-bold tabular-nums text-slate-300">
            {pos} / {state.trackLength}
          </span>
        </div>

        {/* High-Speed Neon Mini 4WD Track Lane */}
        <div
          dir="ltr"
          className={`relative h-24 overflow-hidden rounded-2xl border-2 bg-[#070b14] shadow-[inset_0_6px_18px_rgba(0,0,0,0.9)] ${
            isNitro
              ? 'border-[#00ff85] shadow-[0_0_32px_rgba(0,255,133,0.4)]'
              : isBlue
              ? 'border-sky-400/35'
              : 'border-rose-400/35'
          }`}
        >
          {/* Neon Guide Rails */}
          <div
            className={`absolute inset-x-0 top-0 h-[3px] ${
              isBlue ? 'bg-gradient-to-r from-sky-500/40 via-sky-300 to-sky-500/40' : 'bg-gradient-to-r from-rose-500/40 via-rose-300 to-rose-500/40'
            }`}
          />
          <div
            className={`absolute inset-x-0 bottom-0 h-[3px] ${
              isBlue ? 'bg-gradient-to-r from-sky-500/40 via-sky-300 to-sky-500/40' : 'bg-gradient-to-r from-rose-500/40 via-rose-300 to-rose-500/40'
            }`}
          />

          {/* Animated Rushing Asphalt Dashes */}
          <div
            className="absolute inset-y-0 left-0 w-[200%] opacity-30"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, #ffffff 0px, #ffffff 28px, transparent 28px, transparent 64px)',
              backgroundSize: '64px 3px',
              backgroundRepeat: 'repeat-x',
              backgroundPosition: '0 50%',
              animation: `raceScroll ${isNitro ? '0.28s' : '0.85s'} linear infinite`,
            }}
          />

          {/* Speed Streak Light Trails behind racer */}
          <div
            className={`absolute left-0 top-0 bottom-0 transition-all duration-700 ease-out ${
              isBlue
                ? 'bg-gradient-to-r from-sky-600/5 via-sky-500/20 to-sky-300/45'
                : 'bg-gradient-to-r from-rose-600/5 via-rose-500/20 to-rose-300/45'
            }`}
            style={{ width: `${pct}%` }}
          />

          {/* Checkered Finish Gate */}
          <div
            className="absolute right-0 top-0 bottom-0 w-5 opacity-95"
            style={{
              backgroundImage:
                'linear-gradient(45deg, #fff 25%, transparent 25%), linear-gradient(-45deg, #fff 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #fff 75%), linear-gradient(-45deg, transparent 75%, #fff 75%)',
              backgroundSize: '10px 10px',
              backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0',
              backgroundColor: '#0f172a',
            }}
          />

          {/* Sleek Mini 4WD Racer */}
          <div
            style={{ left: `${pct}%` }}
            className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
          >
            <Mini4wdCar team={team} boosting={justBoosted} nitro={isNitro} />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`ps-glass relative flex flex-col items-center justify-center overflow-hidden rounded-3xl px-5 py-8 sm:px-8 ${
        isNitroFlash ? 'ring-2 ring-[#00ff85]/60' : ''
      }`}
    >
      <style>{`
        @keyframes raceScroll {
          from { transform: translateX(0); }
          to { transform: translateX(-64px); }
        }
      `}</style>

      {/* Anime-style diagonal backdrop streaks */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(56,189,248,0.14),transparent_60%),radial-gradient(ellipse_at_50%_100%,rgba(244,63,94,0.12),transparent_60%)]" />

      <div className="relative z-10 mb-6 flex w-full max-w-[740px] items-center justify-between text-xs font-semibold text-slate-300 sm:text-sm">
        <div className="flex items-center gap-2 text-white">
          <Gauge className="h-4 w-4 text-fuchsia-300" />
          <span>
            {state.lastBoost
              ? lang === 'ar'
                ? `${state.lastBoost.team === 'team1' ? team1Name : team2Name} انطلق بسرعة +${state.lastBoost.steps}${state.lastBoost.isNitro ? ' نيترو خارق!' : ''}`
                : `${state.lastBoost.team === 'team1' ? team1Name : team2Name} surged +${state.lastBoost.steps}${state.lastBoost.isNitro ? ' NITRO BOOST!' : ''}`
              : lang === 'ar'
              ? 'أول سيارة تتجاوز خط النهاية تفوز بالسباق!'
              : 'First Mini 4WD across the finish line wins!'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-slate-300">
          <Flag className="h-4 w-4 text-amber-300" />
          <span>{state.trackLength}</span>
        </div>
      </div>

      <div className="relative z-10 w-full max-w-[740px] space-y-6">
        {renderLane('team1', team1Name, state.team1Pos)}
        {renderLane('team2', team2Name, state.team2Pos)}
      </div>

      <div className="relative z-10 mt-8 flex flex-col items-center gap-2">
        {activeCanBoost ? (
          <button
            type="button"
            onClick={onBoost}
            className={`inline-flex min-h-[60px] items-center gap-3 rounded-full px-12 py-3 font-display text-lg font-extrabold text-white shadow-[0_14px_45px_rgba(0,0,0,0.65)] ring-2 ring-white/60 transition hover:scale-105 active:scale-95 ${
              currentTurn === 'team1'
                ? 'bg-gradient-to-r from-[#0070d1] via-sky-400 to-[#00ff85]'
                : 'bg-gradient-to-r from-rose-600 via-orange-500 to-amber-400'
            }`}
          >
            <Zap className="h-5 w-5 fill-current" />
            {lang === 'ar' ? 'انطلق بالنيترو!' : 'ENGAGE NITRO!'}
          </button>
        ) : (
          <div className="text-sm font-medium text-slate-300">
            {phase === 'AIMING'
              ? lang === 'ar'
                ? `${activeName} يستعد للانطلاق...`
                : `${activeName} charging nitro...`
              : lang === 'ar'
              ? `أجب صح لإطلاق سيارة ${activeName}`
              : `${activeName} answering to boost`}
          </div>
        )}
      </div>
    </div>
  );
}
