import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Shield, Target } from 'lucide-react';
import type { ClientRole, PenaltyState, PenaltyZone, RoomPhase, TeamId } from '../../shared/types.ts';
import type { Lang } from '../../i18n.ts';

interface PenaltyBoardProps {
  lang: Lang;
  state: PenaltyState;
  phase: RoomPhase;
  currentTurn: TeamId;
  role: ClientRole;
  canControl: boolean;
  isDefender: boolean;
  team1Name: string;
  team2Name: string;
  onShootZone: (zone: PenaltyZone) => void;
  onDiveZone: (zone: PenaltyZone) => void;
}

const ZONE_COORDS: Record<PenaltyZone, { x: number; y: number }> = {
  tl: { x: 20, y: 27 },
  tr: { x: 80, y: 27 },
  center: { x: 50, y: 45 },
  bl: { x: 20, y: 74 },
  br: { x: 80, y: 74 },
};

// Goal frame sits at left 12%..88% (width 76%), top 12%..74% (height 62%)
function goalToStage(x: number, y: number): { sx: number; sy: number } {
  return { sx: 12 + x * 0.76, sy: 12 + y * 0.62 };
}

const DIVE_POSE: Record<
  PenaltyZone,
  { gx: number; gy: number; rot: number; scaleX: number; arcLift: number }
> = {
  tl: { gx: 26, gy: 37, rot: -66, scaleX: 1, arcLift: 13 },
  bl: { gx: 24, gy: 73, rot: -84, scaleX: 1, arcLift: 5 },
  tr: { gx: 74, gy: 37, rot: 66, scaleX: -1, arcLift: 13 },
  br: { gx: 76, gy: 73, rot: 84, scaleX: -1, arcLift: 5 },
  center: { gx: 50, gy: 52, rot: 0, scaleX: 1, arcLift: 10 },
};

const ZONES: PenaltyZone[] = ['tl', 'tr', 'center', 'bl', 'br'];

interface AnimFrameState {
  t: number;
  ballX: number;
  ballY: number;
  ballScale: number;
  ballSpin: number;
  ballBehindKeeper: boolean; // True Z-depth! Ball goes BEHIND keeper & front posts when entering the net!
  shadowX: number;
  shadowY: number;
  shadowScale: number;
  shadowAlpha: number;
  keeperX: number;
  keeperY: number;
  keeperRot: number;
  keeperScaleX: number;
  keeperDiving: boolean;
  strikerPhase: number;
  impactAlpha: number;
  impactScale: number;
  netBulge: number;
  shakeX: number;
  shakeY: number;
  dustAlpha: number;
  dustX: number;
  dustY: number;
  trail: Array<{ x: number; y: number; s: number }>;
  cameraScale: number;
  cameraX: number;
  cameraY: number;
}

const IDLE_FRAME: AnimFrameState = {
  t: 0,
  ballX: 50,
  ballY: 86,
  ballScale: 1.1,
  ballSpin: 0,
  ballBehindKeeper: false,
  shadowX: 50,
  shadowY: 89.5,
  shadowScale: 1.05,
  shadowAlpha: 0.58,
  keeperX: 50,
  keeperY: 71,
  keeperRot: 0,
  keeperScaleX: 1,
  keeperDiving: false,
  strikerPhase: 0,
  impactAlpha: 0,
  impactScale: 0.4,
  netBulge: 0,
  shakeX: 0,
  shakeY: 0,
  dustAlpha: 0,
  dustX: 50,
  dustY: 82,
  trail: [],
  cameraScale: 1,
  cameraX: 0,
  cameraY: 0,
};

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(v: number) {
  return 1 - Math.pow(1 - clamp01(v), 3);
}

