import type { DiscBody, PhysicsEvent, TeamId } from './types.ts';

export const FIELD_WIDTH = 1000;
export const FIELD_HEIGHT = 600;

export const PITCH_LEFT = 66;
export const PITCH_RIGHT = 934;
export const PITCH_TOP = 44;
export const PITCH_BOTTOM = 556;
export const PITCH_CENTER_X = (PITCH_LEFT + PITCH_RIGHT) / 2; // 500
export const PITCH_CENTER_Y = (PITCH_TOP + PITCH_BOTTOM) / 2; // 300

export const GOAL_HEIGHT = 178;
export const GOAL_TOP = PITCH_CENTER_Y - GOAL_HEIGHT / 2; // 211
export const GOAL_BOTTOM = PITCH_CENTER_Y + GOAL_HEIGHT / 2; // 389
export const GOAL_DEPTH = 48;

export const POST_RADIUS = 8;
export const CORNER_BEVEL = 38;

export const PUCK_RADIUS = 23;
export const BALL_RADIUS = 14;
export const PUCK_MASS = 3.2;
export const BALL_MASS = 1.0;

export const MAX_PULL_DIST = 148;
export const MAX_SHOT_SPEED = 25.5;
export const MIN_PULL_TO_SHOOT = 16;

const FRICTION_PUCK = 0.980;
const FRICTION_BALL = 0.986;
const RESTITUTION_PUCK_PUCK = 0.86;
const RESTITUTION_PUCK_BALL = 0.91;
const RESTITUTION_WALL = 0.78;
const RESTITUTION_POST = 0.85;
const STOP_SPEED = 0.08;
const SUBSTEPS = 4;

export interface GoalPost {
  x: number;
  y: number;
  r: number;
}

export const GOAL_POSTS: GoalPost[] = [
  { x: PITCH_LEFT, y: GOAL_TOP, r: POST_RADIUS },
  { x: PITCH_LEFT, y: GOAL_BOTTOM, r: POST_RADIUS },
  { x: PITCH_RIGHT, y: GOAL_TOP, r: POST_RADIUS },
  { x: PITCH_RIGHT, y: GOAL_BOTTOM, r: POST_RADIUS },
];

/** Classic balanced 5-disc Soccer Stars kickoff formation (1-2-1-1 diamond) */
export function createInitialBodies(): DiscBody[] {
  const cy = PITCH_CENTER_Y;
  const cx = PITCH_CENTER_X;

  const team1Positions: [number, number, number][] = [
    [PITCH_LEFT + 62, cy, 1],          // GK
    [PITCH_LEFT + 190, cy - 118, 2],   // Top defender
    [PITCH_LEFT + 190, cy + 118, 3],   // Bottom defender
    [cx - 128, cy, 4],                 // Midfielder
    [cx - 66, cy, 5],                  // Striker? Move slightly offset so clean gap from center
  ];

  // Better non-overlapping diamond formation:
  const blueFormation: [number, number, number][] = [
    [PITCH_LEFT + 54, cy, 1],          // GK
    [PITCH_LEFT + 185, cy - 116, 2],   // Wing back top
    [PITCH_LEFT + 185, cy + 116, 3],   // Wing back bottom
    [cx - 142, cy - 58, 4],            // Forward top
    [cx - 142, cy + 58, 5],            // Forward bottom
  ];
  void team1Positions;

  const bodies: DiscBody[] = [];

  for (const [x, y, jersey] of blueFormation) {
    bodies.push({
      id: `t1_${jersey}`,
      team: 'team1',
      jersey,
      isBall: false,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: PUCK_RADIUS,
      mass: PUCK_MASS,
      angle: 0,
    });
  }

  for (const [bx, by, jersey] of blueFormation) {
    const mirrorX = FIELD_WIDTH - bx;
    bodies.push({
      id: `t2_${jersey}`,
      team: 'team2',
      jersey,
      isBall: false,
      x: mirrorX,
      y: by,
      vx: 0,
      vy: 0,
      radius: PUCK_RADIUS,
      mass: PUCK_MASS,
      angle: Math.PI,
    });
  }

  bodies.push({
    id: 'ball',
    isBall: true,
    x: cx,
    y: cy,
    vx: 0,
    vy: 0,
    radius: BALL_RADIUS,
    mass: BALL_MASS,
    angle: 0,
  });

  return bodies;
}

export function cloneBodies(bodies: DiscBody[]): DiscBody[] {
  return bodies.map((b) => ({ ...b }));
}

export function areBodiesMoving(bodies: DiscBody[]): boolean {
  for (const b of bodies) {
    if (b.vx * b.vx + b.vy * b.vy > STOP_SPEED * STOP_SPEED) {
      return true;
    }
  }
  return false;
}

