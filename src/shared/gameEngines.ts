import type {
  BattleshipPublicState,
  BattleshipShip,
  BattleshipShipDef,
  CastleState,
  Connect4State,
  DoubleState,
  GameType,
  MillionaireState,
  MysteryState,
  PenaltyState,
  PenaltyZone,
  QuizRaceState,
  RaceState,
  SurvivalState,
  TeamId,
  TugState,
  XoState,
} from './types.ts';

export const GAME_META: Record<
  GameType,
  {
    nameEn: string;
    nameAr: string;
    taglineEn: string;
    taglineAr: string;
    shortGoalEn: string;
    shortGoalAr: string;
    shortTimerEn: string;
    shortTimerAr: string;
    actionVerbEn: string;
    actionVerbAr: string;
    accent: string;
  }
> = {
  soccer: {
    nameEn: 'Soccer Stars',
    nameAr: 'Soccer Stars',
    taglineEn: 'Answer right to unlock each shot',
    taglineAr: 'أجب صح وافتح تسديدتك نحو المرمى',
    shortGoalEn: 'Goals to Win',
    shortGoalAr: 'الأهداف للفوز',
    shortTimerEn: 'Shot Timer',
    shortTimerAr: 'وقت التسديد',
    actionVerbEn: 'shot unlocked!',
    actionVerbAr: 'تم فتح التسديدة!',
    accent: 'emerald',
  },
  xo: {
    nameEn: 'XO Duel',
    nameAr: 'تحدي XO',
    taglineEn: 'Answer right to claim a square',
    taglineAr: 'أجب صح لتضع X أو O وتفوز بالجولة',
    shortGoalEn: 'Rounds to Win',
    shortGoalAr: 'الجولات للفوز',
    shortTimerEn: 'Move Timer',
    shortTimerAr: 'وقت اختيار الخانة',
    actionVerbEn: 'move unlocked!',
    actionVerbAr: 'اختر خانتك!',
    accent: 'sky',
  },
  connect4: {
    nameEn: 'Connect 4',
    nameAr: 'أربع في صف',
    taglineEn: 'Drop discs to connect four in a row',
    taglineAr: 'أسقط القرص ووصّل 4 قطع متتالية',
    shortGoalEn: 'Rounds to Win',
    shortGoalAr: 'الجولات للفوز',
    shortTimerEn: 'Drop Timer',
    shortTimerAr: 'وقت الإسقاط',
    actionVerbEn: 'drop unlocked!',
    actionVerbAr: 'اختر العمود!',
    accent: 'amber',
  },
  penalty: {
    nameEn: 'Penalty Shootout',
    nameAr: 'ركلات الترجيح',
    taglineEn: 'Striker aims, keeper dives secretly',
    taglineAr: 'المهاجم يصوّب والحارس يرتمي سراً',
    shortGoalEn: 'Goals to Win',
    shortGoalAr: 'الأهداف للفوز',
    shortTimerEn: 'Kick Timer',
    shortTimerAr: 'وقت الركلة',
    actionVerbEn: 'penalty kick unlocked!',
    actionVerbAr: 'ركلة الجزاء جاهزة!',
    accent: 'rose',
  },
  tug: {
    nameEn: 'Tug of War',
    nameAr: 'شد الحبل',
    taglineEn: 'Pull the neon rope to your side',
    taglineAr: 'اسحب الحبل المضيء إلى جانب فريقك',
    shortGoalEn: 'Pull Steps',
    shortGoalAr: 'خطوات السحب',
    shortTimerEn: 'Pull Timer',
    shortTimerAr: 'وقت السحب',
    actionVerbEn: 'power pull unlocked!',
    actionVerbAr: 'اسحب الحبل!',
    accent: 'orange',
  },
  battleship: {
    nameEn: 'Grid Strike',
    nameAr: 'تحديد الأهداف',
    taglineEn: 'Locate and sink hidden ships on 5×5 radar',
    taglineAr: 'اقصف رادار الخصم وأغرق السفن المخفية',
    shortGoalEn: 'Hits to Win',
    shortGoalAr: 'الإصابات للفوز',
    shortTimerEn: 'Strike Timer',
    shortTimerAr: 'وقت القصف',
    actionVerbEn: 'radar strike unlocked!',
    actionVerbAr: 'أطلق الضربة!',
    accent: 'cyan',
  },
  castle: {
    nameEn: 'Castle Defense',
    nameAr: 'الدفاع عن القلعة',
    taglineEn: 'Fire cannons or raise shields to survive',
    taglineAr: 'اقصف قلعة الخصم أو فعّل الدرع الواقي',
    shortGoalEn: 'Fortress Level',
    shortGoalAr: 'قوة القلعة',
    shortTimerEn: 'Action Timer',
    shortTimerAr: 'وقت القرار',
    actionVerbEn: 'command unlocked!',
    actionVerbAr: 'اختر هجوم أو درع!',
    accent: 'violet',
  },
  race: {
    nameEn: 'Speed Race',
    nameAr: 'سباق القمة',
    taglineEn: 'Trigger nitro boosts to reach the finish',
    taglineAr: 'فعّل النيترو وانطلق نحو خط النهاية',
    shortGoalEn: 'Track Length',
    shortGoalAr: 'طول المضمار',
    shortTimerEn: 'Boost Timer',
    shortTimerAr: 'وقت الانطلاق',
    actionVerbEn: 'nitro boost unlocked!',
    actionVerbAr: 'فعّل النيترو!',
    accent: 'fuchsia',
  },
  quizrace: {
    nameEn: 'Quiz Race',
    nameAr: 'سباق الأسئلة',
    taglineEn: 'Fast-paced streak duel to the target score',
    taglineAr: 'سباق سريع بالأجوبة الصحيحة وسلسلة الانتصارات',
    shortGoalEn: 'Points to Win',
    shortGoalAr: 'النقاط للفوز',
    shortTimerEn: 'Answer Timer',
    shortTimerAr: 'وقت الإجابة',
    actionVerbEn: 'streak point!',
    actionVerbAr: 'نقطة سباق!',
    accent: 'sky',
  },
  millionaire: {
    nameEn: 'Millionaire',
    nameAr: 'من سيربح المليون',
    taglineEn: 'Solo 15-question climb to $1,000,000 with classic lifelines',
    taglineAr: 'تحدي فردي من 15 سؤالاً نحو المليون مع وسائل المساعدة الكلاسيكية',
    shortGoalEn: 'Ladder Goal',
    shortGoalAr: 'سلّم الجائزة',
    shortTimerEn: 'Think Timer',
    shortTimerAr: 'وقت التفكير',
    actionVerbEn: 'rung climbed!',
    actionVerbAr: 'إجابة صحيحة!',
    accent: 'amber',
  },
  survival: {
    nameEn: 'Survival',
    nameAr: 'البقاء للأقوى',
    taglineEn: 'Protect your 3 hearts — zero lives means out',
    taglineAr: 'حافظ على قلوبك الثلاثة — أي خطأ يقربك من الخروج',
    shortGoalEn: 'Lives',
    shortGoalAr: 'عدد القلوب',
    shortTimerEn: 'Hazard Timer',
    shortTimerAr: 'وقت النجاة',
    actionVerbEn: 'survived!',
    actionVerbAr: 'نجوت!',
    accent: 'rose',
  },
  double: {
    nameEn: 'Double or Nothing',
    nameAr: 'دبل أو لا شيء',
    taglineEn: 'Risk ×2 for +6/−3 or stay Safe for +3/0',
    taglineAr: 'خاطر ×2 لمضاعفة النقاط أو العب بأمان قبل السؤال',
    shortGoalEn: 'Target Score',
    shortGoalAr: 'النقاط المطلوبة',
    shortTimerEn: 'Choice Timer',
    shortTimerAr: 'وقت الاختيار',
    actionVerbEn: 'pick strategy!',
    actionVerbAr: 'اختر استراتيجيتك!',
    accent: 'violet',
  },
  mystery: {
    nameEn: 'Mystery Box',
    nameAr: 'صندوق المفاجآت',
    taglineEn: 'Pick a sealed golden box and unlock its question',
    taglineAr: 'اختر صندوقاً مغلقاً وافتح سؤاله لتربحه باسم فريقك',
    shortGoalEn: 'Boxes',
    shortGoalAr: 'عدد الصناديق',
    shortTimerEn: 'Pick Timer',
    shortTimerAr: 'وقت الاختيار',
    actionVerbEn: 'pick a box!',
    actionVerbAr: 'اختر صندوقاً!',
    accent: 'amber',
  },
};

