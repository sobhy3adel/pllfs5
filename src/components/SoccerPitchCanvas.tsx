import React, { useEffect, useRef } from 'react';
import {
  CORNER_BEVEL,
  FIELD_HEIGHT,
  FIELD_WIDTH,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_POSTS,
  GOAL_TOP,
  MAX_PULL_DIST,
  MAX_SHOT_SPEED,
  MIN_PULL_TO_SHOOT,
  PITCH_BOTTOM,
  PITCH_CENTER_X,
  PITCH_CENTER_Y,
  PITCH_LEFT,
  PITCH_RIGHT,
  PITCH_TOP,
  computeAimPreviewPoints,
  stepPhysics,
} from '../shared/physics.ts';
import type {
  AimPreview,
  DiscBody,
  PhysicsEvent,
  ReplayPayload,
  RoomPhase,
  TeamId,
} from '../shared/types.ts';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface ShotStartEvent {
  puckId: string;
  vx: number;
  vy: number;
  bodies: DiscBody[];
  id: number;
}

interface SoccerPitchCanvasProps {
  bodies: DiscBody[];
  phase: RoomPhase;
  currentTurn: TeamId;
  canControl: boolean;
  controlledTeam: TeamId | null;
  remoteAim: AimPreview | null;
  collisionQueueRef: React.MutableRefObject<PhysicsEvent[]>;
  goalFlashTeam: TeamId | null;
  shotStartEvent: ShotStartEvent | null;
  replayData: ReplayPayload | null;
  onShoot: (puckId: string, vx: number, vy: number) => void;
  onAimChange: (preview: AimPreview | null) => void;
}

interface DragState {
  puckId: string;
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  dx: number;
  dy: number;
  power: number;
}

