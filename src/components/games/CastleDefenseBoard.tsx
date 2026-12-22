import { useEffect, useRef, useState } from 'react';
import { Flame, Shield, Sparkles } from 'lucide-react';
import type { CastleState, RoomPhase, TeamId } from '../../shared/types.ts';
import type { Lang } from '../../i18n.ts';

interface CastleDefenseBoardProps {
  lang: Lang;
  state: CastleState;
  phase: RoomPhase;
  currentTurn: TeamId;
  canControl: boolean;
  team1Name: string;
  team2Name: string;
  onAction: (choice: 'attack' | 'shield') => void;
}

interface DisplayStats {
  team1Hp: number;
  team2Hp: number;
  team1Shield: number;
  team2Shield: number;
}

interface SmokePuff {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

interface DebrisSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
}

interface ProjectileAnim {
  active: boolean;
  phase: 'idle' | 'flying' | 'impact' | 'heal';
  attacker: TeamId;
  x: number;
  y: number;
  angleDeg: number;
  smoke: SmokePuff[];
  impactProgress: number; // 0..1
  sparks: DebrisSpark[];
  shakeX: number;
  shakeY: number;
  recoilTeam: TeamId | null;
  damageDealt: number;
  blocked: number;
  healed: number;
  hitTargetX: number;
  hitTargetY: number;
}

const IDLE_ANIM: ProjectileAnim = {
  active: false,
  phase: 'idle',
  attacker: 'team1',
  x: 0,
  y: 0,
  angleDeg: 0,
  smoke: [],
  impactProgress: 0,
  sparks: [],
  shakeX: 0,
  shakeY: 0,
  recoilTeam: null,
  damageDealt: 0,
  blocked: 0,
  healed: 0,
  hitTargetX: 74,
  hitTargetY: 54,
};

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