export function gameDisplayName(type: GameType): string {
  return GAME_META[type]?.nameEn || 'Play';
}

// ---------------------------------------------------------------------------
// XO Duel
// ---------------------------------------------------------------------------

export function createInitialXoState(roundNumber = 1): XoState {
  return {
    board: Array(9).fill(null),
    winningLine: null,
    lastMoveIndex: null,
    lastRoundWinner: null,
    roundNumber,
  };
}

const XO_WIN_LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function checkXoWinner(board: Array<TeamId | null>): {
  winner: TeamId | 'draw' | null;
  line: number[] | null;
} {
  for (const line of XO_WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', line: null };
  }
  return { winner: null, line: null };
}

// ---------------------------------------------------------------------------
// Connect 4
// ---------------------------------------------------------------------------

export const C4_ROWS = 6;
export const C4_COLS = 7;

export function createInitialConnect4State(roundNumber = 1): Connect4State {
  return {
    rows: C4_ROWS,
    cols: C4_COLS,
    board: Array.from({ length: C4_ROWS }, () => Array<TeamId | null>(C4_COLS).fill(null)),
    winningCells: null,
    lastDrop: null,
    lastRoundWinner: null,
    roundNumber,
  };
}

export function dropConnect4Disc(
  state: Connect4State,
  col: number,
  team: TeamId
): { row: number; col: number } | null {
  if (!Number.isInteger(col) || col < 0 || col >= state.cols) return null;
  for (let r = state.rows - 1; r >= 0; r--) {
    if (state.board[r][col] === null) {
      state.board[r][col] = team;
      state.lastDrop = { row: r, col, team };
      return { row: r, col };
    }
  }
  return null;
}