function resolveBodyCollision(
  a: DiscBody,
  b: DiscBody,
  events: PhysicsEvent[]
) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const minDist = a.radius + b.radius;

  if (distSq >= minDist * minDist || distSq === 0) return;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  const invMassA = 1 / a.mass;
  const invMassB = 1 / b.mass;
  const totalInvMass = invMassA + invMassB;

  // Separate positions proportional to inverse mass
  a.x -= nx * overlap * (invMassA / totalInvMass);
  a.y -= ny * overlap * (invMassA / totalInvMass);
  b.x += nx * overlap * (invMassB / totalInvMass);
  b.y += ny * overlap * (invMassB / totalInvMass);

  // Relative velocity along normal
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const velAlongNormal = rvx * nx + rvy * ny;

  if (velAlongNormal > 0) return;

  const e = a.isBall || b.isBall ? RESTITUTION_PUCK_BALL : RESTITUTION_PUCK_PUCK;
  const j = (-(1 + e) * velAlongNormal) / totalInvMass;

  const impulseX = j * nx;
  const impulseY = j * ny;

  a.vx -= impulseX * invMassA;
  a.vy -= impulseY * invMassA;
  b.vx += impulseX * invMassB;
  b.vy += impulseY * invMassB;

  const intensity = Math.min(1, Math.abs(velAlongNormal) / 14);
  if (intensity > 0.06) {
    events.push({
      kind: a.isBall || b.isBall ? 'puck_ball' : 'puck_puck',
      x: a.x + nx * a.radius,
      y: a.y + ny * a.radius,
      intensity,
    });
  }
}

function resolvePostCollision(body: DiscBody, post: GoalPost, events: PhysicsEvent[]) {
  const dx = body.x - post.x;
  const dy = body.y - post.y;
  const distSq = dx * dx + dy * dy;
  const minDist = body.radius + post.r;

  if (distSq >= minDist * minDist || distSq === 0) return;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  body.x += nx * overlap;
  body.y += ny * overlap;

  const vn = body.vx * nx + body.vy * ny;
  if (vn < 0) {
    body.vx -= (1 + RESTITUTION_POST) * vn * nx;
    body.vy -= (1 + RESTITUTION_POST) * vn * ny;
    const intensity = Math.min(1, Math.abs(vn) / 12);
    if (intensity > 0.08) {
      events.push({ kind: 'post', x: post.x, y: post.y, intensity });
    }
  }
}

function resolveCornerBevel(
  body: DiscBody,
  cx: number,
  cy: number,
  nx: number,
  ny: number,
  events: PhysicsEvent[]
) {
  // Plane passing through (cx, cy) with inward normal (nx, ny)
  const signedDist = (body.x - cx) * nx + (body.y - cy) * ny;
  if (signedDist < body.radius) {
    const push = body.radius - signedDist;
    body.x += nx * push;
    body.y += ny * push;
    const vn = body.vx * nx + body.vy * ny;
    if (vn < 0) {
      body.vx -= (1 + RESTITUTION_WALL) * vn * nx;
      body.vy -= (1 + RESTITUTION_WALL) * vn * ny;
      const intensity = Math.min(1, Math.abs(vn) / 14);
      if (intensity > 0.08) {
        events.push({ kind: 'wall', x: body.x, y: body.y, intensity });
      }
    }
  }
}