export function SoccerPitchCanvas({
  bodies,
  phase,
  currentTurn,
  canControl,
  controlledTeam,
  remoteAim,
  collisionQueueRef,
  goalFlashTeam,
  shotStartEvent,
  replayData,
  onShoot,
  onAimChange,
}: SoccerPitchCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simBodiesRef = useRef<DiscBody[]>(bodies.map((b) => ({ ...b })));
  const serverSnapshotRef = useRef<DiscBody[] | null>(null);
  const ballTrailRef = useRef<Array<{ x: number; y: number }>>([]);
  const dragRef = useRef<DragState | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const lastAimSentRef = useRef<number>(0);
  const remoteAimRef = useRef<AimPreview | null>(remoteAim);
  const phaseRef = useRef<RoomPhase>(phase);
  const currentTurnRef = useRef<TeamId>(currentTurn);
  const canControlRef = useRef<boolean>(canControl);
  const controlledTeamRef = useRef<TeamId | null>(controlledTeam);
  const hoveredPuckRef = useRef<string | null>(null);
  const netRippleRef = useRef<{ side: 'left' | 'right'; power: number; t: number } | null>(null);
  const shakeRef = useRef<number>(0);
  const flashAlphaRef = useRef<number>(0);

  // Replay playback state
  const replayRef = useRef<{
    frames: DiscBody[][];
    scoringTeam: TeamId;
    cursor: number;
    camX: number;
    camY: number;
    camZoom: number;
  } | null>(null);

  // Sync latest authoritative server snapshot (soft reconciliation to eliminate stutter!)
  useEffect(() => {
    if (phase === 'SIMULATING') {
      serverSnapshotRef.current = bodies;
    } else if (phase !== 'REPLAY') {
      serverSnapshotRef.current = null;
      const cur = simBodiesRef.current;
      if (cur.length !== bodies.length) {
        simBodiesRef.current = bodies.map((b) => ({ ...b }));
      } else {
        for (let i = 0; i < bodies.length; i++) {
          const t = bodies[i];
          const r = cur[i];
          const dist = Math.hypot(t.x - r.x, t.y - r.y);
          if (dist > 70) {
            cur[i] = { ...t };
            ballTrailRef.current = [];
          } else {
            r.x = t.x;
            r.y = t.y;
            r.vx = t.vx;
            r.vy = t.vy;
            r.angle = t.angle;
          }
        }
      }
    }
  }, [bodies, phase]);

  // Launch immediate client-side dead-reckoning physics the instant a shot starts
  useEffect(() => {
    if (!shotStartEvent) return;
    simBodiesRef.current = shotStartEvent.bodies.map((b) => ({ ...b }));
    const puck = simBodiesRef.current.find((b) => b.id === shotStartEvent.puckId);
    if (puck) {
      puck.vx = shotStartEvent.vx;
      puck.vy = shotStartEvent.vy;
    }
    ballTrailRef.current = [];
    serverSnapshotRef.current = null;
  }, [shotStartEvent]);

  // Initialize slow-motion cinematic replay playback
  useEffect(() => {
    if (phase === 'REPLAY' && replayData && replayData.frames.length >= 2) {
      const firstBall = replayData.frames[0].find((b) => b.isBall);
      replayRef.current = {
        frames: replayData.frames,
        scoringTeam: replayData.scoringTeam,
        cursor: 0,
        camX: firstBall ? firstBall.x : PITCH_CENTER_X,
        camY: firstBall ? firstBall.y : PITCH_CENTER_Y,
        camZoom: 1.0,
      };
      ballTrailRef.current = [];
    } else if (phase !== 'REPLAY') {
      replayRef.current = null;
    }
  }, [phase, replayData]);

  useEffect(() => {
    remoteAimRef.current = remoteAim;
  }, [remoteAim]);

  useEffect(() => {
    phaseRef.current = phase;
    if (phase !== 'AIMING') {
      dragRef.current = null;
    }
  }, [phase]);

  useEffect(() => {
    currentTurnRef.current = currentTurn;
  }, [currentTurn]);

  useEffect(() => {
    canControlRef.current = canControl;
  }, [canControl]);

  useEffect(() => {
    controlledTeamRef.current = controlledTeam;
  }, [controlledTeam]);

  // Dramatic Goal Celebration FX: stadium floodlight flash + camera shake + double confetti fountain!
  useEffect(() => {
    if (!goalFlashTeam) return;
    shakeRef.current = 11;
    flashAlphaRef.current = 0.45;
    netRippleRef.current = {
      side: goalFlashTeam === 'team1' ? 'right' : 'left',
      power: 1.35,
      t: 0,
    };

    const colors =
      goalFlashTeam === 'team1'
        ? ['#3898ff', '#93c5fd', '#ffffff', '#facc15']
        : ['#f43f5e', '#fda4af', '#ffffff', '#facc15'];
    const originX = goalFlashTeam === 'team1' ? PITCH_RIGHT - 12 : PITCH_LEFT + 12;

    for (let i = 0; i < 95; i++) {
      const angle = (goalFlashTeam === 'team1' ? Math.PI : 0) + (Math.random() - 0.5) * 2.15;
      const speed = 2.5 + Math.random() * 11.5;
      particlesRef.current.push({
        x: originX,
        y: PITCH_CENTER_Y + (Math.random() - 0.5) * 145,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        life: 0,
        maxLife: 55 + Math.random() * 55,
        size: 3 + Math.random() * 5.2,
        color: colors[i % colors.length],
      });
    }
  }, [goalFlashTeam]);

  const toLogicalCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * FIELD_WIDTH,
      y: ((e.clientY - rect.top) / rect.height) * FIELD_HEIGHT,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'AIMING' || !canControlRef.current || !controlledTeamRef.current) {
      return;
    }
    const { x, y } = toLogicalCoords(e);
    const list = simBodiesRef.current;
    const team = controlledTeamRef.current;

    let chosen: DiscBody | null = null;
    let bestDist = Infinity;
    for (const b of list) {
      if (b.isBall || b.team !== team) continue;
      const d = Math.hypot(x - b.x, y - b.y);
      if (d <= b.radius * 1.48 && d < bestDist) {
        bestDist = d;
        chosen = b;
      }
    }

    if (!chosen) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      puckId: chosen.id,
      startX: chosen.x,
      startY: chosen.y,
      curX: x,
      curY: y,
      dx: 0,
      dy: 0,
      power: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = toLogicalCoords(e);

    if (!dragRef.current) {
      if (phaseRef.current === 'AIMING' && canControlRef.current && controlledTeamRef.current) {
        const found = simBodiesRef.current.find(
          (b) =>
            !b.isBall &&
            b.team === controlledTeamRef.current &&
            Math.hypot(x - b.x, y - b.y) <= b.radius * 1.38
        );
        hoveredPuckRef.current = found ? found.id : null;
      } else {
        hoveredPuckRef.current = null;
      }
      return;
    }

    const drag = dragRef.current;
    const puck = simBodiesRef.current.find((b) => b.id === drag.puckId);
    if (!puck) return;

    drag.startX = puck.x;
    drag.startY = puck.y;
    drag.curX = x;
    drag.curY = y;

    const pullX = puck.x - x;
    const pullY = puck.y - y;
    const pullDist = Math.hypot(pullX, pullY);

    if (pullDist < MIN_PULL_TO_SHOOT) {
      drag.dx = 0;
      drag.dy = 0;
      drag.power = 0;
    } else {
      const clamped = Math.min(MAX_PULL_DIST, pullDist);
      const nx = pullX / pullDist;
      const ny = pullY / pullDist;
      drag.dx = nx * clamped;
      drag.dy = ny * clamped;
      drag.power = clamped / MAX_PULL_DIST;
    }

    const now = performance.now();
    if (now - lastAimSentRef.current > 40) {
      lastAimSentRef.current = now;
      if (drag.power > 0 && controlledTeamRef.current) {
        onAimChange({
          puckId: drag.puckId,
          team: controlledTeamRef.current,
          dx: drag.dx,
          dy: drag.dy,
          power: drag.power,
        });
      } else {
        onAimChange(null);
      }
    }
  };

  const handlePointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    onAimChange(null);
    if (!drag || drag.power < 0.05) return;

    const speed = drag.power * MAX_SHOT_SPEED;
    const mag = Math.hypot(drag.dx, drag.dy) || 1;
    const vx = (drag.dx / mag) * speed;
    const vy = (drag.dy / mag) * speed;
    onShoot(drag.puckId, vx, vy);
  };

  // Main Ultra-Smooth Fixed-Timestep Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let time = 0;
    let lastNow = performance.now();
    let accumulator = 0;
    const FIXED_STEP = 1 / 60;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = FIELD_WIDTH * dpr;
    canvas.height = FIELD_HEIGHT * dpr;

    const drawPitchBackground = () => {
      const deckGrad = ctx.createRadialGradient(
        PITCH_CENTER_X,
        PITCH_CENTER_Y,
        120,
        PITCH_CENTER_X,
        PITCH_CENTER_Y,
        640
      );
      deckGrad.addColorStop(0, '#10203a');
      deckGrad.addColorStop(1, '#050912');
      ctx.fillStyle = deckGrad;
      ctx.fillRect(-120, -120, FIELD_WIDTH + 240, FIELD_HEIGHT + 240);

      // Sleek outer bezel rail
      ctx.save();
      ctx.fillStyle = '#0a1526';
      ctx.beginPath();
      ctx.roundRect(
        PITCH_LEFT - 14,
        PITCH_TOP - 14,
        PITCH_RIGHT - PITCH_LEFT + 28,
        PITCH_BOTTOM - PITCH_TOP + 28,
        28
      );
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.stroke();
      ctx.restore();

      // Turf surface clipped with beveled corners
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(PITCH_LEFT + CORNER_BEVEL, PITCH_TOP);
      ctx.lineTo(PITCH_RIGHT - CORNER_BEVEL, PITCH_TOP);
      ctx.lineTo(PITCH_RIGHT, PITCH_TOP + CORNER_BEVEL);
      ctx.lineTo(PITCH_RIGHT, PITCH_BOTTOM - CORNER_BEVEL);
      ctx.lineTo(PITCH_RIGHT - CORNER_BEVEL, PITCH_BOTTOM);
      ctx.lineTo(PITCH_LEFT + CORNER_BEVEL, PITCH_BOTTOM);
      ctx.lineTo(PITCH_LEFT, PITCH_BOTTOM - CORNER_BEVEL);
      ctx.lineTo(PITCH_LEFT, PITCH_TOP + CORNER_BEVEL);
      ctx.closePath();
      ctx.clip();

      const pitchW = PITCH_RIGHT - PITCH_LEFT;
      const stripeCount = 12;
      const stripeW = pitchW / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#146d3d' : '#105c34';
        ctx.fillRect(PITCH_LEFT + i * stripeW, PITCH_TOP, stripeW + 1, PITCH_BOTTOM - PITCH_TOP);
      }

      const lightGrad = ctx.createRadialGradient(
        PITCH_CENTER_X,
        PITCH_CENTER_Y,
        40,
        PITCH_CENTER_X,
        PITCH_CENTER_Y,
        560
      );
      lightGrad.addColorStop(0, 'rgba(220, 255, 220, 0.10)');
      lightGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0)');
      lightGrad.addColorStop(1, 'rgba(4, 22, 14, 0.44)');
      ctx.fillStyle = lightGrad;
      ctx.fillRect(PITCH_LEFT, PITCH_TOP, pitchW, PITCH_BOTTOM - PITCH_TOP);

      const leftTint = ctx.createLinearGradient(PITCH_LEFT, 0, PITCH_LEFT + 110, 0);
      leftTint.addColorStop(0, 'rgba(0, 112, 209, 0.24)');
      leftTint.addColorStop(1, 'rgba(0, 112, 209, 0)');
      ctx.fillStyle = leftTint;
      ctx.fillRect(PITCH_LEFT, PITCH_TOP, 110, PITCH_BOTTOM - PITCH_TOP);

      const rightTint = ctx.createLinearGradient(PITCH_RIGHT, 0, PITCH_RIGHT - 110, 0);
      rightTint.addColorStop(0, 'rgba(225, 29, 72, 0.24)');
      rightTint.addColorStop(1, 'rgba(225, 29, 72, 0)');
      ctx.fillStyle = rightTint;
      ctx.fillRect(PITCH_RIGHT - 110, PITCH_TOP, 110, PITCH_BOTTOM - PITCH_TOP);

      // Crisp chalk markings
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.80)';
      ctx.lineWidth = 3;

      ctx.beginPath();
      ctx.moveTo(PITCH_CENTER_X, PITCH_TOP);
      ctx.lineTo(PITCH_CENTER_X, PITCH_BOTTOM);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(PITCH_CENTER_X, PITCH_CENTER_Y, 72, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(PITCH_CENTER_X, PITCH_CENTER_Y, 5, 0, Math.PI * 2);
      ctx.fill();

      const boxW = 132;
      const boxH = 304;
      ctx.strokeRect(PITCH_LEFT, PITCH_CENTER_Y - boxH / 2, boxW, boxH);
      ctx.strokeRect(PITCH_RIGHT - boxW, PITCH_CENTER_Y - boxH / 2, boxW, boxH);

      const sixW = 54;
      const sixH = 198;
      ctx.strokeRect(PITCH_LEFT, PITCH_CENTER_Y - sixH / 2, sixW, sixH);
      ctx.strokeRect(PITCH_RIGHT - sixW, PITCH_CENTER_Y - sixH / 2, sixW, sixH);

      ctx.beginPath();
      ctx.arc(PITCH_LEFT + 96, PITCH_CENTER_Y, 56, -0.78, 0.78);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(PITCH_RIGHT - 96, PITCH_CENTER_Y, 56, Math.PI - 0.78, Math.PI + 0.78);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(PITCH_LEFT + 96, PITCH_CENTER_Y, 3.5, 0, Math.PI * 2);
      ctx.arc(PITCH_RIGHT - 96, PITCH_CENTER_Y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Open outer walls (goal mouths open)
      ctx.save();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(PITCH_LEFT, GOAL_TOP);
      ctx.lineTo(PITCH_LEFT, PITCH_TOP + CORNER_BEVEL);
      ctx.lineTo(PITCH_LEFT + CORNER_BEVEL, PITCH_TOP);
      ctx.lineTo(PITCH_RIGHT - CORNER_BEVEL, PITCH_TOP);
      ctx.lineTo(PITCH_RIGHT, PITCH_TOP + CORNER_BEVEL);
      ctx.lineTo(PITCH_RIGHT, GOAL_TOP);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(PITCH_LEFT, GOAL_BOTTOM);
      ctx.lineTo(PITCH_LEFT, PITCH_BOTTOM - CORNER_BEVEL);
      ctx.lineTo(PITCH_LEFT + CORNER_BEVEL, PITCH_BOTTOM);
      ctx.lineTo(PITCH_RIGHT - CORNER_BEVEL, PITCH_BOTTOM);
      ctx.lineTo(PITCH_RIGHT, PITCH_BOTTOM - CORNER_BEVEL);
      ctx.lineTo(PITCH_RIGHT, GOAL_BOTTOM);
      ctx.stroke();

      // Subtle glowing corner bevel bumpers
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(PITCH_LEFT, PITCH_TOP + CORNER_BEVEL);
      ctx.lineTo(PITCH_LEFT + CORNER_BEVEL, PITCH_TOP);
      ctx.moveTo(PITCH_RIGHT - CORNER_BEVEL, PITCH_TOP);
      ctx.lineTo(PITCH_RIGHT, PITCH_TOP + CORNER_BEVEL);
      ctx.moveTo(PITCH_LEFT, PITCH_BOTTOM - CORNER_BEVEL);
      ctx.lineTo(PITCH_LEFT + CORNER_BEVEL, PITCH_BOTTOM);
      ctx.moveTo(PITCH_RIGHT - CORNER_BEVEL, PITCH_BOTTOM);
      ctx.lineTo(PITCH_RIGHT, PITCH_BOTTOM - CORNER_BEVEL);
      ctx.stroke();
      ctx.restore();
    };

    const drawGoal = (side: 'left' | 'right') => {
      const x0 = side === 'left' ? PITCH_LEFT - GOAL_DEPTH : PITCH_RIGHT;
      const w = GOAL_DEPTH;
      const h = GOAL_BOTTOM - GOAL_TOP;
      const isLeft = side === 'left';
      const teamAccent = isLeft ? '#3898ff' : '#f43f5e';

      let ripple = 0;
      if (netRippleRef.current && netRippleRef.current.side === side) {
        ripple = Math.sin(netRippleRef.current.t * 0.5) * 9 * netRippleRef.current.power;
      }

      ctx.save();
      ctx.fillStyle = isLeft ? 'rgba(6, 22, 52, 0.72)' : 'rgba(52, 10, 22, 0.72)';
      ctx.fillRect(x0, GOAL_TOP, w, h);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.25;
      const step = 12;
      for (let gx = x0 + 6; gx < x0 + w; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, GOAL_TOP);
        ctx.quadraticCurveTo(gx + (isLeft ? -ripple : ripple), PITCH_CENTER_Y, gx, GOAL_BOTTOM);
        ctx.stroke();
      }
      for (let gy = GOAL_TOP + step; gy < GOAL_BOTTOM; gy += step) {
        ctx.beginPath();
        ctx.moveTo(x0, gy);
        ctx.lineTo(x0 + w, gy);
        ctx.stroke();
      }

      ctx.strokeStyle = teamAccent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      if (isLeft) {
        ctx.moveTo(PITCH_LEFT, GOAL_TOP);
        ctx.lineTo(x0, GOAL_TOP);
        ctx.lineTo(x0, GOAL_BOTTOM);
        ctx.lineTo(PITCH_LEFT, GOAL_BOTTOM);
      } else {
        ctx.moveTo(PITCH_RIGHT, GOAL_TOP);
        ctx.lineTo(x0 + w, GOAL_TOP);
        ctx.lineTo(x0 + w, GOAL_BOTTOM);
        ctx.lineTo(PITCH_RIGHT, GOAL_BOTTOM);
      }
      ctx.stroke();
      ctx.restore();
    };

    const drawPosts = () => {
      for (const p of GOAL_POSTS) {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.arc(p.x + 2, p.y + 3, p.r + 1, 0, Math.PI * 2);
        ctx.fill();

        const g = ctx.createRadialGradient(p.x - 2, p.y - 2, 1, p.x, p.y, p.r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.55, '#e2e8f0');
        g.addColorStop(1, '#64748b');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
    };

    const drawBallTrail = (isReplay: boolean) => {
      const trail = ballTrailRef.current;
      if (trail.length < 2) return;
      ctx.save();
      for (let i = 1; i < trail.length; i++) {
        const p0 = trail[i - 1];
        const p1 = trail[i];
        const ratio = i / trail.length;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineCap = 'round';
        ctx.lineWidth = ratio * (isReplay ? 18 : 13);
        ctx.strokeStyle = isReplay
          ? `rgba(255, 255, 255, ${ratio * 0.42})`
          : `rgba(255, 255, 255, ${ratio * 0.28})`;
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawAimOverlay = (
      bodiesList: DiscBody[],
      aim: { puckId: string; dx: number; dy: number; power: number },
      isRemote: boolean
    ) => {
      const puck = bodiesList.find((b) => b.id === aim.puckId);
      if (!puck || aim.power < 0.04) return;

      const powerColor =
        aim.power < 0.45 ? '#38bdf8' : aim.power < 0.78 ? '#facc15' : '#f43f5e';

      const preview = computeAimPreviewPoints(bodiesList, puck.id, aim.dx, aim.dy, aim.power);

      ctx.save();
      ctx.globalAlpha = isRemote ? 0.62 : 0.96;

      ctx.beginPath();
      ctx.arc(puck.x, puck.y, puck.radius + 8 + aim.power * 24, 0, Math.PI * 2);
      ctx.strokeStyle = powerColor;
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      const pullX = puck.x - aim.dx * 0.75;
      const pullY = puck.y - aim.dy * 0.75;
      ctx.beginPath();
      ctx.moveTo(puck.x, puck.y);
      ctx.lineTo(pullX, pullY);
      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pullX, pullY, 7, 0, Math.PI * 2);
      ctx.fillStyle = powerColor;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (preview) {
        ctx.beginPath();
        ctx.moveTo(preview.startX, preview.startY);
        ctx.lineTo(preview.hitX, preview.hitY);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([6, 7]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.arc(preview.hitX, preview.hitY, 7, 0, Math.PI * 2);
        ctx.fillStyle = preview.hitKind === 'ball' ? '#facc15' : powerColor;
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.stroke();

        if (preview.bounceX !== undefined && preview.bounceY !== undefined) {
          ctx.beginPath();
          ctx.moveTo(preview.hitX, preview.hitY);
          ctx.lineTo(preview.bounceX, preview.bounceY);
          ctx.strokeStyle = preview.hitKind === 'ball' ? '#facc15' : 'rgba(255,255,255,0.62)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([4, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      ctx.restore();
    };

    const drawPuck = (b: DiscBody, isActiveTurnPuck: boolean, isHovered: boolean) => {
      const isBlue = b.team === 'team1';
      ctx.save();

      if (isActiveTurnPuck && phaseRef.current === 'AIMING') {
        const pulse = 0.6 + Math.sin(time * 0.11) * 0.3;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius + (isHovered ? 10 : 7), 0, Math.PI * 2);
        ctx.strokeStyle = isHovered ? '#ffffff' : `rgba(255, 255, 255, ${pulse})`;
        ctx.lineWidth = isHovered ? 3.5 : 2.2;
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(0, 0, 0, 0.40)';
      ctx.beginPath();
      ctx.ellipse(b.x + 2, b.y + 5, b.radius * 0.98, b.radius * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();

      const rim = ctx.createLinearGradient(b.x - b.radius, b.y - b.radius, b.x + b.radius, b.y + b.radius);
      rim.addColorStop(0, '#ffffff');
      rim.addColorStop(0.5, '#94a3b8');
      rim.addColorStop(1, '#334155');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      const innerR = b.radius - 4.2;
      const bodyGrad = ctx.createRadialGradient(
        b.x - innerR * 0.32,
        b.y - innerR * 0.38,
        2,
        b.x,
        b.y,
        innerR
      );
      if (isBlue) {
        bodyGrad.addColorStop(0, '#60a5fa');
        bodyGrad.addColorStop(0.45, '#0070d1');
        bodyGrad.addColorStop(1, '#12316b');
      } else {
        bodyGrad.addColorStop(0, '#fb7185');
        bodyGrad.addColorStop(0.45, '#e11d48');
        bodyGrad.addColorStop(1, '#6f0f2b');
      }
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, innerR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, innerR - 3.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px "Outfit", "Cairo", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.jersey || ''), b.x, b.y + 1);

      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y - innerR * 0.52, innerR * 0.56, innerR * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawBall = (b: DiscBody) => {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
      ctx.beginPath();
      ctx.ellipse(b.x + 2, b.y + 4, b.radius * 0.96, b.radius * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(b.x, b.y);
      const grad = ctx.createRadialGradient(-4, -5, 1, 0, 0, b.radius);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.68, '#e2e8f0');
      grad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, b.radius - 0.5, 0, Math.PI * 2);
      ctx.clip();
      ctx.rotate(b.angle);

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        const px = Math.cos(a) * 5.2;
        const py = Math.sin(a) * 5.2;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * b.radius * 0.92, Math.sin(a) * b.radius * 0.92, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    const spawnCollisionParticles = (events: PhysicsEvent[]) => {
      for (const ev of events) {
        if (ev.intensity < 0.2) continue;
        if (ev.kind === 'post') shakeRef.current = Math.max(shakeRef.current, ev.intensity * 6);
        const count = ev.kind === 'post' ? 10 : ev.kind === 'puck_ball' ? 6 : 4;
        const color =
          ev.kind === 'post' ? '#fde047' : ev.kind === 'puck_ball' ? '#ffffff' : '#e2e8f0';
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = (1 + Math.random() * 3.8) * ev.intensity;
          particlesRef.current.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            life: 0,
            maxLife: 16 + Math.random() * 14,
            size: 2 + Math.random() * 2.5,
            color,
          });
        }
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      time += 1;

      if (collisionQueueRef.current.length > 0) {
        spawnCollisionParticles(collisionQueueRef.current.splice(0, collisionQueueRef.current.length));
      }

      let activeBodies: DiscBody[] = simBodiesRef.current;
      let isReplay = false;
      let camX = PITCH_CENTER_X;
      let camY = PITCH_CENTER_Y;
      let camZoom = 1;

      // Mode A: Cinematic Slow-Motion Replay (0.45x with smooth sub-frame interpolation & ball-tracking zoom!)
      if (phaseRef.current === 'REPLAY' && replayRef.current) {
        isReplay = true;
        const rp = replayRef.current;
        rp.cursor = Math.min(rp.frames.length - 1, rp.cursor + dt * 60 * 0.45);
        const idx0 = Math.floor(rp.cursor);
        const idx1 = Math.min(rp.frames.length - 1, idx0 + 1);
        const frac = rp.cursor - idx0;
        const f0 = rp.frames[idx0];
        const f1 = rp.frames[idx1];

        activeBodies = f0.map((b0, i) => {
          const b1 = f1[i] || b0;
          return {
            ...b0,
            x: b0.x + (b1.x - b0.x) * frac,
            y: b0.y + (b1.y - b0.y) * frac,
            angle: b0.angle + (b1.angle - b0.angle) * frac,
          };
        });

        const ball = activeBodies.find((b) => b.isBall);
        if (ball) {
          const progress = rp.cursor / Math.max(1, rp.frames.length - 1);
          const targetZoom = 1.65 + progress * 0.85; // smoothly pushes in to 2.5x as ball crosses goal line!
          const targetX = Math.max(PITCH_LEFT + 60, Math.min(PITCH_RIGHT - 60, ball.x));
          const targetY = Math.max(PITCH_TOP + 120, Math.min(PITCH_BOTTOM - 120, ball.y));
          rp.camZoom += (targetZoom - rp.camZoom) * 0.08;
          rp.camX += (targetX - rp.camX) * 0.09;
          rp.camY += (targetY - rp.camY) * 0.09;

          camX = rp.camX;
          camY = rp.camY;
          camZoom = rp.camZoom;

          ballTrailRef.current.push({ x: ball.x, y: ball.y });
          if (ballTrailRef.current.length > 18) ballTrailRef.current.shift();
        }
      }
      // Mode B: Silky Fixed-Timestep Client Prediction during live simulation!
      else if (phaseRef.current === 'SIMULATING') {
        accumulator += dt;
        while (accumulator >= FIXED_STEP) {
          stepPhysics(simBodiesRef.current);
          accumulator -= FIXED_STEP;
        }

        // Soft error reconciliation against latest server snapshot (never teleports tiny drift!)
        const snap = serverSnapshotRef.current;
        if (snap && snap.length === simBodiesRef.current.length) {
          for (let i = 0; i < snap.length; i++) {
            const s = snap[i];
            const r = simBodiesRef.current[i];
            const err = Math.hypot(s.x - r.x, s.y - r.y);
            if (err > 80) {
              r.x = s.x;
              r.y = s.y;
              r.vx = s.vx;
              r.vy = s.vy;
              r.angle = s.angle;
            } else if (err > 2.0) {
              r.x += (s.x - r.x) * 0.14;
              r.y += (s.y - r.y) * 0.14;
              r.vx += (s.vx - r.vx) * 0.16;
              r.vy += (s.vy - r.vy) * 0.16;
            }
          }
          serverSnapshotRef.current = null;
        }

        const ball = simBodiesRef.current.find((b) => b.isBall);
        if (ball && Math.hypot(ball.vx, ball.vy) > 1.8) {
          ballTrailRef.current.push({ x: ball.x, y: ball.y });
          if (ballTrailRef.current.length > 14) ballTrailRef.current.shift();
        } else if (ballTrailRef.current.length > 0) {
          ballTrailRef.current.shift();
        }
      } else {
        ballTrailRef.current = [];
      }

      if (netRippleRef.current) {
        netRippleRef.current.t += 1;
        netRippleRef.current.power *= isReplay ? 0.97 : 0.94;
        if (netRippleRef.current.power < 0.04) netRippleRef.current = null;
      }

      // Decay shake & flash
      let shakeX = 0;
      let shakeY = 0;
      if (shakeRef.current > 0.25) {
        shakeX = (Math.random() - 0.5) * shakeRef.current * 2;
        shakeY = (Math.random() - 0.5) * shakeRef.current * 2;
        shakeRef.current *= 0.86;
      } else {
        shakeRef.current = 0;
      }
      if (flashAlphaRef.current > 0.01) {
        flashAlphaRef.current *= 0.88;
      } else {
        flashAlphaRef.current = 0;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Apply camera transform (for replay zoom + goal impact shake)
      ctx.translate(FIELD_WIDTH / 2 + shakeX, FIELD_HEIGHT / 2 + shakeY);
      ctx.scale(camZoom, camZoom);
      ctx.translate(-camX, -camY);

      drawPitchBackground();
      drawGoal('left');
      drawGoal('right');
      drawBallTrail(isReplay);

      if (!isReplay) {
        if (dragRef.current && dragRef.current.power > 0.04) {
          drawAimOverlay(activeBodies, dragRef.current, false);
        } else if (remoteAimRef.current && phaseRef.current === 'AIMING') {
          drawAimOverlay(activeBodies, remoteAimRef.current, true);
        }
      }

      const turn = currentTurnRef.current;
      const allowCue = canControlRef.current && controlledTeamRef.current === turn;
      for (const b of activeBodies) {
        if (!b.isBall) {
          drawPuck(
            b,
            !isReplay && b.team === turn && (allowCue || !canControlRef.current),
            !isReplay && hoveredPuckRef.current === b.id
          );
        }
      }
      const ball = activeBodies.find((b) => b.isBall);
      if (ball) drawBall(ball);

      drawPosts();

      // Particles
      const alive: Particle[] = [];
      for (const p of particlesRef.current) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.96;
        p.vy *= 0.96;
        ctx.globalAlpha = 1 - p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        alive.push(p);
      }
      ctx.globalAlpha = 1;
      particlesRef.current = alive;

      ctx.restore();

      // Screen-space Cinema Overlays (Replay letterbox bars + floodlight flash)
      ctx.save();
      ctx.scale(dpr, dpr);

      if (flashAlphaRef.current > 0.01) {
        ctx.fillStyle = `rgba(255, 255, 255, ${flashAlphaRef.current})`;
        ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);
      }

      if (isReplay) {
        // Filmic letterbox bars & cool edge vignette
        const vGrad = ctx.createRadialGradient(
          FIELD_WIDTH / 2,
          FIELD_HEIGHT / 2,
          200,
          FIELD_WIDTH / 2,
          FIELD_HEIGHT / 2,
          620
        );
        vGrad.addColorStop(0, 'rgba(0,0,0,0)');
        vGrad.addColorStop(1, 'rgba(3,6,14,0.62)');
        ctx.fillStyle = vGrad;
        ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);

        ctx.fillStyle = 'rgba(4, 7, 14, 0.92)';
        ctx.fillRect(0, 0, FIELD_WIDTH, 42);
        ctx.fillRect(0, FIELD_HEIGHT - 42, FIELD_WIDTH, 42);

        // Broadcast replay bug in top-left letterbox
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px "Outfit", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('GOAL REPLAY · 0.45× SLOW MOTION', 28, 22);

        // Red live dot beside replay label
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(16, 21, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [collisionQueueRef]);

  const isInteractive = phase === 'AIMING' && canControl;

  return (
    <div className="relative w-full overflow-hidden rounded-3xl border border-white/15 bg-[#050912] shadow-[0_28px_80px_rgba(0,0,0,0.7)]">
      <canvas
        ref={canvasRef}
        dir="ltr"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          hoveredPuckRef.current = null;
        }}
        className={`block w-full h-auto aspect-[5/3] touch-none select-none ${
          isInteractive ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
      />
    </div>
  );
}