export function checkConnect4Winner(board: Array<Array<TeamId | null>>): {
  winner: TeamId | 'draw' | null;
  cells: Array<[number, number]> | null;
} {
  const rows = board.length;
  const cols = board[0]?.length || 0;
  const dirs: Array<[number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const team = board[r][c];
      if (!team) continue;
      for (const [dr, dc] of dirs) {
        const cells: Array<[number, number]> = [[r, c]];
        for (let step = 1; step < 4; step++) {
          const nr = r + dr * step;
          const nc = c + dc * step;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) break;
          if (board[nr][nc] !== team) break;
          cells.push([nr, nc]);
        }
        if (cells.length === 4) {
          return { winner: team, cells };
        }
      }
    }
  }

  const isFull = board.every((row) => row.every((cell) => cell !== null));
  if (isFull) return { winner: 'draw', cells: null };
  return { winner: null, cells: null };
}

// ---------------------------------------------------------------------------
// Penalty Shootout
// ---------------------------------------------------------------------------

export const PENALTY_ZONES: PenaltyZone[] = ['tl', 'tr', 'center', 'bl', 'br'];

export function createInitialPenaltyState(): PenaltyState {
  return {
    kicks: [],
    lastKick: null,
    keeperLocked: false,
    keeperSelectedZone: null,
  };
}

export function pickRandomPenaltyZone(): PenaltyZone {
  return PENALTY_ZONES[Math.floor(Math.random() * PENALTY_ZONES.length)];
}

