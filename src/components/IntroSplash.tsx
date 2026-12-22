import { useEffect, useState } from 'react';
import { PLAY_LOGO_URL } from '../constants.ts';

interface IntroSplashProps {
  onDone: () => void;
}

const PARTICLES = [
  { left: '14%', top: '76%', size: 3, dur: '2.9s', delay: '0.1s' },
  { left: '26%', top: '62%', size: 2, dur: '2.4s', delay: '0.4s' },
  { left: '34%', top: '80%', size: 4, dur: '3.2s', delay: '0.2s' },
  { left: '46%', top: '74%', size: 2.5, dur: '2.7s', delay: '0.6s' },
  { left: '54%', top: '82%', size: 3, dur: '3.0s', delay: '0.15s' },
  { left: '66%', top: '68%', size: 2, dur: '2.5s', delay: '0.5s' },
  { left: '78%', top: '78%', size: 3.5, dur: '3.1s', delay: '0.3s' },
  { left: '88%', top: '64%', size: 2, dur: '2.6s', delay: '0.45s' },
  { left: '22%', top: '34%', size: 2.5, dur: '3.3s', delay: '0.25s' },
  { left: '74%', top: '28%', size: 2.5, dur: '3.0s', delay: '0.35s' },
];

export function IntroSplash({ onDone }: IntroSplashProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const exitTimer = window.setTimeout(() => setExiting(true), 2250);
    const doneTimer = window.setTimeout(() => onDone(), 2850);
    const onKey = () => {
      setExiting(true);
      window.setTimeout(onDone, 360);
    };
    window.addEventListener('keydown', onKey, { once: true });
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [onDone]);

  const handleSkip = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(onDone, 380);
  };

  return (
    <div
      translate="no"
      onClick={handleSkip}
      role="presentation"
      className={`notranslate fixed inset-0 z-[100] flex cursor-pointer items-center justify-center overflow-hidden bg-[#02050c] transition-all duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting ? 'pointer-events-none scale-[1.06] opacity-0' : 'scale-100 opacity-100'
      }`}
    >
      <style>{`
        @keyframes introAuraBloom {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(0.45); }
          45% { opacity: 1; transform: translate(-50%, -50%) scale(1.05); }
          100% { opacity: 0.72; transform: translate(-50%, -50%) scale(1.22); }
        }
        @keyframes introRingExpand {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(0.22); }
          25% { opacity: 0.85; }
          100% { opacity: 0; transform: translate(-50%, -50%) scale(2.35); }
        }
        @keyframes introBeamSweepLeft {
          0% { opacity: 0; transform: rotate(-28deg) translateX(-18%); }
          45% { opacity: 0.55; }
          100% { opacity: 0; transform: rotate(-18deg) translateX(12%); }
        }
        @keyframes introBeamSweepRight {
          0% { opacity: 0; transform: rotate(28deg) translateX(18%); }
          45% { opacity: 0.55; }
          100% { opacity: 0; transform: rotate(18deg) translateX(-12%); }
        }
        @keyframes introLogoReveal {
          0% {
            opacity: 0;
            transform: scale(0.74) translateY(14px);
            filter: blur(16px) brightness(0.6);
          }
          48% {
            opacity: 1;
            transform: scale(1.03) translateY(0px);
            filter: blur(0px) brightness(1.25);
          }
          100% {
            opacity: 1;
            transform: scale(1) translateY(0px);
            filter: blur(0px) brightness(1);
          }
        }
        @keyframes introSheenSweep {
          0%, 28% { transform: translateX(-140%) skewX(-24deg); opacity: 0; }
          45% { opacity: 0.9; }
          76%, 100% { transform: translateX(240%) skewX(-24deg); opacity: 0; }
        }
        @keyframes introProgress {
          0% { transform: scaleX(0); opacity: 0.3; }
          20% { opacity: 1; }
          100% { transform: scaleX(1); opacity: 0.95; }
        }
        @keyframes introFloatDust {
          0% { opacity: 0; transform: translateY(18px) scale(0.6); }
          35% { opacity: 0.78; }
          100% { opacity: 0; transform: translateY(-110px) scale(1.1); }
        }
      `}</style>

      {/* Deep Radial Volumetric Atmosphere */}
      <div
        style={{ animation: 'introAuraBloom 2.4s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
        className="pointer-events-none absolute top-1/2 left-1/2 h-[640px] w-[640px] rounded-full bg-[radial-gradient(circle,rgba(0,112,209,0.44)_0%,rgba(56,152,255,0.16)_38%,transparent_72%)] blur-2xl"
      />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgba(0,112,209,0.22),transparent_55%)]" />

      {/* Converging Diagonal Volumetric Light Beams */}
      <div
        style={{ animation: 'introBeamSweepLeft 2.1s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
        className="pointer-events-none absolute -top-1/3 left-[18%] h-[160%] w-[240px] bg-gradient-to-b from-white/25 via-[#3898ff]/18 to-transparent blur-2xl"
      />
      <div
        style={{ animation: 'introBeamSweepRight 2.1s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
        className="pointer-events-none absolute -top-1/3 right-[18%] h-[160%] w-[240px] bg-gradient-to-b from-white/25 via-[#3898ff]/18 to-transparent blur-2xl"
      />

      {/* Expanding Concentric Shockwave Rings */}
      <div
        style={{ animation: 'introRingExpand 1.9s cubic-bezier(0.16, 1, 0.3, 1) 0.12s forwards' }}
        className="pointer-events-none absolute top-1/2 left-1/2 h-[320px] w-[320px] rounded-full border border-[#5eb1ff]/50 shadow-[0_0_40px_rgba(0,112,209,0.45)]"
      />
      <div
        style={{ animation: 'introRingExpand 2.0s cubic-bezier(0.16, 1, 0.3, 1) 0.34s forwards' }}
        className="pointer-events-none absolute top-1/2 left-1/2 h-[220px] w-[220px] rounded-full border border-white/35"
      />

      {/* Floating Starlight Bokeh Particles */}
      {PARTICLES.map((p, i) => (
        <span
          key={i}
          style={{
            left: p.left,
            top: p.top,
            width: p.size,
            height: p.size,
            animation: `introFloatDust ${p.dur} ease-out ${p.delay} forwards`,
          }}
          className="pointer-events-none absolute rounded-full bg-sky-200 shadow-[0_0_12px_rgba(125,211,252,0.9)]"
        />
      ))}

      {/* Center Logo Stage */}
      <div className="relative z-10 flex flex-col items-center">
        <div
          style={{ animation: 'introLogoReveal 1.35s cubic-bezier(0.16, 1, 0.3, 1) 0.08s both' }}
          className="relative overflow-hidden px-6 py-4"
        >
          {/* Ambient halo behind logo */}
          <div className="pointer-events-none absolute inset-6 rounded-full bg-[#3898ff]/28 blur-3xl" />

          <img
            src={PLAY_LOGO_URL}
            alt="Logo"
            referrerPolicy="no-referrer"
            className="relative z-10 h-28 w-auto object-contain drop-shadow-[0_14px_45px_rgba(0,112,209,0.65)] sm:h-36 md:h-40"
          />

          {/* Sharp Metallic Diagonal Sheen Glint */}
          <div
            style={{ animation: 'introSheenSweep 2.1s ease-in-out 0.15s forwards' }}
            className="pointer-events-none absolute inset-y-0 left-0 z-20 w-24 bg-gradient-to-r from-transparent via-white/75 to-transparent mix-blend-overlay blur-[1px]"
          />
        </div>

        {/* Razor-thin Glowing Light Bar (zero text clutter) */}
        <div className="mt-8 h-[2px] w-44 overflow-hidden rounded-full bg-white/10 sm:w-56">
          <div
            style={{
              transformOrigin: 'center center',
              animation: 'introProgress 2.15s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both',
            }}
            className="h-full w-full rounded-full bg-gradient-to-r from-transparent via-[#5eb1ff] to-transparent shadow-[0_0_16px_rgba(94,177,255,0.95)]"
          />
        </div>
      </div>
    </div>
  );
}