function resolveWalls(body: DiscBody, events: PhysicsEvent[]) {
  const r = body.radius;

  // Top & bottom pitch walls
  if (body.y - r < PITCH_TOP) {
    body.y = PITCH_TOP + r;
    if (body.vy < 0) {
      const intensity = Math.min(1, Math.abs(body.vy) / 14);
      body.vy = -body.vy * RESTITUTION_WALL;
      if (intensity > 0.08) events.push({ kind: 'wall', x: body.x, y: PITCH_TOP, intensity });
    }
  } else if (body.y + r > PITCH_BOTTOM) {
    body.y = PITCH_BOTTOM - r;
    if (body.vy > 0) {
      const intensity = Math.min(1, Math.abs(body.vy) / 14);
      body.vy = -body.vy * RESTITUTION_WALL;
      if (intensity > 0.08) events.push({ kind: 'wall', x: body.x, y: PITCH_BOTTOM, intensity });
    }
  }

  // Only allow the ball (and pucks partially) inside goal pocket vertically
  const inGoalY = body.y > GOAL_TOP + r * 0.2 && body.y < GOAL_BOTTOM - r * 0.2;

  // Left goal / wall
  if (inGoalY && body.isBall) {
    // Inside left goal pocket
    if (body.x - r < PITCH_LEFT - GOAL_DEPTH) {
      body.x = PITCH_LEFT - GOAL_DEPTH + r;
      if (body.vx < 0) {
        const intensity = Math.min(1, Math.abs(body.vx) / 10);
        body.vx = -body.vx * 0.25;
        body.vy *= 0.65;
        if (intensity > 0.05) events.push({ kind: 'goal_net', x: PITCH_LEFT - GOAL_DEPTH, y: body.y, intensity });
      }
    }
    if (body.x < PITCH_LEFT) {
      if (body.y - r < GOAL_TOP) {
        body.y = GOAL_TOP + r;
        body.vy = Math.abs(body.vy) * 0.4;
      } else if (body.y + r > GOAL_BOTTOM) {
        body.y = GOAL_BOTTOM - r;
        body.vy = -Math.abs(body.vy) * 0.4;
      }
    }
  } else if (body.x - r < PITCH_LEFT) {
    body.x = PITCH_LEFT + r;
    if (body.vx < 0) {
      const intensity = Math.min(1, Math.abs(body.vx) / 14);
      body.vx = -body.vx * RESTITUTION_WALL;
      if (intensity > 0.08) events.push({ kind: 'wall', x: PITCH_LEFT, y: body.y, intensity });
    }
  }

  // Right goal / wall
  if (inGoalY && body.isBall) {
    if (body.x + r > PITCH_RIGHT + GOAL_DEPTH) {
      body.x = PITCH_RIGHT + GOAL_DEPTH - r;
      if (body.vx > 0) {
        const intensity = Math.min(1, Math.abs(body.vx) / 10);
        body.vx = -body.vx * 0.25;
        body.vy *= 0.65;
        if (intensity > 0.05) events.push({ kind: 'goal_net', x: PITCH_RIGHT + GOAL_DEPTH, y: body.y, intensity });
      }
    }
    if (body.x > PITCH_RIGHT) {
      if (body.y - r < GOAL_TOP) {
        body.y = GOAL_TOP + r;
        body.vy = Math.abs(body.vy) * 0.4;
      } else if (body.y + r > GOAL_BOTTOM) {
        body.y = GOAL_BOTTOM - r;
        body.vy = -Math.abs(body.vy) * 0.4;
      }
    }
  } else if (body.x + r > PITCH_RIGHT) {
    body.x = PITCH_RIGHT - r;
    if (body.vx > 0) {
      const intensity = Math.min(1, Math.abs(body.vx) / 14);
      body.vx = -body.vx * RESTITUTION_WALL;
      if (intensity > 0.08) events.push({ kind: 'wall', x: PITCH_RIGHT, y: body.y, intensity });
    }
  }

  // 45-degree corner bevel bumpers (prevents stuck balls in corners!)
  const s = Math.SQRT1_2;
  const cb = CORNER_BEVEL;
  resolveCornerBevel(body, PITCH_LEFT + cb, PITCH_TOP, s, s, events);
  resolveCornerBevel(body, PITCH_RIGHT - cb, PITCH_TOP, -s, s, events);
  resolveCornerBevel(body, PITCH_LEFT + cb, PITCH_BOTTOM, s, -s, events);
  resolveCornerBevel(body, PITCH_RIGHT - cb, PITCH_BOTTOM, -s, -s, events);

  // Goal posts
  for (const post of GOAL_POSTS) {
    resolvePostCollision(body, post, events);
  }
}

export interface StepResult {
  scored: TeamId | null;
  events: PhysicsEvent[];
  moving: boolean;
}

/** Advance physics by one 60Hz frame with substeps */
export function stepPhysics(bodies: DiscBody[]): StepResult {
  const events: PhysicsEvent[] = [];
  const subDt = 1 / SUBSTEPS;

  for (let step = 0; step < SUBSTEPS; step++) {
    for (const b of bodies) {
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;
    }

    // Body-to-body collisions
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        resolveBodyCollision(bodies[i], bodies[j], events);
      }
    }

    // Wall / post / goal pocket collisions
    for (const b of bodies) {
      resolveWalls(b, events);
    }
  }

  // Friction + rolling angle update (once per frame)
  for (const b of bodies) {
    const f = b.isBall ? FRICTION_BALL : FRICTION_PUCK;
    b.vx *= f;
    b.vy *= f;

    const speedSq = b.vx * b.vx + b.vy * b.vy;
    if (speedSq < STOP_SPEED * STOP_SPEED) {
      b.vx = 0;
      b.vy = 0;
    } else if (b.isBall) {
      const speed = Math.sqrt(speedSq);
      b.angle += (speed / b.radius) * 0.55;
    }
  }

  // Check goals
  let scored: TeamId | null = null;
  const ball = bodies.find((b) => b.isBall);
  if (ball && ball.y > GOAL_TOP + 2 && ball.y < GOAL_BOTTOM - 2) {
    if (ball.x < PITCH_LEFT - ball.radius * 0.55) {
      scored = 'team2'; // Right team scored into left goal
    } else if (ball.x > PITCH_RIGHT + ball.radius * 0.55) {
      scored = 'team1'; // Left team scored into right goal
    }
  }

  return {
    scored,
    events,
    moving: areBodiesMoving(bodies),
  };
}