// ---------------------------------------------------------------------------
// Tug of War
// ---------------------------------------------------------------------------

export function createInitialTugState(goalsToWin: number): TugState {
  const target = Math.max(2, Math.min(7, goalsToWin));
  return {
    position: 0,
    target,
    lastPullTeam: null,
    pullCount: 0,
  };
}

// ---------------------------------------------------------------------------
// Battleship / Grid Strike (5x5 radar with 3 real warships -> 7 total cells)
// ---------------------------------------------------------------------------

export const BS_SIZE = 5;
export const BS_CELLS = BS_SIZE * BS_SIZE;
export const BS_SHIP_DEFS: BattleshipShipDef[] = [
  { id: 'destroyer', nameEn: 'Destroyer', nameAr: 'مدمرة', length: 3 },
  { id: 'cruiser', nameEn: 'Cruiser', nameAr: 'طراد', length: 2 },
  { id: 'patrol', nameEn: 'Patrol Boat', nameAr: 'زورق', length: 2 },
];
export const BS_SHIP_LENGTHS = BS_SHIP_DEFS.map((d) => d.length);
export const BS_TOTAL_CELLS = BS_SHIP_DEFS.reduce((acc, d) => acc + d.length, 0);

export interface BattleshipInternalState {
  size: number;
  team1Ships: number[];
  team2Ships: number[];
  team1ShipObjects: BattleshipShip[];
  team2ShipObjects: BattleshipShip[];
  team1Ready: boolean;
  team2Ready: boolean;
  attacksByTeam1: Array<'hit' | 'miss' | null>;
  attacksByTeam2: Array<'hit' | 'miss' | null>;
  lastStrike: {
    attacker: TeamId;
    cellIndex: number;
    result: 'hit' | 'miss';
    sunkShipId?: string | null;
  } | null;
}

export function generateRandomFleet(): BattleshipShip[] {
  const occupied = new Set<number>();
  const ships: BattleshipShip[] = [];
  for (const def of BS_SHIP_DEFS) {
    let placed = false;
    for (let attempt = 0; attempt < 200 && !placed; attempt++) {
      const horizontal = Math.random() < 0.5;
      const r = Math.floor(Math.random() * (horizontal ? BS_SIZE : BS_SIZE - def.length + 1));
      const c = Math.floor(Math.random() * (horizontal ? BS_SIZE - def.length + 1 : BS_SIZE));
      const coords: number[] = [];
      for (let i = 0; i < def.length; i++) {
        const nr = horizontal ? r : r + i;
        const nc = horizontal ? c + i : c;
        coords.push(nr * BS_SIZE + nc);
      }
      if (coords.every((idx) => !occupied.has(idx))) {
        for (const idx of coords) occupied.add(idx);
        ships.push({
          id: def.id,
          length: def.length,
          cells: coords.sort((a, b) => a - b),
          horizontal,
        });
        placed = true;
      }
    }
  }
  return ships;
}

export function validateFleetPlacement(rawShips: unknown): BattleshipShip[] | null {
  if (!Array.isArray(rawShips) || rawShips.length !== BS_SHIP_DEFS.length) return null;
  const usedCells = new Set<number>();
  const seenIds = new Set<string>();
  const result: BattleshipShip[] = [];

  for (const item of rawShips) {
    if (!item || typeof item !== 'object') return null;
    const obj = item as { id?: unknown; cells?: unknown };
    const id = typeof obj.id === 'string' ? obj.id : '';
    const def = BS_SHIP_DEFS.find((d) => d.id === id);
    if (!def || seenIds.has(id)) return null;
    if (!Array.isArray(obj.cells) || obj.cells.length !== def.length) return null;

    const cells = obj.cells.map((v) => Math.floor(Number(v)));
    if (cells.some((c) => !Number.isInteger(c) || c < 0 || c >= BS_CELLS)) return null;
    if (new Set(cells).size !== def.length) return null;

    const sorted = [...cells].sort((a, b) => a - b);
    const rows = sorted.map((idx) => Math.floor(idx / BS_SIZE));
    const cols = sorted.map((idx) => idx % BS_SIZE);
    const sameRow = rows.every((r) => r === rows[0]);
    const sameCol = cols.every((c) => c === cols[0]);
    if (!sameRow && !sameCol) return null;

    const isHorizontal = sameRow;
    for (let i = 1; i < sorted.length; i++) {
      if (isHorizontal && cols[i] !== cols[i - 1] + 1) return null;
      if (!isHorizontal && rows[i] !== rows[i - 1] + 1) return null;
    }

    for (const c of sorted) {
      if (usedCells.has(c)) return null;
      usedCells.add(c);
    }

    seenIds.add(id);
    result.push({ id, length: def.length, cells: sorted, horizontal: isHorizontal });
  }

  return result;
}