/** Detailed multi-tower illustrated fortress with masonry shading, battlements, banners, cannon & progressive damage states */
function FortressArtwork({
  team,
  hpPct,
  shield,
  isFiring,
  isHit,
  isHealing,
  showTargetLock,
  muzzleRef,
  targetRef,
}: {
  team: TeamId;
  hpPct: number;
  shield: number;
  isFiring: boolean;
  isHit: boolean;
  isHealing: boolean;
  showTargetLock: boolean;
  muzzleRef: React.RefObject<SVGCircleElement | null>;
  targetRef: React.RefObject<SVGCircleElement | null>;
}) {
  const isBlue = team === 'team1';
  const mainColor = isBlue ? '#1d4ed8' : '#be123c';
  const lightColor = isBlue ? '#38bdf8' : '#fb7185';
  const roofColor = isBlue ? '#0284c7' : '#e11d48';
  const stoneBase = isBlue ? '#1b2638' : '#26171d';
  const stoneLight = isBlue ? '#36465f' : '#472a35';
  const damaged = hpPct < 68;
  const critical = hpPct < 36;
  const destroyed = hpPct <= 0;

  return (
    <div
      className={`relative h-full w-full transition-transform duration-150 ${
        isHit ? 'animate-[castleWallJolt_0.48s_ease-in-out]' : ''
      }`}
    >
      {/* Energy Forcefield Shield Dome */}
      {shield > 0 && !destroyed && (
        <div
          className={`pointer-events-none absolute -inset-x-3 -top-6 bottom-0 rounded-t-full border-2 transition-all duration-300 ${
            isBlue
              ? 'border-cyan-300/85 bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.12)_0%,rgba(56,189,248,0.34)_100%)] shadow-[0_0_38px_rgba(56,189,248,0.5)]'
              : 'border-rose-300/85 bg-[radial-gradient(ellipse_at_center,rgba(251,113,133,0.12)_0%,rgba(251,113,133,0.32)_100%)] shadow-[0_0_38px_rgba(251,113,133,0.48)]'
          }`}
        >
          <div className="absolute inset-0 animate-pulse rounded-t-full border border-white/25 opacity-60" />
        </div>
      )}

      {/* Incoming Missile Target Reticle */}
      {showTargetLock && (
        <div className="pointer-events-none absolute top-[34%] left-1/2 z-30 h-14 w-14 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full border-2 border-amber-400/80" />
      )}
      {showTargetLock && (
        <div className="pointer-events-none absolute top-[34%] left-1/2 z-30 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-rose-400 shadow-[0_0_18px_rgba(244,63,94,0.8)]">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
        </div>
      )}

      {/* Repair / Shield Aura Glow */}
      {isHealing && (
        <div className="pointer-events-none absolute -inset-5 animate-[castleHealPulse_1.05s_ease-out_forwards] rounded-t-full bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.68),transparent_70%)]" />
      )}

      {/* Progressive Smoke & Fire Damage States (ONLY shown after missile actually hits!) */}
      {damaged && !destroyed && (
        <>
          <div className="pointer-events-none absolute top-[18%] left-[38%] h-11 w-11 animate-[castleSmoke_2.4s_ease-out_infinite] rounded-full bg-slate-900/70 blur-md" />
          <div className="pointer-events-none absolute top-[26%] left-[58%] h-9 w-9 animate-[castleSmoke_2.9s_ease-out_0.8s_infinite] rounded-full bg-slate-800/60 blur-md" />
        </>
      )}
      {(critical || destroyed) && (
        <>
          <div className="pointer-events-none absolute top-[30%] left-[44%] h-8 w-6 animate-[castleFlame_0.46s_ease-in-out_infinite_alternate] rounded-full bg-gradient-to-t from-red-600 via-orange-400 to-yellow-200 blur-[2px]" />
          <div className="pointer-events-none absolute top-[45%] left-[25%] h-7 w-5 animate-[castleFlame_0.38s_ease-in-out_0.2s_infinite_alternate] rounded-full bg-gradient-to-t from-red-600 via-amber-400 to-yellow-200 blur-[2px]" />
          {destroyed && (
            <div className="pointer-events-none absolute top-[16%] left-[52%] h-14 w-14 animate-[castleSmoke_2.2s_ease-out_infinite] rounded-full bg-black/80 blur-lg" />
          )}
        </>
      )}

      {/* Multi-Tower Illustrated Castle SVG */}
      <svg
        viewBox="0 0 184 180"
        className={`h-full w-full drop-shadow-[0_20px_30px_rgba(0,0,0,0.78)] transition-all duration-500 ${
          isBlue ? '' : '-scale-x-100'
        } ${destroyed ? 'translate-y-4 rotate-[-3deg] grayscale opacity-65' : ''}`}
      >
        <defs>
          <linearGradient id={`cWall_${team}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={stoneBase} />
            <stop offset="62%" stopColor={stoneLight} />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
          <linearGradient id={`cRoof_${team}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={lightColor} />
            <stop offset="100%" stopColor={mainColor} />
          </linearGradient>
        </defs>

        {/* Cliffside Rock Foundation */}
        <path d="M0 156 L172 156 L184 180 L0 180 Z" fill="#0d1322" />
        <path d="M0 156 L166 156 L160 165 L0 165 Z" fill="#243044" />

        {/* Rear Tall Keep Tower */}
        <rect x="48" y="42" width="54" height="114" fill={`url(#cWall_${team})`} stroke="#0b1020" strokeWidth="1.6" />
        {/* Flagpole & Fluttering Banner */}
        <line x1="75" y1="4" x2="75" y2="28" stroke="#e2e8f0" strokeWidth="2.4" />
        <path
          d="M75 6 Q94 3 108 10 Q95 16 75 18 Z"
          fill={lightColor}
          className="origin-[75px_10px] animate-[castleBanner_1.8s_ease-in-out_infinite]"
        />
        {/* Keep Conical Roof */}
        <path d="M40 46 L75 14 L110 46 Z" fill={`url(#cRoof_${team})`} stroke="#0b1020" strokeWidth="1.6" />

        {/* Left Watchtower */}
        <rect x="14" y="66" width="38" height="90" fill={`url(#cWall_${team})`} stroke="#0b1020" strokeWidth="1.6" />
        <path d="M8 70 L33 44 L58 70 Z" fill={`url(#cRoof_${team})`} stroke="#0b1020" strokeWidth="1.6" />

        {/* Front Battlement Wall */}
        <rect x="86" y="88" width="58" height="68" fill={`url(#cWall_${team})`} stroke="#0b1020" strokeWidth="1.6" />
        {/* Stone Brick Seam Highlights */}
        <line x1="86" y1="108" x2="144" y2="108" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <line x1="86" y1="128" x2="144" y2="128" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        {/* Crenellations */}
        {[86, 102, 118, 134].map((x) => (
          <rect key={x} x={x} y="78" width="11" height="12" fill={stoneLight} stroke="#0b1020" strokeWidth="1.2" />
        ))}

        {/* Warm Lit Arched Windows */}
        <path d="M68 62 Q75 54 82 62 L82 76 L68 76 Z" fill="#fef08a" opacity={destroyed ? 0.15 : critical ? 0.55 : 0.95} />
        <path d="M27 84 Q33 78 39 84 L39 96 L27 96 Z" fill="#fef08a" opacity={destroyed ? 0.15 : 0.85} />
        <rect x="108" y="106" width="10" height="14" rx="5" fill="#fde047" opacity={destroyed ? 0.12 : 0.9} />

        {/* Reinforced Gatehouse */}
        <path d="M62 156 L62 128 Q75 114 88 128 L88 156 Z" fill="#090d16" stroke={roofColor} strokeWidth="2.4" />
        <line x1="75" y1="119" x2="75" y2="156" stroke="#334155" strokeWidth="1.6" />
        <line x1="62" y1="138" x2="88" y2="138" stroke="#334155" strokeWidth="1.6" />

        {/* Progressive Stone Cracks */}
        {damaged && (
          <g stroke="#020617" strokeWidth="2.4" fill="none" strokeLinecap="round">
            <path d="M96 98 L104 112 L99 124 L108 136" />
            <path d="M58 92 L66 105 L61 115" />
          </g>
        )}
        {(critical || destroyed) && (
          <g stroke="#020617" strokeWidth="2.8" fill="none" strokeLinecap="round">
            <path d="M126 94 L120 112 L131 128 L124 148" />
            <path d="M28 112 L38 126 L30 144" />
          </g>
        )}

        {/* Heavy Siege Missile Launcher / Cannon Turret */}
        <g
          style={{
            transform: isFiring ? 'translateX(-10px)' : 'translateX(0px)',
            transition: 'transform 110ms cubic-bezier(0.2, 0.8, 0.2, 1)',
          }}
        >
          <rect
            x="130"
            y="102"
            width="38"
            height="14"
            rx="4"
            fill="#1e293b"
            stroke="#cbd5e1"
            strokeWidth="1.2"
            transform="rotate(-22 134 110)"
          />
          <rect
            x="160"
            y="95"
            width="9"
            height="12"
            rx="2"
            fill={lightColor}
            transform="rotate(-22 134 110)"
          />
          <circle cx="136" cy="116" r="8" fill="#0f172a" stroke={lightColor} strokeWidth="2.2" />
        </g>

        {/* Invisible exact DOM anchor points for pixel-locked missile launch & impact */}
        <circle ref={muzzleRef} cx="172" cy="94" r="1" fill="transparent" />
        <circle ref={targetRef} cx="105" cy="112" r="1" fill="transparent" />

        {/* Launch Muzzle Blast */}
        {isFiring && (
          <>
            <circle cx="172" cy="94" r="20" fill="#fb923c" opacity="0.68" />
            <circle cx="172" cy="94" r="11" fill="#fef08a" opacity="0.98" />
          </>
        )}
      </svg>
    </div>
  );
}

/** Realistic Rotating Tactical Missile / Artillery Rocket SVG */
function TacticalMissileSvg({ team }: { team: TeamId }) {
  const accent = team === 'team1' ? '#38bdf8' : '#fb7185';
  return (
    <svg width="64" height="28" viewBox="0 0 64 28" className="overflow-visible drop-shadow-[0_0_18px_rgba(251,146,60,0.8)]">
      <defs>
        <linearGradient id="mBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="50%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id="mFlame" x1="1" y1="0.5" x2="0" y2="0.5">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="40%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#dc2626" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Flickering Afterburner Exhaust Plume */}
      <path d="M22 10 L-8 14 L22 18 Z" fill="url(#mFlame)" />
      <ellipse cx="14" cy="14" rx="9" ry="4" fill="#fef08a" opacity="0.88" />

      {/* Rear Stabilizer Fins */}
      <polygon points="22,10 15,2 30,10" fill={accent} stroke="#0f172a" strokeWidth="1" />
      <polygon points="22,18 15,26 30,18" fill={accent} stroke="#0f172a" strokeWidth="1" />

      {/* Metallic Fuselage */}
      <rect x="20" y="9" width="28" height="10" rx="2" fill="url(#mBody)" stroke="#0f172a" strokeWidth="1.2" />
      <rect x="36" y="9" width="5" height="10" fill={accent} />

      {/* Armored Warhead Nose Cone */}
      <path d="M48 9 Q58 9.5 62 14 Q58 18.5 48 19 Z" fill="#ef4444" stroke="#0f172a" strokeWidth="1.2" />
      <path d="M51 11.5 Q56 12 58 13.5" stroke="#fecaca" strokeWidth="1.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function CastleDefenseBoard({
  lang,
  state,
  phase,
  currentTurn,
  canControl,
  team1Name,
  team2Name,
  onAction,
}: CastleDefenseBoardProps) {
  const activeCanAct = phase === 'AIMING' && canControl;
  const activeName = currentTurn === 'team1' ? team1Name : team2Name;
  const enemyTeam: TeamId = currentTurn === 'team1' ? 'team2' : 'team1';

  // Freeze defender HP, shields, cracks & fire until the missile ACTUALLY IMPACTS the castle!
  const [displayStats, setDisplayStats] = useState<DisplayStats>({
    team1Hp: state.team1Hp,
    team2Hp: state.team2Hp,
    team1Shield: state.team1Shield,
    team2Shield: state.team2Shield,
  });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const t1MuzzleRef = useRef<SVGCircleElement | null>(null);
  const t2MuzzleRef = useRef<SVGCircleElement | null>(null);
  const t1TargetRef = useRef<SVGCircleElement | null>(null);
  const t2TargetRef = useRef<SVGCircleElement | null>(null);

  const [anim, setAnim] = useState<ProjectileAnim>(IDLE_ANIM);
  const rafRef = useRef<number | null>(null);
  const prevStatsRef = useRef<DisplayStats>({
    team1Hp: state.team1Hp,
    team2Hp: state.team2Hp,
    team1Shield: state.team1Shield,
    team2Shield: state.team2Shield,
  });
  const lastSigRef = useRef('');

  const actionSignature = state.lastAction
    ? `${state.lastAction.team}_${state.lastAction.choice}_${state.team1Hp}_${state.team2Hp}_${state.team1Shield}_${state.team2Shield}`
    : '';

  useEffect(() => {
    const nextStats: DisplayStats = {
      team1Hp: state.team1Hp,
      team2Hp: state.team2Hp,
      team1Shield: state.team1Shield,
      team2Shield: state.team2Shield,
    };

    if (!state.lastAction || !actionSignature) {
      setDisplayStats(nextStats);
      prevStatsRef.current = nextStats;
      return;
    }

    if (actionSignature === lastSigRef.current) return;
    lastSigRef.current = actionSignature;

    const la = state.lastAction;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (la.choice === 'shield') {
      // Shield & repair takes effect immediately with celebratory aura!
      setDisplayStats(nextStats);
      prevStatsRef.current = nextStats;
      setAnim({
        ...IDLE_ANIM,
        active: true,
        phase: 'heal',
        attacker: la.team,
        healed: la.healed,
      });
      const id = window.setTimeout(() => setAnim(IDLE_ANIM), 1150);
      return () => window.clearTimeout(id);
    }

    // ATTACK: Hold PRE-IMPACT stats frozen until missile touches the enemy castle/shield!
    const frozenBeforeImpact = { ...prevStatsRef.current };
    setDisplayStats(frozenBeforeImpact);
    prevStatsRef.current = nextStats;

    // Measure exact rendered cannon barrel tip & enemy fortress impact wall (100% locked at every viewport size!)
    const measurePct = (node: Element | null, fallbackX: number, fallbackY: number) => {
      const stage = stageRef.current;
      if (!stage || !node) return { x: fallbackX, y: fallbackY };
      const sr = stage.getBoundingClientRect();
      const nr = node.getBoundingClientRect();
      if (sr.width <= 0 || sr.height <= 0) return { x: fallbackX, y: fallbackY };
      return {
        x: ((nr.left + nr.width / 2 - sr.left) / sr.width) * 100,
        y: ((nr.top + nr.height / 2 - sr.top) / sr.height) * 100,
      };
    };
    const startPt = measurePct(
      la.team === 'team1' ? t1MuzzleRef.current : t2MuzzleRef.current,
      la.team === 'team1' ? 32 : 68,
      62
    );
    const endPt = measurePct(
      la.team === 'team1' ? t2TargetRef.current : t1TargetRef.current,
      la.team === 'team1' ? 74 : 26,
      66
    );
    const startX = startPt.x;
    const startY = startPt.y;
    const endX = endPt.x;
    const endY = endPt.y;
    const ctrlX = (startX + endX) / 2;
    const ctrlY = Math.min(startY, endY) - 38;

    const FLIGHT_MS = 820;
    const IMPACT_MS = 920;
    const startTs = performance.now();
    let appliedImpact = false;

    // Pre-generate gravity-driven debris & ember spark seeds
    const isFullBlock = la.blocked > 0 && la.damageDealt === 0;
    const sparkSeeds = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = 12 + Math.random() * 24;
      return {
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 8,
        size: 3 + Math.random() * 4.5,
        color: isFullBlock
          ? i % 2 === 0
            ? '#67e8f9'
            : '#e0f2fe'
          : i % 3 === 0
          ? '#fef08a'
          : i % 3 === 1
          ? '#fb923c'
          : '#94a3b8',
      };
    });

    const tick = (now: number) => {
      const elapsed = now - startTs;

      if (elapsed < FLIGHT_MS) {
        const u = clamp01(elapsed / FLIGHT_MS);
        const inv = 1 - u;
        const x = inv * inv * startX + 2 * inv * u * ctrlX + u * u * endX;
        const y = inv * inv * startY + 2 * inv * u * ctrlY + u * u * endY;
        // Exact tangent derivative for realistic missile nose rotation
        const dx = 2 * inv * (ctrlX - startX) + 2 * u * (endX - ctrlX);
        const dy = 2 * inv * (ctrlY - startY) + 2 * u * (endY - ctrlY);
        const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

        // Build trailing exhaust smoke puffs along the flight curve
        const smoke: SmokePuff[] = [];
        for (let i = 1; i <= 7; i++) {
          const su = u - i * 0.055;
          if (su < 0) break;
          const si = 1 - su;
          smoke.push({
            x: si * si * startX + 2 * si * su * ctrlX + su * su * endX,
            y: si * si * startY + 2 * si * su * ctrlY + su * su * endY,
            r: 8 + i * 3.8,
            alpha: Math.max(0, 0.56 - i * 0.072),
          });
        }

        setAnim({
          active: true,
          phase: 'flying',
          attacker: la.team,
          x,
          y,
          angleDeg,
          smoke,
          impactProgress: 0,
          sparks: [],
          shakeX: 0,
          shakeY: 0,
          recoilTeam: u < 0.25 ? la.team : null,
          damageDealt: la.damageDealt,
          blocked: la.blocked,
          healed: la.healed,
          hitTargetX: endX,
          hitTargetY: endY,
        });

        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      // IMPACT MOMENT: NOW update castle HP, shield dome, cracks, smoke & fire!
      if (!appliedImpact) {
        appliedImpact = true;
        setDisplayStats(nextStats);
      }

      const impElapsed = elapsed - FLIGHT_MS;
      const p = clamp01(impElapsed / IMPACT_MS);
      const shakeDecay = Math.max(0, 1 - p * 2.2);
      const shakeX = Math.sin(impElapsed * 0.075) * 9 * shakeDecay;
      const shakeY = Math.cos(impElapsed * 0.068) * 6 * shakeDecay;

      const sparks: DebrisSpark[] = sparkSeeds.map((s) => ({
        x: endX + s.vx * p,
        y: endY + s.vy * p + 28 * p * p,
        vx: s.vx,
        vy: s.vy,
        size: s.size * (1 - p * 0.45),
        color: s.color,
        alpha: Math.max(0, 1 - p * 1.15),
      }));

      setAnim({
        active: true,
        phase: 'impact',
        attacker: la.team,
        x: endX,
        y: endY,
        angleDeg: 0,
        smoke: [],
        impactProgress: p,
        sparks,
        shakeX,
        shakeY,
        recoilTeam: null,
        damageDealt: la.damageDealt,
        blocked: la.blocked,
        healed: la.healed,
        hitTargetX: endX,
        hitTargetY: endY,
      });

      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setAnim(IDLE_ANIM);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [actionSignature, state.lastAction, state.team1Hp, state.team2Hp, state.team1Shield, state.team2Shield]);

  const t1Pct = Math.max(0, Math.min(100, (displayStats.team1Hp / Math.max(1, state.maxHp)) * 100));
  const t2Pct = Math.max(0, Math.min(100, (displayStats.team2Hp / Math.max(1, state.maxHp)) * 100));
  const enemyShieldShown = enemyTeam === 'team1' ? displayStats.team1Shield : displayStats.team2Shield;

  const hitTeam = anim.phase === 'impact' ? (anim.attacker === 'team1' ? 'team2' : 'team1') : null;
  const targetTeam = anim.phase === 'flying' ? (anim.attacker === 'team1' ? 'team2' : 'team1') : null;
  const healingTeam = anim.phase === 'heal' ? anim.attacker : null;
  const isFullShieldBlock = anim.blocked > 0 && anim.damageDealt === 0;

  return (
    <div className="ps-glass relative flex flex-col items-center justify-center overflow-hidden rounded-3xl px-4 py-6 sm:px-7 sm:py-7">
      <style>{`
        @keyframes castleBanner {
          0%, 100% { transform: skewY(0deg); }
          50% { transform: skewY(7deg); }
        }
        @keyframes castleSmoke {
          0% { opacity: 0.65; transform: translateY(0px) scale(0.75); }
          100% { opacity: 0; transform: translateY(-54px) scale(1.85); }
        }
        @keyframes castleFlame {
          0% { transform: scaleY(0.84) scaleX(1.06); }
          100% { transform: scaleY(1.25) scaleX(0.88); }
        }
        @keyframes castleWallJolt {
          0%, 100% { transform: translateX(0px); }
          20% { transform: translateX(-9px) rotate(-1.4deg); }
          45% { transform: translateX(8px) rotate(1.3deg); }
          70% { transform: translateX(-4px); }
        }
        @keyframes castleHealPulse {
          0% { opacity: 0; transform: scale(0.85); }
          40% { opacity: 0.92; transform: scale(1.08); }
          100% { opacity: 0; transform: scale(1.3); }
        }
      `}</style>

      {/* Top Fortress Status Bars (Synced with Impact Timing!) */}
      <div className="mb-3 grid w-full max-w-[760px] grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-5">
        <div
          className={`rounded-2xl border px-3.5 py-2.5 transition-all ${
            currentTurn === 'team1' && phase !== 'FINISHED'
              ? 'border-[#3898ff]/80 bg-[#0070d1]/18 shadow-[0_0_24px_rgba(0,112,209,0.28)]'
              : 'border-white/10 bg-white/[0.04]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-white sm:text-sm">
            <span className="truncate">{team1Name}</span>
            <span className="font-mono text-sky-300">
              {displayStats.team1Hp}/{state.maxHp}
            </span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-black/55 ring-1 ring-white/10">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                t1Pct > 45 ? 'bg-gradient-to-r from-[#0070d1] to-cyan-400' : 'bg-gradient-to-r from-amber-500 to-red-500'
              }`}
              style={{ width: `${t1Pct}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center gap-1">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`inline-flex h-4 w-4 items-center justify-center rounded transition-all ${
                  i < displayStats.team1Shield
                    ? 'bg-cyan-400/25 text-cyan-300 ring-1 ring-cyan-300/60'
                    : 'bg-white/[0.05] text-white/15'
                }`}
              >
                <Shield className="h-2.5 w-2.5" />
              </span>
            ))}
          </div>
        </div>

        <span className="font-display text-xs font-black tracking-widest text-white/35">VS</span>

        <div
          className={`rounded-2xl border px-3.5 py-2.5 transition-all ${
            currentTurn === 'team2' && phase !== 'FINISHED'
              ? 'border-rose-400/80 bg-rose-500/18 shadow-[0_0_24px_rgba(244,63,94,0.28)]'
              : 'border-white/10 bg-white/[0.04]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-white sm:text-sm">
            <span className="font-mono text-rose-300">
              {displayStats.team2Hp}/{state.maxHp}
            </span>
            <span className="truncate">{team2Name}</span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-black/55 ring-1 ring-white/10">
            <div
              className={`ms-auto h-full rounded-full transition-all duration-300 ${
                t2Pct > 45 ? 'bg-gradient-to-l from-rose-600 to-pink-400' : 'bg-gradient-to-l from-amber-500 to-red-500'
              }`}
              style={{ width: `${t2Pct}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-end gap-1">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`inline-flex h-4 w-4 items-center justify-center rounded transition-all ${
                  i < displayStats.team2Shield
                    ? 'bg-rose-400/25 text-rose-200 ring-1 ring-rose-300/60'
                    : 'bg-white/[0.05] text-white/15'
                }`}
              >
                <Shield className="h-2.5 w-2.5" />
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Epic Twilight Siege Battlefield */}
      <div
        ref={stageRef}
        dir="ltr"
        style={{ transform: `translate(${anim.shakeX}px, ${anim.shakeY}px)` }}
        className="relative aspect-[16/9] w-full max-w-[760px] overflow-hidden rounded-2xl border-2 border-white/15 bg-[#080f1f] shadow-[0_26px_70px_rgba(0,0,0,0.82)]"
      >
        {/* Atmospheric Dusk Sky + Moon + Stars */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_18%,rgba(251,146,60,0.22),transparent_48%),linear-gradient(180deg,#080d22_0%,#161c3d_46%,#311e3e_74%,#141222_100%)]" />
        <div
          className="absolute inset-x-0 top-0 h-[55%] opacity-65"
          style={{
            backgroundImage:
              'radial-gradient(white 1px, transparent 1.5px), radial-gradient(rgba(186,230,253,0.8) 1px, transparent 1.2px)',
            backgroundSize: '82px 64px, 53px 49px',
            backgroundPosition: '12px 8px, 34px 28px',
          }}
        />
        <div className="absolute top-[11%] left-1/2 h-14 w-14 -translate-x-1/2 rounded-full bg-[radial-gradient(circle_at_35%_35%,#fef3c7,#fb923c_75%,transparent)] opacity-85 blur-[1px]" />

        {/* Distant Layered Mountain Silhouette */}
        <svg viewBox="0 0 800 180" preserveAspectRatio="none" className="absolute inset-x-0 bottom-[12%] h-[42%] w-full opacity-55">
          <path d="M0 180 L0 120 L110 60 L230 130 L345 48 L465 118 L585 38 L705 112 L800 68 L800 180 Z" fill="#12142b" />
          <path d="M0 180 L0 142 L150 92 L290 148 L430 84 L550 145 L680 94 L800 138 L800 180 Z" fill="#090c1a" />
        </svg>

        {/* Glowing Chasm / Moat */}
        <div className="absolute inset-x-0 bottom-0 h-[14%] bg-gradient-to-t from-[#0b0714] via-[#1b1122] to-transparent" />
        <div className="absolute inset-x-[24%] bottom-[2%] h-[4%] rounded-full bg-gradient-to-r from-cyan-500/40 via-amber-500/35 to-rose-500/40 blur-md" />

        {/* Left Fortress (Blue Citadel) */}
        <div className="absolute bottom-[4%] left-[4%] h-[68%] w-[31%]">
          <FortressArtwork
            team="team1"
            hpPct={t1Pct}
            shield={displayStats.team1Shield}
            isFiring={anim.recoilTeam === 'team1'}
            isHit={hitTeam === 'team1'}
            isHealing={healingTeam === 'team1'}
            showTargetLock={targetTeam === 'team1'}
            muzzleRef={t1MuzzleRef}
            targetRef={t1TargetRef}
          />
        </div>

        {/* Right Fortress (Crimson Keep) */}
        <div className="absolute right-[4%] bottom-[4%] h-[68%] w-[31%]">
          <FortressArtwork
            team="team2"
            hpPct={t2Pct}
            shield={displayStats.team2Shield}
            isFiring={anim.recoilTeam === 'team2'}
            isHit={hitTeam === 'team2'}
            isHealing={healingTeam === 'team2'}
            showTargetLock={targetTeam === 'team2'}
            muzzleRef={t2MuzzleRef}
            targetRef={t2TargetRef}
          />
        </div>

        {/* Trailing Exhaust Smoke Puffs */}
        {anim.phase === 'flying' &&
          anim.smoke.map((p, i) => (
            <div
              key={i}
              style={{
                left: `${p.x}%`,
                top: `${p.y}%`,
                width: `${p.r}px`,
                height: `${p.r}px`,
                opacity: p.alpha,
              }}
              className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-200/75 blur-[3px]"
            />
          ))}

        {/* Rotating Tactical Siege Missile */}
        {anim.phase === 'flying' && (
          <div
            style={{
              left: `${anim.x}%`,
              top: `${anim.y}%`,
              transform: `translate(-50%, -50%) rotate(${anim.angleDeg}deg)`,
              willChange: 'transform, left, top',
            }}
            className="pointer-events-none absolute z-30"
          >
            <TacticalMissileSvg team={anim.attacker} />
          </div>
        )}

        {/* Multi-Layered Impact Explosion / Energy Shield Deflection + Gravity Debris */}
        {anim.phase === 'impact' && (
          <>
            {/* Bright Flash Core */}
            {anim.impactProgress < 0.35 && (
              <div
                style={{
                  left: `${anim.hitTargetX}%`,
                  top: `${anim.hitTargetY}%`,
                  opacity: Math.max(0, 1 - anim.impactProgress / 0.35),
                  transform: `translate(-50%, -50%) scale(${0.6 + anim.impactProgress * 2.5})`,
                }}
                className={`pointer-events-none absolute z-40 h-20 w-20 rounded-full blur-md ${
                  isFullShieldBlock ? 'bg-cyan-200' : 'bg-yellow-100'
                }`}
              />
            )}

            {/* Expanding Shockwave Ring */}
            <div
              style={{
                left: `${anim.hitTargetX}%`,
                top: `${anim.hitTargetY}%`,
                opacity: Math.max(0, 1 - anim.impactProgress * 1.15),
                transform: `translate(-50%, -50%) scale(${0.35 + anim.impactProgress * 2.45})`,
              }}
              className={`pointer-events-none absolute z-30 h-28 w-28 rounded-full border-4 ${
                isFullShieldBlock
                  ? 'border-cyan-300 bg-cyan-400/20 shadow-[0_0_46px_#22d3ee]'
                  : 'border-orange-400 bg-amber-400/25 shadow-[0_0_46px_#fb923c]'
              }`}
            />

            {/* Flying Debris / Shield Shards with Gravity */}
            {anim.sparks.map((s, i) => (
              <div
                key={i}
                style={{
                  left: `${s.x}%`,
                  top: `${s.y}%`,
                  width: `${s.size}px`,
                  height: `${s.size}px`,
                  backgroundColor: s.color,
                  opacity: s.alpha,
                  boxShadow: `0 0 8px ${s.color}`,
                }}
                className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2 rounded-full"
              />
            ))}

            {/* Floating Damage / Block Popup */}
            <div
              style={{
                left: `${anim.hitTargetX}%`,
                top: `${anim.hitTargetY - 12 - anim.impactProgress * 16}%`,
                opacity: anim.impactProgress < 0.8 ? 1 : (1 - anim.impactProgress) * 5,
              }}
              className={`pointer-events-none absolute z-50 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-display text-2xl font-black drop-shadow-[0_4px_12px_rgba(0,0,0,0.92)] ${
                isFullShieldBlock ? 'text-cyan-300' : 'text-amber-300'
              }`}
            >
              {anim.damageDealt > 0 ? `-${anim.damageDealt} HP` : ''}
              {anim.blocked > 0 ? ` (${lang === 'ar' ? `صد ${anim.blocked}` : `BLOCK ${anim.blocked}`})` : ''}
            </div>
          </>
        )}

        {/* Floating Repair / Shield Popup */}
        {anim.phase === 'heal' && (
          <div
            style={{
              left: anim.attacker === 'team1' ? '22%' : '78%',
              top: '30%',
            }}
            className="pointer-events-none absolute z-40 -translate-x-1/2 whitespace-nowrap font-display text-xl font-black text-cyan-300 drop-shadow-[0_4px_12px_rgba(0,0,0,0.92)]"
          >
            +1 SHIELD{anim.healed > 0 ? ` · +${anim.healed} HP` : ''}
          </div>
        )}
      </div>

      {/* Tactical Action Controls */}
      <div className="mt-4 flex w-full max-w-[760px] flex-col items-center justify-center gap-2.5">
        {activeCanAct ? (
          <>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onAction('attack')}
                className="inline-flex min-h-[54px] cursor-pointer items-center gap-2.5 rounded-full bg-gradient-to-r from-rose-600 to-orange-500 px-8 py-3 font-display text-base font-extrabold text-white shadow-[0_12px_34px_rgba(244,63,94,0.48)] ring-2 ring-white/40 transition hover:scale-105 active:scale-95"
              >
                <Flame className="h-5 w-5" />
                {lang === 'ar' ? 'إطلاق صاروخ (-2)' : 'Launch Missile (-2)'}
              </button>
              <button
                type="button"
                onClick={() => onAction('shield')}
                className="inline-flex min-h-[54px] cursor-pointer items-center gap-2.5 rounded-full bg-gradient-to-r from-[#0070d1] to-cyan-500 px-8 py-3 font-display text-base font-extrabold text-white shadow-[0_12px_34px_rgba(0,112,209,0.45)] ring-2 ring-white/40 transition hover:scale-105 active:scale-95"
              >
                <Sparkles className="h-5 w-5" />
                {lang === 'ar' ? 'درع + ترميم (+1)' : 'Shield & Repair (+1)'}
              </button>
            </div>
            {enemyShieldShown > 0 && (
              <div className="text-[11px] font-medium text-cyan-300/90">
                {lang === 'ar'
                  ? `قلعة الخصم محمية بـ ${enemyShieldShown} درع — الصاروخ سيكسره`
                  : `Enemy shield active (${enemyShieldShown}) — Missile breaks through`}
              </div>
            )}
          </>
        ) : (
          <div className="text-sm font-medium text-slate-300">
            {phase === 'AIMING'
              ? lang === 'ar'
                ? `${activeName} يختار أمر القتال...`
                : `${activeName} is choosing a command...`
              : lang === 'ar'
              ? `أجب صح لفتح قرار ${activeName}`
              : `${activeName} answering to command fortress`}
          </div>
        )}
      </div>
    </div>
  );
}