function easeInOutQuad(v: number) {
  const t = clamp01(v);
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/** Upgraded pro-level goalkeeper illustration with shaded athletic kit, captain bands, detailed gloves & depth shadows */
function KeeperArtwork({ team, diving }: { team: TeamId; diving: boolean }) {
  const kitPrimary = team === 'team1' ? '#0284c7' : '#e11d48';
  const kitShadow = team === 'team1' ? '#0c4a6e' : '#881337';
  const kitHighlight = team === 'team1' ? '#38bdf8' : '#fb7185';
  const gloveColor = team === 'team1' ? '#fde047' : '#e0f2fe';

  return (
    <svg
      width="132"
      height="144"
      viewBox="0 0 120 132"
      className="overflow-visible drop-shadow-[0_18px_24px_rgba(0,0,0,0.72)]"
    >
      <defs>
        <linearGradient id={`gkKit_${team}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={kitHighlight} />
          <stop offset="45%" stopColor={kitPrimary} />
          <stop offset="100%" stopColor={kitShadow} />
        </linearGradient>
        <linearGradient id="gkSkin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f5cfa6" />
          <stop offset="100%" stopColor="#c48a5b" />
        </linearGradient>
        <linearGradient id="gkShorts" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>
      </defs>

      {/* Athletic Legs, Socks & Pro Cleats */}
      <g>
        <path
          d={diving ? 'M50 76 Q38 97 29 114' : 'M49 74 Q36 92 34 114'}
          stroke="url(#gkSkin)"
          strokeWidth="10.8"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d={diving ? 'M39 95 L29 115' : 'M38 96 L34 115'}
          stroke={kitShadow}
          strokeWidth="11.2"
          strokeLinecap="round"
          fill="none"
        />
        <path d={diving ? 'M36 98 L33 102' : 'M37 98 L35 102'} stroke="#ffffff" strokeWidth="11.4" fill="none" />
        <path d="M18 114 L34 112 L36 119 L19 121 Z" fill="#0f172a" stroke="#f8fafc" strokeWidth="1.1" />

        <path
          d={diving ? 'M70 76 Q79 96 89 111' : 'M71 74 Q84 92 86 114'}
          stroke="url(#gkSkin)"
          strokeWidth="10.8"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d={diving ? 'M80 95 L89 112' : 'M82 96 L86 115'}
          stroke={kitShadow}
          strokeWidth="11.2"
          strokeLinecap="round"
          fill="none"
        />
        <path d={diving ? 'M82 98 L85 102' : 'M83 98 L85 102'} stroke="#ffffff" strokeWidth="11.4" fill="none" />
        <path d="M84 111 L100 113 L99 120 L82 118 Z" fill="#0f172a" stroke="#f8fafc" strokeWidth="1.1" />
      </g>

      {/* Shorts */}
      <path
        d="M41 64 L79 64 L83 82 L63 82 L60 74 L57 82 L37 82 Z"
        fill="url(#gkShorts)"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.2"
      />
      <line x1="40" y1="67" x2="39" y2="81" stroke={kitHighlight} strokeWidth="2.4" />
      <line x1="80" y1="67" x2="81" y2="81" stroke={kitHighlight} strokeWidth="2.4" />

      {/* Broad Shaded Jersey Torso */}
      <path
        d="M35 37 Q60 29 85 37 L79 67 L41 67 Z"
        fill={`url(#gkKit_${team})`}
        stroke={kitShadow}
        strokeWidth="1.6"
      />
      <path d="M39 40 L76 62 L79 53 L45 36 Z" fill="rgba(255,255,255,0.18)" />
      <path d="M51 34 L60 44 L69 34" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="71" cy="44" r="3.6" fill="#ffffff" opacity="0.92" />
      <text x="53" y="57" fill="rgba(255,255,255,0.9)" fontSize="11" fontWeight="900" fontFamily="monospace">
        1
      </text>

      {/* Outstretched Diving Arms & Stitched Pro Gloves */}
      {diving ? (
        <>
          <path d="M38 39 Q21 22 11 8" stroke={`url(#gkKit_${team})`} strokeWidth="10.2" strokeLinecap="round" fill="none" />
          <path d="M82 39 Q99 22 109 8" stroke={`url(#gkKit_${team})`} strokeWidth="10.2" strokeLinecap="round" fill="none" />
          <rect x="9" y="13" width="9" height="4" rx="2" transform="rotate(-38 13 15)" fill="#0f172a" />
          <rect x="102" y="13" width="9" height="4" rx="2" transform="rotate(38 106 15)" fill="#0f172a" />
          <ellipse cx="9" cy="6" rx="9" ry="10" transform="rotate(-24 9 6)" fill={gloveColor} stroke="#0f172a" strokeWidth="1.6" />
          <ellipse cx="111" cy="6" rx="9" ry="10" transform="rotate(24 111 6)" fill={gloveColor} stroke="#0f172a" strokeWidth="1.6" />
        </>
      ) : (
        <>
          <path d="M38 40 Q19 50 13 39" stroke={`url(#gkKit_${team})`} strokeWidth="10.2" strokeLinecap="round" fill="none" />
          <path d="M82 40 Q101 50 107 39" stroke={`url(#gkKit_${team})`} strokeWidth="10.2" strokeLinecap="round" fill="none" />
          <ellipse cx="11" cy="38" rx="8.4" ry="9.4" fill={gloveColor} stroke="#0f172a" strokeWidth="1.6" />
          <ellipse cx="109" cy="38" rx="8.4" ry="9.4" fill={gloveColor} stroke="#0f172a" strokeWidth="1.6" />
        </>
      )}

      {/* Neck & Head */}
      <rect x="54" y="28" width="12" height="9" rx="4" fill="url(#gkSkin)" />
      <circle cx="60" cy="20" r="12" fill="url(#gkSkin)" />
      <path d="M47 18 Q48 5.5 60 5.5 Q72 5.5 73 18 Q68 12 60 13 Q52 12 47 18 Z" fill="#182032" />
      <circle cx="55.5" cy="21" r="1.4" fill="#0f172a" />
      <circle cx="64.5" cy="21" r="1.4" fill="#0f172a" />
      <path d="M56 26 Q60 27.6 64 26" stroke="#7c2d12" strokeWidth="1.3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** Glossy Pro Match Ball SVG with rotation spin */
function SoccerBall({ size = 34, spinDeg = 0 }: { size?: number; spinDeg?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)]">
      <defs>
        <radialGradient id="penProBall" cx="32%" cy="26%" r="74%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="58%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#475569" />
        </radialGradient>
        <clipPath id="penBallClip">
          <circle cx="20" cy="20" r="18" />
        </clipPath>
      </defs>
      <circle cx="20" cy="20" r="18" fill="url(#penProBall)" stroke="#0f172a" strokeWidth="1.8" />
      <g clipPath="url(#penBallClip)" transform={`rotate(${spinDeg} 20 20)`}>
        <polygon points="20,10.5 26.8,15.5 24.2,23.5 15.8,23.5 13.2,15.5" fill="#0f172a" />
        <path
          d="M20 10.5 L20 1 M26.8 15.5 L36.5 11.5 M24.2 23.5 L31 33.5 M15.8 23.5 L9 33.5 M13.2 15.5 L3.5 11.5"
          stroke="#0f172a"
          strokeWidth="1.6"
        />
      </g>
      {/* Fixed top-left specular stadium floodlight glint */}
      <ellipse cx="13.5" cy="11.5" rx="4.5" ry="2.4" transform="rotate(-28 13.5 11.5)" fill="white" opacity="0.55" />
    </svg>
  );
}

/** Dynamic rippling SVG goal net inside the 3D goal box */
function DynamicNetSvg({
  impactX,
  impactY,
  bulge,
}: {
  impactX: number;
  impactY: number;
  bulge: number;
}) {
  const cols = 16;
  const rows = 9;
  const w = 100;
  const h = 100;

  const distort = (px: number, py: number) => {
    if (Math.abs(bulge) <= 0.001) return { x: px, y: py };
    const dx = px - impactX;
    const dy = py - impactY;
    const dist = Math.hypot(dx, dy);
    const influence = Math.exp(-(dist * dist) / 480) * bulge;
    return {
      x: px + dx * 0.25 * influence + (impactX - 50) * 0.11 * influence,
      y: py + dy * 0.22 * influence - 5.8 * influence,
    };
  };

  const { vPaths, hPaths } = useMemo(() => {
    const vp: string[] = [];
    const hp: string[] = [];
    for (let c = 1; c < cols; c++) {
      const bx = (c / cols) * w;
      let d = '';
      for (let r = 0; r <= rows; r++) {
        const p = distort(bx, (r / rows) * h);
        d += r === 0 ? `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}` : ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      }
      vp.push(d);
    }
    for (let r = 1; r < rows; r++) {
      const by = (r / rows) * h;
      let d = '';
      for (let c = 0; c <= cols; c++) {
        const p = distort((c / cols) * w, by);
        d += c === 0 ? `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}` : ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      }
      hp.push(d);
    }
    return { vPaths: vp, hPaths: hp };
  }, [impactX, impactY, bulge]);

  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
      {vPaths.map((d, i) => (
        <path key={`v${i}`} d={d} fill="none" stroke="rgba(255,255,255,0.34)" strokeWidth="0.42" />
      ))}
      {hPaths.map((d, i) => (
        <path key={`h${i}`} d={d} fill="none" stroke="rgba(255,255,255,0.34)" strokeWidth="0.42" />
      ))}
    </svg>
  );
}

export function PenaltyBoard({
  lang,
  state,
  phase,
  currentTurn,
  canControl,
  isDefender,
  team1Name,
  team2Name,
  onShootZone,
  onDiveZone,
}: PenaltyBoardProps) {
  const shooterName = currentTurn === 'team1' ? team1Name : team2Name;
  const keeperTeam: TeamId = currentTurn === 'team1' ? 'team2' : 'team1';
  const keeperName = keeperTeam === 'team1' ? team1Name : team2Name;

  const [keeperWaitLeft, setKeeperWaitLeft] = useState(0);
  useEffect(() => {
    if (!state.keeperWaitEndsAt || state.keeperLocked || phase !== 'AIMING') {
      setKeeperWaitLeft(0);
      return;
    }
    const update = () => {
      setKeeperWaitLeft(Math.max(0, Math.ceil((state.keeperWaitEndsAt! - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 200);
    return () => window.clearInterval(id);
  }, [state.keeperWaitEndsAt, state.keeperLocked, phase]);

  const waitingForKeeper = phase === 'AIMING' && !state.keeperLocked && keeperWaitLeft > 0;
  const canShoot = phase === 'AIMING' && canControl && !waitingForKeeper;
  const canDive =
    isDefender &&
    !canControl &&
    (phase === 'QUESTION' || phase === 'ANSWER_FEEDBACK' || phase === 'AIMING');

  const isReplay = phase === 'REPLAY';
  const isAnimatingKick = (phase === 'GOAL' || phase === 'REPLAY') && Boolean(state.lastKick);
  const lastKick = state.lastKick;
  const shotZone = isAnimatingKick && lastKick ? lastKick.shotZone : null;
  const diveZone = isAnimatingKick && lastKick ? lastKick.keeperZone : null;
  const shotCoord = shotZone ? ZONE_COORDS[shotZone] : null;
  const divePose = diveZone ? DIVE_POSE[diveZone] : null;

  const [frame, setFrame] = useState<AnimFrameState>(IDLE_FRAME);
  const rafRef = useRef<number | null>(null);
  const animKey = `${phase}_${state.kicks.length}_${lastKick?.shotZone || 'none'}_${lastKick?.keeperZone || 'none'}`;

  useEffect(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (!isAnimatingKick || !lastKick || !shotCoord || !divePose) {
      setFrame(IDLE_FRAME);
      return;
    }

    const targetStage = goalToStage(shotCoord.x, shotCoord.y);
    const totalDurationMs = isReplay ? 2600 : 1280;
    const kickDelayMs = isReplay ? 260 : 120;
    const startTs = performance.now();

    const parryDirX = shotCoord.x < 50 ? -1 : shotCoord.x > 50 ? 1 : lastKick.shooter === 'team1' ? 1 : -1;
    const curveMidX = (50 + targetStage.sx) / 2 + (targetStage.sx < 50 ? 4.4 : targetStage.sx > 50 ? -4.4 : 0);

    const step = (now: number) => {
      const elapsed = now - startTs - kickDelayMs;
      if (elapsed < 0) {
        setFrame({
          ...IDLE_FRAME,
          strikerPhase: Math.max(0, (now - startTs) / kickDelayMs) * 0.2,
          cameraScale: isReplay ? 1.05 : 1,
        });
        rafRef.current = requestAnimationFrame(step);
        return;
      }

      const t = clamp01(elapsed / totalDurationMs);
      const IMPACT_T = 0.56;
      const flightU = clamp01(t / IMPACT_T);
      const afterU = clamp01((t - IMPACT_T) / (1 - IMPACT_T));

      let ballX: number;
      let ballY: number;
      let ballScale: number;
      let ballSpin: number;
      let shadowX: number;
      let shadowY: number;
      let shadowScale: number;
      let shadowAlpha: number;
      let netBulge = 0;
      let impactAlpha = 0;
      let impactScale = 0.35;
      let shakeX = 0;
      let shakeY = 0;

      if (t <= IMPACT_T) {
        const u = easeOutCubic(flightU);
        const inv = 1 - u;
        const arcPeakY = Math.min(86, targetStage.sy) - (shotCoord.y < 50 ? 15 : 8);
        ballX = inv * inv * 50 + 2 * inv * u * curveMidX + u * u * targetStage.sx;
        ballY = inv * inv * 86 + 2 * inv * u * arcPeakY + u * u * targetStage.sy;
        ballScale = 1.12 - 0.5 * u;
        ballSpin = u * 980 * (targetStage.sx >= 50 ? 1 : -1);

        shadowX = 50 + (targetStage.sx - 50) * u;
        shadowY = 89.5 + (60 - 89.5) * u;
        const heightOffTurf = Math.max(0, shadowY - ballY);
        shadowScale = Math.max(0.32, 1.05 - u * 0.52 - heightOffTurf * 0.008);
        shadowAlpha = Math.max(0.18, 0.58 - heightOffTurf * 0.008);
      } else if (lastKick.scored) {
        // GOAL: ball travels INSIDE the back of the net BEHIND the keeper and bounces onto goal-line grass!
        const settleU = afterU;
        const gravityDrop = Math.min(1, settleU * 1.48);
        const bounce = settleU > 0.65 ? Math.abs(Math.sin((settleU - 0.65) * 9)) * 4 * (1 - settleU) : 0;
        const netFloorY = 58.5;
        ballX = targetStage.sx + (targetStage.sx < 50 ? -2 : 2) * Math.sin(settleU * Math.PI * 0.7);
        ballY =
          targetStage.sy +
          (Math.max(targetStage.sy + 4, netFloorY) - targetStage.sy) * (gravityDrop * gravityDrop) -
          bounce;
        ballScale = 0.62 - settleU * 0.05;
        ballSpin = (980 + settleU * 260) * (targetStage.sx >= 50 ? 1 : -1);
        shadowX = ballX;
        shadowY = Math.max(ballY + 3, 60);
        shadowScale = 0.44;
        shadowAlpha = 0.36;

        netBulge = Math.sin(settleU * Math.PI * 3.8) * Math.exp(-settleU * 3.4);
        impactAlpha = Math.max(0, 1 - settleU * 2.1);
        impactScale = 0.4 + settleU * 1.9;
        if (settleU < 0.28) {
          const mag = (1 - settleU / 0.28) * 5;
          shakeX = Math.sin(settleU * 95) * mag;
          shakeY = Math.cos(settleU * 82) * mag * 0.65;
        }
      } else {
        // SAVE: ball collides in front of keeper's gloves and deflects outward!
        const pU = afterU;
        const defX = targetStage.sx + parryDirX * (28 * pU + 8 * pU * pU);
        const defY = targetStage.sy - 14 * Math.sin(pU * Math.PI) + 34 * (pU * pU);
        ballX = defX;
        ballY = Math.min(89, defY);
        ballScale = 0.64 + pU * 0.24;
        ballSpin = (980 - pU * 1150) * (targetStage.sx >= 50 ? 1 : -1);

        shadowX = defX;
        shadowY = Math.min(92, Math.max(ballY + 4, 66 + pU * 24));
        const hOff = Math.max(0, shadowY - ballY);
        shadowScale = Math.max(0.28, 0.58 + pU * 0.28 - hOff * 0.005);
        shadowAlpha = Math.max(0.18, 0.48 - hOff * 0.006);

        impactAlpha = Math.max(0, 1 - pU * 2.4);
        impactScale = 0.4 + pU * 2.15;
        if (pU < 0.34) {
          const mag = (1 - pU / 0.34) * 6.5;
          shakeX = Math.sin(pU * 110) * mag;
          shakeY = Math.cos(pU * 95) * mag * 0.7;
        }
      }

      // CRITICAL DEPTH FIX: When scoring, move ball BEHIND the goalkeeper as soon as it passes the goal line!
      const ballBehindKeeper = lastKick.scored && t >= 0.41;

      const keeperU = clamp01((t - 0.04) / (IMPACT_T - 0.02));
      const kEase = easeInOutQuad(keeperU);
      let keeperX = 50 + (divePose.gx - 50) * kEase;
      let keeperY = 71 + (divePose.gy - 71) * kEase - Math.sin(kEase * Math.PI) * divePose.arcLift;
      const keeperRot = divePose.rot * easeOutCubic(keeperU);
      if (t > IMPACT_T) {
        const landU = clamp01((t - IMPACT_T) / 0.44);
        const landFloorY = Math.max(divePose.gy, 74);
        keeperY = divePose.gy + (landFloorY - divePose.gy) * (landU * landU);
        keeperX = divePose.gx + (divePose.gx < 50 ? -1.8 : divePose.gx > 50 ? 1.8 : 0) * landU;
      }

      const trail: Array<{ x: number; y: number; s: number }> = [];
      for (let i = 1; i <= 4; i++) {
        const pt = t - i * 0.028;
        if (pt <= 0 || t > IMPACT_T) break;
        const e = easeOutCubic(clamp01(pt / IMPACT_T));
        const inv = 1 - e;
        const arcPeakY = Math.min(86, targetStage.sy) - (shotCoord.y < 50 ? 15 : 8);
        trail.push({
          x: inv * inv * 50 + 2 * inv * e * curveMidX + e * e * targetStage.sx,
          y: inv * inv * 86 + 2 * inv * e * arcPeakY + e * e * targetStage.sy,
          s: (1.06 - 0.48 * e) * (1 - i * 0.14),
        });
      }

      const dustAlpha =
        t < 0.35
          ? Math.sin((t / 0.35) * Math.PI) * 0.65
          : t > 0.72
          ? Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.45
          : 0;

      const camZoom = isReplay ? 1 + 0.48 * easeOutCubic(clamp01(t * 1.15)) : 1;
      const camX = isReplay ? (50 - targetStage.sx) * 0.42 * easeOutCubic(clamp01(t * 1.15)) : 0;
      const camY = isReplay ? (50 - targetStage.sy) * 0.34 * easeOutCubic(clamp01(t * 1.15)) : 0;

      setFrame({
        t,
        ballX,
        ballY,
        ballScale,
        ballSpin,
        ballBehindKeeper,
        shadowX,
        shadowY,
        shadowScale,
        shadowAlpha,
        keeperX,
        keeperY,
        keeperRot,
        keeperScaleX: divePose.scaleX,
        keeperDiving: t > 0.04,
        strikerPhase: clamp01(t * 2.2),
        impactAlpha,
        impactScale,
        netBulge,
        shakeX,
        shakeY,
        dustAlpha,
        dustX: t < 0.45 ? 50 : divePose.gx,
        dustY: 75,
        trail,
        cameraScale: camZoom,
        cameraX: camX,
        cameraY: camY,
      });

      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [animKey, isAnimatingKick, isReplay]);

  const previewZone = !isAnimatingKick && canDive ? state.keeperSelectedZone : null;
  const previewPose = previewZone ? DIVE_POSE[previewZone] : null;

  // Dynamic Z-layering! When scoring and past the goal line, ball sits strictly BEHIND the keeper!
  const ballZClass = frame.ballBehindKeeper ? 'z-10' : 'z-40';

  return (
    <div className="ps-glass relative flex flex-col items-center justify-center overflow-hidden rounded-3xl px-4 py-6 sm:px-8 sm:py-8">
      <style>{`
        @keyframes penIdleBreath {
          0%, 100% { transform: translate(-50%, -50%) translateY(0px) rotate(0deg); }
          30% { transform: translate(-50%, -50%) translateY(-4px) rotate(-1.6deg); }
          70% { transform: translate(-50%, -50%) translateY(-2px) rotate(1.6deg); }
        }
      `}</style>

      {/* Clean Minimal Header */}
      <div className="mb-4 flex w-full max-w-[740px] flex-wrap items-center justify-between gap-2 text-xs font-semibold sm:text-sm">
        <div className="flex items-center gap-2 text-white">
          <Target className="h-4 w-4 text-[#00ff85]" />
          {isAnimatingKick && lastKick ? (
            <span className={lastKick.scored ? 'text-[#00ff85]' : 'text-amber-300'}>
              {isReplay
                ? lang === 'ar'
                  ? lastKick.scored
                    ? 'إعادة بطيئة · هدف!'
                    : 'إعادة بطيئة · تصدي!'
                  : lastKick.scored
                  ? 'SLOW-MO REPLAY · GOAL!'
                  : 'SLOW-MO REPLAY · SAVED!'
                : lastKick.scored
                ? lang === 'ar'
                  ? 'هدف!'
                  : 'GOAL!'
                : lang === 'ar'
                ? 'تصدي رائع!'
                : 'SAVED!'}
            </span>
          ) : waitingForKeeper && isDefender ? (
            <span className="flex items-center gap-1.5 text-amber-300">
              <Clock className="h-3.5 w-3.5 animate-pulse" />
              {lang === 'ar'
                ? `بسرعة! اختر زاوية التصدي (${keeperWaitLeft}ث)`
                : `Pick your dive corner! (${keeperWaitLeft}s)`}
            </span>
          ) : waitingForKeeper && canControl ? (
            <span className="flex items-center gap-1.5 text-sky-300">
              <Clock className="h-3.5 w-3.5 animate-pulse" />
              {lang === 'ar'
                ? `الحارس يختار زاويته... (${keeperWaitLeft}ث)`
                : `Keeper choosing corner... (${keeperWaitLeft}s)`}
            </span>
          ) : canShoot ? (
            <span className="text-[#00ff85]">{lang === 'ar' ? 'اختر زاوية التسديد الآن!' : 'Shoot now!'}</span>
          ) : canDive ? (
            <span className="text-amber-300">
              {state.keeperLocked
                ? lang === 'ar'
                  ? 'تم قفل زاويتك سراً'
                  : 'Dive locked secretly'
                : lang === 'ar'
                ? 'اختر زاوية التصدي سراً'
                : 'Pick your dive corner secretly'}
            </span>
          ) : (
            <span className="text-slate-300">
              {lang === 'ar' ? `${shooterName} ضد ${keeperName}` : `${shooterName} vs ${keeperName}`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
          <Shield className={`h-3.5 w-3.5 ${state.keeperLocked ? 'text-[#00ff85]' : 'text-slate-400'}`} />
          <span>
            {state.keeperLocked
              ? lang === 'ar'
                ? 'الحارس جاهز'
                : 'Ready'
              : waitingForKeeper
              ? `${keeperWaitLeft}s`
              : '...'}
          </span>
        </div>
      </div>

      {/* Stadium Goal Arena (Layered 3D Depth Stack) */}
      <div
        dir="ltr"
        className="relative aspect-[16/9] w-full max-w-[740px] overflow-hidden rounded-2xl border-2 border-white/15 bg-[#040c18] shadow-[0_26px_70px_rgba(0,0,0,0.85)]"
      >
        {/* Keeper Countdown Bar */}
        {waitingForKeeper && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-50 h-1.5 bg-black/50">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-200"
              style={{ width: `${Math.min(100, (keeperWaitLeft / 6) * 100)}%` }}
            />
          </div>
        )}

        {/* Slow-Mo Replay Broadcast Badge */}
        {isReplay && (
          <div className="pointer-events-none absolute top-3 left-3 z-50 flex items-center gap-2 rounded-md bg-rose-600/95 px-3 py-1 text-[11px] font-black tracking-widest text-white shadow-xl">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
            REPLAY · 0.42×
          </div>
        )}

        {/* Physics Camera Rig */}
        <div
          style={{
            transform: `translate(${frame.shakeX}px, ${frame.shakeY}px) scale(${frame.cameraScale}) translate(${frame.cameraX}%, ${frame.cameraY}%)`,
            transformOrigin: 'center center',
            willChange: 'transform',
          }}
          className="relative h-full w-full"
        >
          {/* Night Stadium Bowl, Volumetric Diagonal Floodlights & Atmospheric Sky */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_15%_0%,rgba(255,255,255,0.3),transparent_42%),radial-gradient(ellipse_at_85%_0%,rgba(255,255,255,0.3),transparent_42%),linear-gradient(180deg,#050b18_0%,#0c2038_42%,#091628_55%,#0b4a2e_57%,#052818_100%)]" />
          {/* Volumetric Floodlight Cones */}
          <div className="pointer-events-none absolute -top-10 left-[4%] h-[78%] w-[24%] -rotate-[22deg] bg-gradient-to-b from-sky-100/20 to-transparent blur-2xl" />
          <div className="pointer-events-none absolute -top-10 right-[4%] h-[78%] w-[24%] rotate-[22deg] bg-gradient-to-b from-sky-100/20 to-transparent blur-2xl" />
          {/* Blurred Crowd Stand Bokeh */}
          <div
            className="absolute inset-x-0 top-[22%] h-[32%] opacity-28"
            style={{
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.9) 1.2px, transparent 2px), radial-gradient(rgba(56,189,248,0.65) 1.2px, transparent 2px)',
              backgroundSize: '18px 12px, 27px 14px',
              backgroundPosition: '0 0, 9px 6px',
            }}
          />
          {/* LED Pitch-Side Advertising Ribbon */}
          <div className="absolute inset-x-0 top-[52.5%] h-[3.2%] bg-gradient-to-r from-[#0070d1] via-[#111827] to-[#e11d48] opacity-80 shadow-[0_0_16px_rgba(0,112,209,0.5)]" />

          {/* Perspective Mowed Turf Stripes & Crisp Pitch Lines */}
          <div
            className="absolute inset-x-0 bottom-0 h-[44.5%]"
            style={{
              background:
                'repeating-linear-gradient(90deg, rgba(16,185,129,0.26) 0px, rgba(16,185,129,0.26) 56px, rgba(4,120,87,0.12) 56px, rgba(4,120,87,0.12) 112px)',
            }}
          />
          <div className="absolute inset-x-0 top-[56%] h-[2.5px] bg-white/75" />
          <div className="absolute left-1/2 top-[56%] h-[44%] w-[78%] -translate-x-1/2 border-x-2 border-white/25" />
          {/* Inner 6-yard Box */}
          <div className="absolute left-1/2 top-[56%] h-[16%] w-[52%] -translate-x-1/2 border-x-2 border-b-2 border-white/30" />
          {/* Penalty Spot */}
          <div className="absolute left-1/2 top-[86%] h-2.5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/85 shadow-[0_0_10px_rgba(255,255,255,0.4)]" />

          {/* LAYER 1 (z-5): 3D Goal Interior Back Shade & Rippling Mesh */}
          <div className="pointer-events-none absolute inset-x-[12%] top-[12%] bottom-[26%] z-0 overflow-hidden rounded-t-md bg-gradient-to-b from-black/52 via-black/32 to-black/18">
            {/* Subtle 3D Side Depth Triangles */}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full opacity-40">
              <polygon points="0,0 7,8 7,96 0,100" fill="rgba(255,255,255,0.12)" />
              <polygon points="100,0 93,8 93,96 100,100" fill="rgba(255,255,255,0.12)" />
              <line x1="7" y1="8" x2="93" y2="8" stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" />
              <line x1="7" y1="96" x2="93" y2="96" stroke="rgba(255,255,255,0.28)" strokeWidth="0.5" />
            </svg>
            <DynamicNetSvg
              impactX={shotCoord ? shotCoord.x : 50}
              impactY={shotCoord ? shotCoord.y : 50}
              bulge={isAnimatingKick && lastKick?.scored ? frame.netBulge : 0}
            />
          </div>

          {/* LAYER 2 (z-10 when GOAL, z-40 otherwise!): Separated Ball Shadow & Spinning Soccer Ball */}
          <div
            style={{
              left: `${frame.shadowX}%`,
              top: `${frame.shadowY}%`,
              opacity: frame.shadowAlpha,
              transform: `translate(-50%, -50%) scale(${frame.shadowScale})`,
            }}
            className="pointer-events-none absolute z-10 h-3 w-8 rounded-full bg-black/82 blur-[2px]"
          />

          {isAnimatingKick &&
            frame.trail.map((pt, i) => (
              <div
                key={i}
                style={{
                  left: `${pt.x}%`,
                  top: `${pt.y}%`,
                  opacity: 0.22 - i * 0.05,
                  transform: `translate(-50%, -50%) scale(${pt.s})`,
                }}
                className={`pointer-events-none absolute ${ballZClass} h-7 w-7 rounded-full bg-white/75 blur-[2px]`}
              />
            ))}

          <div
            style={{
              left: `${frame.ballX}%`,
              top: `${frame.ballY}%`,
              transform: `translate(-50%, -50%) scale(${frame.ballScale})`,
              willChange: 'transform, left, top',
            }}
            className={`pointer-events-none absolute ${ballZClass}`}
          >
            <SoccerBall size={35} spinDeg={frame.ballSpin} />
          </div>

          {/* LAYER 3 (z-20): Goalkeeper on the Goal Line (always IN FRONT of a scored ball inside the net!) */}
          <div className="pointer-events-none absolute inset-x-[12%] top-[12%] bottom-[26%] z-20">
            {/* Contact shadow under goalkeeper's boots */}
            <div
              style={{
                left: `${isAnimatingKick ? frame.keeperX : previewPose ? 50 + (previewPose.gx - 50) * 0.28 : 50}%`,
                top: '98%',
                opacity: isAnimatingKick && frame.keeperDiving ? 0.35 : 0.62,
              }}
              className="absolute h-3 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/80 blur-[3px]"
            />

            {/* Keeper Dust Puff */}
            {isAnimatingKick && frame.dustAlpha > 0.02 && (
              <div
                style={{
                  left: `${frame.dustX}%`,
                  top: `${frame.dustY}%`,
                  opacity: frame.dustAlpha,
                }}
                className="absolute h-6 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/45 blur-md"
              />
            )}

            <div
              style={
                isAnimatingKick
                  ? {
                      left: `${frame.keeperX}%`,
                      top: `${frame.keeperY}%`,
                      transform: `translate(-50%, -50%) rotate(${frame.keeperRot}deg) scaleX(${frame.keeperScaleX})`,
                      willChange: 'transform, left, top',
                    }
                  : previewPose
                  ? {
                      left: `${50 + (previewPose.gx - 50) * 0.28}%`,
                      top: '70%',
                      transform: `translate(-50%, -50%) rotate(${previewPose.rot * 0.14}deg)`,
                      transition: 'all 260ms ease-out',
                    }
                  : {
                      left: '50%',
                      top: '71%',
                      animation: 'penIdleBreath 2.3s ease-in-out infinite',
                    }
              }
              className="absolute"
            >
              <KeeperArtwork team={keeperTeam} diving={frame.keeperDiving} />
            </div>
          </div>

          {/* LAYER 4 (z-30): Metallic White Front Goal Posts & Crossbar + Clean Interactive Target Reticles */}
          <div className="pointer-events-none absolute inset-x-[12%] top-[12%] bottom-[26%] z-30 rounded-t-md border-x-[8px] border-t-[8px] border-white shadow-[0_0_28px_rgba(255,255,255,0.28)]" />

          <div className="absolute inset-x-[12%] top-[12%] bottom-[26%] z-30">
            {!isAnimatingKick &&
              ZONES.map((zone) => {
                const z = ZONE_COORDS[zone];
                const isSelectedKeeper = state.keeperSelectedZone === zone;
                const interactive = canShoot || canDive;
                const lockedForStriker = canControl && waitingForKeeper;
                if (!interactive && !isSelectedKeeper && !lockedForStriker) return null;

                return (
                  <button
                    key={zone}
                    type="button"
                    disabled={!interactive}
                    onClick={() => {
                      if (canShoot) onShootZone(zone);
                      else if (canDive) onDiveZone(zone);
                    }}
                    aria-label={zone}
                    style={{ left: `${z.x}%`, top: `${z.y}%` }}
                    className={`absolute flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 transition-all duration-150 sm:h-14 sm:w-14 ${
                      canShoot
                        ? 'cursor-pointer border-[#00ff85]/85 bg-[#00ff85]/14 text-[#00ff85] hover:scale-125 hover:bg-[#00ff85]/35 hover:shadow-[0_0_28px_rgba(0,255,133,0.78)]'
                        : lockedForStriker
                        ? 'cursor-wait border-white/25 bg-white/[0.05] text-white/30'
                        : isSelectedKeeper
                        ? 'cursor-pointer scale-110 border-amber-300 bg-amber-400/32 text-amber-200 shadow-[0_0_26px_rgba(251,191,36,0.72)] ring-4 ring-amber-300/25'
                        : waitingForKeeper && canDive
                        ? 'cursor-pointer animate-pulse border-amber-300/90 bg-amber-400/18 text-amber-200 hover:scale-120 hover:bg-amber-400/38'
                        : 'cursor-pointer border-sky-300/75 bg-[#0070d1]/18 text-sky-200 hover:scale-120 hover:bg-[#0070d1]/42'
                    }`}
                  >
                    {canDive ? (
                      <Shield className="h-5 w-5" />
                    ) : (
                      <span className="h-3 w-3 rounded-full bg-current shadow-[0_0_12px_currentColor]" />
                    )}
                  </button>
                );
              })}

            {/* Impact Burst Ring */}
            {isAnimatingKick && shotCoord && frame.impactAlpha > 0.02 && (
              <div
                style={{
                  left: `${shotCoord.x}%`,
                  top: `${shotCoord.y}%`,
                  opacity: frame.impactAlpha,
                  transform: `translate(-50%, -50%) scale(${frame.impactScale})`,
                }}
                className="pointer-events-none absolute"
              >
                <div
                  className={`h-24 w-24 rounded-full border-4 ${
                    lastKick?.scored
                      ? 'border-[#00ff85] bg-[#00ff85]/22 shadow-[0_0_32px_#00ff85]'
                      : 'border-amber-300 bg-white/45 shadow-[0_0_36px_#fbbf24]'
                  }`}
                />
              </div>
            )}
          </div>

          {/* LAYER 5 (z-40): Foreground Striker Stepping Through Kick */}
          <div
            style={
              isAnimatingKick
                ? {
                    transform: `translate(${-50 + frame.strikerPhase * 10}%, ${-frame.strikerPhase * 7}%) rotate(${frame.strikerPhase * 7}deg)`,
                    opacity: Math.max(0.24, 1 - frame.strikerPhase * 0.65),
                  }
                : { transform: 'translate(-50%, 0%)' }
            }
            className="pointer-events-none absolute bottom-[-3%] left-[44%] z-40"
          >
            <svg width="74" height="90" viewBox="0 0 72 88" className="drop-shadow-[0_14px_20px_rgba(0,0,0,0.82)]">
              <circle cx="36" cy="14" r="9.5" fill="#182032" />
              <path
                d="M21 27 Q36 22 51 27 L47 54 L25 54 Z"
                fill={currentTurn === 'team1' ? '#0284c7' : '#e11d48'}
                stroke="#0f172a"
                strokeWidth="1.5"
              />
              <path d="M23 29 L11 45" stroke={currentTurn === 'team1' ? '#0284c7' : '#e11d48'} strokeWidth="7" strokeLinecap="round" />
              <path d="M49 29 L62 43" stroke={currentTurn === 'team1' ? '#0284c7' : '#e11d48'} strokeWidth="7" strokeLinecap="round" />
              <path d="M25 53 L47 53 L48 65 L24 65 Z" fill="#0f172a" />
              <path d="M29 65 L22 86" stroke="#c48a5b" strokeWidth="8.5" strokeLinecap="round" />
              <path
                d={isAnimatingKick && frame.strikerPhase > 0.1 ? 'M43 65 L54 78' : 'M43 65 L50 84'}
                stroke="#c48a5b"
                strokeWidth="8.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Minimal Kick History Dots */}
      <div className="mt-4 flex w-full max-w-[740px] items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="me-1 font-semibold text-[#5eb1ff]">{team1Name}</span>
          {state.kicks
            .filter((k) => k.team === 'team1')
            .slice(-7)
            .map((k, i) => (
              <span
                key={i}
                className={`h-3 w-3 rounded-full ${
                  k.scored ? 'bg-[#00ff85] shadow-[0_0_8px_#00ff85]' : 'bg-rose-500/80'
                }`}
              />
            ))}
        </div>
        <div className="flex items-center gap-1.5">
          {state.kicks
            .filter((k) => k.team === 'team2')
            .slice(-7)
            .map((k, i) => (
              <span
                key={i}
                className={`h-3 w-3 rounded-full ${
                  k.scored ? 'bg-[#00ff85] shadow-[0_0_8px_#00ff85]' : 'bg-rose-500/80'
                }`}
              />
            ))}
          <span className="ms-1 font-semibold text-rose-400">{team2Name}</span>
        </div>
      </div>
    </div>
  );
}