export function createInitialBattleshipState(vsSystem = false): BattleshipInternalState {
  const t2Fleet = vsSystem ? generateRandomFleet() : [];
  return {
    size: BS_SIZE,
    team1Ships: [],
    team2Ships: t2Fleet.flatMap((s) => s.cells).sort((a, b) => a - b),
    team1ShipObjects: [],
    team2ShipObjects: t2Fleet,
    team1Ready: false,
    team2Ready: vsSystem,
    attacksByTeam1: Array(BS_CELLS).fill(null),
    attacksByTeam2: Array(BS_CELLS).fill(null),
    lastStrike: null,
  };
}

export function toPublicBattleship(
  state: BattleshipInternalState,
  role: 'teacher' | 'team1' | 'team2' | 'spectator'
): BattleshipPublicState {
  const sunkTeam1Ships = state.team1ShipObjects.filter(
    (s) => s.cells.length > 0 && s.cells.every((c) => state.attacksByTeam2[c] === 'hit')
  );
  const sunkTeam2Ships = state.team2ShipObjects.filter(
    (s) => s.cells.length > 0 && s.cells.every((c) => state.attacksByTeam1[c] === 'hit')
  );

  return {
    size: state.size,
    shipsPerTeam: BS_SHIP_DEFS.length,
    totalShipCells: BS_TOTAL_CELLS,
    shipDefs: BS_SHIP_DEFS,
    setupComplete: state.team1Ready && state.team2Ready,
    team1Ready: state.team1Ready,
    team2Ready: state.team2Ready,
    attacksByTeam1: [...state.attacksByTeam1],
    attacksByTeam2: [...state.attacksByTeam2],
    myShips:
      role === 'team1'
        ? [...state.team1Ships]
        : role === 'team2'
        ? [...state.team2Ships]
        : null,
    myShipObjects:
      role === 'team1'
        ? state.team1ShipObjects.map((s) => ({ ...s, cells: [...s.cells] }))
        : role === 'team2'
        ? state.team2ShipObjects.map((s) => ({ ...s, cells: [...s.cells] }))
        : null,
    sunkTeam1Ships: sunkTeam1Ships.map((s) => ({ ...s, cells: [...s.cells] })),
    sunkTeam2Ships: sunkTeam2Ships.map((s) => ({ ...s, cells: [...s.cells] })),
    lastStrike: state.lastStrike,
  };
}

// ---------------------------------------------------------------------------
// Castle Defense
// ---------------------------------------------------------------------------

export function createInitialCastleState(goalsToWin: number): CastleState {
  const maxHp = Math.max(4, Math.min(12, goalsToWin * 2));
  return {
    maxHp,
    team1Hp: maxHp,
    team2Hp: maxHp,
    team1Shield: 0,
    team2Shield: 0,
    lastAction: null,
  };
}

// ---------------------------------------------------------------------------
// Speed Race
// ---------------------------------------------------------------------------

export function createInitialRaceState(goalsToWin: number): RaceState {
  const trackLength = Math.max(6, Math.min(14, goalsToWin * 2 + 2));
  return {
    trackLength,
    team1Pos: 0,
    team2Pos: 0,
    lastBoost: null,
  };
}