/** Clamp shot velocity vector cleanly on server & client */
export function clampShotVelocity(vx: number, vy: number): { vx: number; vy: number; power: number } {
  const mag = Math.hypot(vx, vy);
  if (!Number.isFinite(mag) || mag === 0) {
    return { vx: 0, vy: 0, power: 0 };
  }
  const clampedMag = Math.min(MAX_SHOT_SPEED, mag);
  return {
    vx: (vx / mag) * clampedMag,
    vy: (vy / mag) * clampedMag,
    power: clampedMag / MAX_SHOT_SPEED,
  };
}

/** Compute Soccer Stars dotted aim ray with first collision preview */
export function computeAimPreviewPoints(
  bodies: DiscBody[],
  puckId: string,
  dirX: number,
  dirY: number,
  power: number
): { startX: number; startY: number; hitX: number; hitY: number; hitKind: 'ball' | 'puck' | 'wall' | 'none'; bounceX?: number; bounceY?: number } | null {
  const puck = bodies.find((b) => b.id === puckId);
  if (!puck) return null;
  const mag = Math.hypot(dirX, dirY);
  if (mag < 0.001) return null;

  const nx = dirX / mag;
  const ny = dirY / mag;
  const maxLen = 90 + power * 230;

  let bestT = maxLen;
  let hitKind: 'ball' | 'puck' | 'wall' | 'none' = 'none';
  let bounceX: number | undefined;
  let bounceY: number | undefined;

  // Ray-circle against other bodies
  for (const other of bodies) {
    if (other.id === puck.id) continue;
    const sumR = puck.radius + other.radius;
    const fx = puck.x - other.x;
    const fy = puck.y - other.y;
    const b = 2 * (fx * nx + fy * ny);
    const c = fx * fx + fy * fy - sumR * sumR;
    let disc = b * b - 4 * c;
    if (disc < 0) continue;
    disc = Math.sqrt(disc);
    const t = (-b - disc) / 2;
    if (t > 0 && t < bestT) {
      bestT = t;
      hitKind = other.isBall ? 'ball' : 'puck';
      const hx = puck.x + nx * t;
      const hy = puck.y + ny * t;
      const tx = other.x - hx;
      const ty = other.y - hy;
      const tm = Math.hypot(tx, ty) || 1;
      bounceX = other.x + (tx / tm) * (other.isBall ? 90 : 50) * (0.45 + power * 0.55);
      bounceY = other.y + (ty / tm) * (other.isBall ? 90 : 50) * (0.45 + power * 0.55);
    }
  }

  // Ray-wall checks
  const left = PITCH_LEFT + puck.radius;
  const right = PITCH_RIGHT - puck.radius;
  const top = PITCH_TOP + puck.radius;
  const bottom = PITCH_BOTTOM - puck.radius;

  if (nx < -0.001) {
    const t = (left - puck.x) / nx;
    if (t > 0 && t < bestT) {
      bestT = t;
      hitKind = 'wall';
      bounceX = puck.x + nx * t + -nx * 55;
      bounceY = puck.y + ny * t + ny * 55;
    }
  } else if (nx > 0.001) {
    const t = (right - puck.x) / nx;
    if (t > 0 && t < bestT) {
      bestT = t;
      hitKind = 'wall';
      bounceX = puck.x + nx * t + -nx * 55;
      bounceY = puck.y + ny * t + ny * 55;
    }
  }

  if (ny < -0.001) {
    const t = (top - puck.y) / ny;
    if (t > 0 && t < bestT) {
      bestT = t;
      hitKind = 'wall';
      bounceX = puck.x + nx * t + nx * 55;
      bounceY = puck.y + ny * t + -ny * 55;
    }
  } else if (ny > 0.001) {
    const t = (bottom - puck.y) / ny;
    if (t > 0 && t < bestT) {
      bestT = t;
      hitKind = 'wall';
      bounceX = puck.x + nx * t + nx * 55;
      bounceY = puck.y + ny * t + -ny * 55;
    }
  }

  return {
    startX: puck.x,
    startY: puck.y,
    hitX: puck.x + nx * bestT,
    hitY: puck.y + ny * bestT,
    hitKind,
    bounceX,
    bounceY,
  };
}