export function rollNitroSteps(): 1 | 2 | 3 {
  const r = Math.random();
  if (r < 0.25) return 3; // 25% NITRO x3
  if (r < 0.7) return 2;  // 45% Turbo x2
  return 1;               // 30% Boost x1
}

// ---------------------------------------------------------------------------
// Quiz Race (BeAK)
// ---------------------------------------------------------------------------

export function createInitialQuizRaceState(goalsToWin: number): QuizRaceState {
  const targetScore = Math.max(4, Math.min(16, goalsToWin * 2));
  return {
    targetScore,
    team1Streak: 0,
    team2Streak: 0,
    bestStreak: { team1: 0, team2: 0 },
    lastPoint: null,
  };
}

// ---------------------------------------------------------------------------
// Who Wants to Be a Millionaire (BeAK)
// ---------------------------------------------------------------------------

export const MILLIONAIRE_LADDER = [
  100, 200, 300, 500, 1000,
  2000, 4000, 8000, 16000, 32000,
  64000, 125000, 250000, 500000, 1000000,
];
export const MILLIONAIRE_SAFE_INDICES = [4, 9]; // Q5 ($1,000) & Q10 ($32,000)

export function getMillionaireSafePrize(levelReached: number): number {
  let safe = 0;
  for (const idx of MILLIONAIRE_SAFE_INDICES) {
    if (levelReached > idx) {
      safe = MILLIONAIRE_LADDER[idx];
    }
  }
  return safe;
}

export function formatPrize(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

export function createInitialMillionaireState(): MillionaireState {
  return {
    ladder: [...MILLIONAIRE_LADDER],
    safeIndices: [...MILLIONAIRE_SAFE_INDICES],
    team1Level: 0,
    team2Level: 0,
    team1Prize: 0,
    team2Prize: 0,
    team1Eliminated: false,
    team2Eliminated: false,
    walkedAway: false,
    wonMillion: false,
    team1Lifelines: { fifty: true, audience: true, phone: true, dip: true },
    team2Lifelines: { fifty: true, audience: true, phone: true, dip: true },
    hiddenOptions: [],
    audiencePoll: null,
    phoneHint: null,
    dipArmed: false,
    dipWrongOption: null,
    lastOutcome: null,
  };
}

// ---------------------------------------------------------------------------
// Survival (BeAK)
// ---------------------------------------------------------------------------

export function createInitialSurvivalState(goalsToWin?: number): SurvivalState {
  const maxLives = goalsToWin && goalsToWin >= 5 ? 4 : 3;
  return {
    maxLives,
    team1Lives: maxLives,
    team2Lives: maxLives,
    team1Eliminated: false,
    team2Eliminated: false,
    roundNumber: 1,
    lastHit: null,
  };
}

// ---------------------------------------------------------------------------
// Double or Nothing (BeAK)
// ---------------------------------------------------------------------------

export const DOUBLE_RISK_WIN = 6;
export const DOUBLE_RISK_LOSS = 3;
export const DOUBLE_SAFE_WIN = 3;

export function createInitialDoubleState(goalsToWin: number): DoubleState {
  const targetScore = Math.max(9, Math.min(36, goalsToWin * 3));
  return {
    targetScore,
    pendingChoice: true,
    currentStrategy: null,
    lastResult: null,
  };
}

// ---------------------------------------------------------------------------
// Mystery Box (BeAK)
// ---------------------------------------------------------------------------

export const MYSTERY_TOTAL_BOXES = 12;

export function createInitialMysteryState(): MysteryState {
  return {
    totalBoxes: MYSTERY_TOTAL_BOXES,
    boxes: Array.from({ length: MYSTERY_TOTAL_BOXES }, (_, index) => ({
      index,
      status: 'closed',
      owner: null,
      ownerName: null,
      isCorrect: null,
    })),
    currentBoxIndex: null,
    lastReveal: null,
  };
}

