import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  ALL_GAME_TYPES,
  GRADE_LIST,
  type AimPreview,
  type AnswerFeedback,
  type AuthUser,
  type ChooseQuestion,
  type ClientRole,
  type Connect4State,
  type DiscBody,
  type DoubleState,
  type DoubleStrategy,
  type GameType,
  type GoalCelebration,
  type GradeId,
  type MatchEventLog,
  type MillionaireAudienceBar,
  type MillionaireState,
  type MysteryState,
  type PenaltyState,
  type PenaltyZone,
  type PlayerSlot,
  type PublicQuestion,
  type PublicRoomState,
  type QuizRaceState,
  type RaceState,
  type ReplayPayload,
  type RoomPhase,
  type RoomPublicSummary,
  type RoomSettings,
  type SurvivalState,
  type TeamId,
  type TugState,
  type XoState,
  type CastleState,
} from './src/shared/types.ts';
import {
  clampShotVelocity,
  cloneBodies,
  createInitialBodies,
  stepPhysics,
} from './src/shared/physics.ts';
import {
  checkConnect4Winner,
  checkXoWinner,
  createInitialBattleshipState,
  createInitialCastleState,
  createInitialConnect4State,
  createInitialDoubleState,
  createInitialMillionaireState,
  createInitialMysteryState,
  createInitialPenaltyState,
  createInitialQuizRaceState,
  createInitialRaceState,
  createInitialSurvivalState,
  createInitialTugState,
  createInitialXoState,
  DOUBLE_RISK_LOSS,
  DOUBLE_RISK_WIN,
  DOUBLE_SAFE_WIN,
  dropConnect4Disc,
  formatPrize,
  GAME_META,
  gameDisplayName,
  generateRandomFleet,
  getMillionaireSafePrize,
  PENALTY_ZONES,
  pickRandomPenaltyZone,
  rollNitroSteps,
  toPublicBattleship,
  validateFleetPlacement,
  type BattleshipInternalState,
} from './src/shared/gameEngines.ts';
import {
  broadcastRoomEvent,
  getRealtimeClientConfig,
  isSupabaseRealtimeActive,
  removeRoomChannel,
} from './src/server/supabaseRealtime.ts';
import {
  authenticateUser,
  createTeacherAccount,
  deleteTeacherAccount,
  editQuestionOverride,
  getAllOverrideSummaries,
  getAuthStorageMode,
  getGameCoversConfig,
  hideQuestion,
  initAuthStore,
  isAdminConfigured,
  issueSessionToken,
  listTeachers,
  restoreAllOverridesForGrade,
  restoreQuestionOverride,
  setLessonVisibilityBatch,
  setQuestionVisibility,
  setupInitialAdmin,
  updateGameCoversConfig,
  updateTeacherAccount,
  verifySessionToken,
} from './src/server/authStore.ts';
import {
  getAllGradeCounts,
  getBankStatus,
  getGradeBank,
  getQuestionsByLessonKeys,
  importRawBankJson,
} from './src/server/questionBank.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// ---------------------------------------------------------------------------
// Auth & RBAC Middleware Helpers
// ---------------------------------------------------------------------------

interface AuthedRequest extends Request {
  user?: AuthUser;
}

function extractBearer(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.user = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Admin privileges required.' });
      return;
    }
    next();
  });
}

function canAccessGrade(user: AuthUser, grade: GradeId): boolean {
  if (user.role === 'admin') return true;
  return user.allowedGrades.includes(grade);
}

// ---------------------------------------------------------------------------
// Room State & Server-Authoritative Multiplayer Engine
// ---------------------------------------------------------------------------

interface ConnectedClient {
  ws: WebSocket;
  role: ClientRole;
  token: string;
  name: string;
}

interface GameRoom {
  code: string;
  teacherToken: string;
  createdAt: number;
  phase: RoomPhase;
  paused: boolean;
  settings: RoomSettings;
  score: { team1: number; team2: number };
  currentTurn: TeamId;
  turnNumber: number;
  matchElapsedSec: number;
  players: {
    team1: PlayerSlot | null;
    team2: PlayerSlot | null;
  };
  playerTokens: {
    team1: string | null;
    team2: string | null;
  };
  bodies: DiscBody[];
  xo: XoState | null;
  connect4: Connect4State | null;
  penalty: PenaltyState | null;
  penaltyKeeperChoice: PenaltyZone | null;
  tug: TugState | null;
  battleship: BattleshipInternalState | null;
  castle: CastleState | null;
  race: RaceState | null;
  quizrace: QuizRaceState | null;
  millionaire: MillionaireState | null;
  survival: SurvivalState | null;
  double: DoubleState | null;
  mystery: MysteryState | null;
  clockAnchorMs: number | null;
  timerEndsAt: number | null;
  replayBuffer: DiscBody[][];
  lastReplay: ReplayPayload | null;
  questionsPool: ChooseQuestion[];
  unusedQueue: ChooseQuestion[];
  activeQuestion: ChooseQuestion | null;
  feedback: AnswerFeedback | null;
  goalEvent: GoalCelebration | null;
  winner: TeamId | 'draw' | null;
  timerRemaining: number;
  timerTotal: number;
  lastShot: { team: TeamId; puckId: string; power: number } | null;
  events: MatchEventLog[];
  clients: Set<ConnectedClient>;
  physicsTimer: NodeJS.Timeout | null;
  tickTimer: NodeJS.Timeout | null;
  clockTimer: NodeJS.Timeout | null;
  phaseTimeout: NodeJS.Timeout | null;
  keeperWaitTimeout: NodeJS.Timeout | null;
  simFrameCount: number;
}

const rooms = new Map<string, GameRoom>();
const MAX_REPLAY_FRAMES = 140; // ~2.3 seconds at 60Hz

setInterval(() => {
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    if (room.createdAt < cutoff && room.clients.size === 0) {
      cleanupRoomTimers(room);
      removeRoomChannel(code);
      rooms.delete(code);
    }
  }
}, 15 * 60 * 1000);

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return rooms.has(out) ? generateCode() : out;
}

function generateToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatClockMinute(sec: number): string {
  const mins = Math.max(1, Math.floor(sec / 60) + 1);
  return `${mins}'`;
}

function pushEvent(
  room: GameRoom,
  kind: MatchEventLog['kind'],
  text: string,
  team?: TeamId
) {
  room.events.unshift({
    id: crypto.randomUUID(),
    timestamp: Date.now(),
    kind,
    team,
    text,
  });
  if (room.events.length > 30) {
    room.events.length = 30;
  }
}

function cleanupRoomTimers(room: GameRoom) {
  if (room.physicsTimer) {
    clearTimeout(room.physicsTimer);
    room.physicsTimer = null;
  }
  if (room.phaseTimeout) {
    clearTimeout(room.phaseTimeout);
    room.phaseTimeout = null;
  }
  if (room.keeperWaitTimeout) {
    clearTimeout(room.keeperWaitTimeout);
    room.keeperWaitTimeout = null;
  }
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  if (room.clockTimer) {
    clearInterval(room.clockTimer);
    room.clockTimer = null;
  }
}

function ensureMatchClock(room: GameRoom) {
  // Low-usage design: zero 1-second broadcasts! Clients compute live elapsed seconds locally from clockAnchorMs.
  if (room.clockTimer) {
    clearInterval(room.clockTimer);
    room.clockTimer = null;
  }
  room.clockAnchorMs = room.paused ? null : Date.now() - room.matchElapsedSec * 1000;
}

function snapshotMatchClock(room: GameRoom) {
  if (room.clockAnchorMs && !room.paused && room.phase !== 'LOBBY' && room.phase !== 'FINISHED') {
    room.matchElapsedSec = Math.max(0, Math.floor((Date.now() - room.clockAnchorMs) / 1000));
  }
}

function initGameSpecificState(room: GameRoom) {
  const gt = room.settings.gameType;
  room.xo = gt === 'xo' ? createInitialXoState(1) : null;
  room.connect4 = gt === 'connect4' ? createInitialConnect4State(1) : null;
  room.penalty = gt === 'penalty' ? createInitialPenaltyState() : null;
  room.penaltyKeeperChoice = null;
  room.tug = gt === 'tug' ? createInitialTugState(room.settings.goalsToWin) : null;
  room.battleship = gt === 'battleship' ? createInitialBattleshipState(Boolean(room.settings.vsSystem)) : null;
  room.castle = gt === 'castle' ? createInitialCastleState(room.settings.goalsToWin) : null;
  room.race = gt === 'race' ? createInitialRaceState(room.settings.goalsToWin) : null;
  room.quizrace = gt === 'quizrace' ? createInitialQuizRaceState(room.settings.goalsToWin) : null;
  room.millionaire = gt === 'millionaire' ? createInitialMillionaireState() : null;
  room.survival = gt === 'survival' ? createInitialSurvivalState(room.settings.goalsToWin) : null;
  room.double = gt === 'double' ? createInitialDoubleState(room.settings.goalsToWin) : null;
  room.mystery = gt === 'mystery' ? createInitialMysteryState() : null;
}

function toPublicQuestion(
  q: ChooseQuestion | null,
  revealAnswer: boolean
): PublicQuestion | null {
  if (!q) return null;
  return {
    id: q.id,
    unit: q.unit,
    concept: q.concept,
    lesson: q.lesson,
    questionType: q.questionType || 'choose',
    question: q.question,
    options: q.options,
    image: q.image,
    ...(revealAnswer ? { correctAnswer: q.answer } : {}),
  };
}

function buildPublicState(room: GameRoom, role: ClientRole): PublicRoomState {
  const reveal =
    role === 'teacher' ||
    room.phase === 'ANSWER_FEEDBACK' ||
    room.phase === 'FINISHED';

  const teacherConnected = Array.from(room.clients).some((c) => c.role === 'teacher');
  const spectatorCount = Array.from(room.clients).filter((c) => c.role === 'spectator').length;
  const defendingTeam: TeamId = room.currentTurn === 'team1' ? 'team2' : 'team1';
  const showKeeperPick = role === defendingTeam || role === 'teacher';

  return {
    code: room.code,
    phase: room.phase,
    paused: room.paused,
    settings: room.settings,
    score: { ...room.score },
    currentTurn: room.currentTurn,
    turnNumber: room.turnNumber,
    matchElapsedSec: room.matchElapsedSec,
    clockAnchorMs:
      room.paused || room.phase === 'LOBBY' || room.phase === 'FINISHED'
        ? null
        : room.clockAnchorMs,
    timerEndsAt: room.paused ? null : room.timerEndsAt,
    players: {
      team1: room.players.team1 ? { ...room.players.team1 } : null,
      team2: room.players.team2 ? { ...room.players.team2 } : null,
    },
    teacherConnected,
    spectatorCount,
    bodies: room.bodies,
    xo: room.xo ? { ...room.xo, board: [...room.xo.board] } : null,
    connect4: room.connect4
      ? { ...room.connect4, board: room.connect4.board.map((r) => [...r]) }
      : null,
    penalty: room.penalty
      ? {
          ...room.penalty,
          kicks: [...room.penalty.kicks],
          keeperSelectedZone: showKeeperPick ? room.penaltyKeeperChoice : null,
        }
      : null,
    tug: room.tug ? { ...room.tug } : null,
    battleship: room.battleship ? toPublicBattleship(room.battleship, role) : null,
    castle: room.castle ? { ...room.castle } : null,
    race: room.race ? { ...room.race } : null,
    quizrace: room.quizrace ? { ...room.quizrace, bestStreak: { ...room.quizrace.bestStreak } } : null,
    millionaire: room.millionaire
      ? {
          ...room.millionaire,
          team1Lifelines: { ...room.millionaire.team1Lifelines },
          team2Lifelines: { ...room.millionaire.team2Lifelines },
          hiddenOptions: [...room.millionaire.hiddenOptions],
          audiencePoll: room.millionaire.audiencePoll
            ? room.millionaire.audiencePoll.map((b) => ({ ...b }))
            : null,
          phoneHint: room.millionaire.phoneHint ? { ...room.millionaire.phoneHint } : null,
        }
      : null,
    survival: room.survival ? { ...room.survival } : null,
    double: room.double ? { ...room.double } : null,
    mystery: room.mystery
      ? { ...room.mystery, boxes: room.mystery.boxes.map((b) => ({ ...b })) }
      : null,
    activeQuestion: toPublicQuestion(room.activeQuestion, reveal),
    feedback: room.feedback,
    goalEvent: room.goalEvent,
    winner: room.winner,
    timerRemaining: room.timerRemaining,
    timerTotal: room.timerTotal,
    questionsRemaining: room.unusedQueue.length,
    totalQuestionsPool: room.questionsPool.length,
    lastShot: room.lastShot,
    events: room.events.slice(0, 20),
  };
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastState(room: GameRoom) {
  snapshotMatchClock(room);
  for (const client of room.clients) {
    sendJson(client.ws, {
      type: 'state',
      state: buildPublicState(room, client.role),
      role: client.role,
    });
  }
  // Low-usage ephemeral Supabase Realtime Broadcast ping (zero DB reads/writes!)
  // Note: notifies remote spectators without leaking secret answers, keeper dives, or hidden ships.
  broadcastRoomEvent(room.code, 'state_sync', {
    state: buildPublicState(room, 'spectator'),
  });
}

function broadcastRaw(room: GameRoom, payload: unknown, exclude?: WebSocket) {
  for (const client of room.clients) {
    if (exclude && client.ws === exclude) continue;
    sendJson(client.ws, payload);
  }
  const obj = payload as Record<string, unknown>;
  if (
    obj &&
    (obj.type === 'sfx' || obj.type === 'shot_start' || obj.type === 'replay_data')
  ) {
    broadcastRoomEvent(room.code, obj.type, obj);
  }
}

function otherTeam(team: TeamId): TeamId {
  return team === 'team1' ? 'team2' : 'team1';
}

function teamDisplayName(room: GameRoom, team: TeamId): string {
  const slot = room.players[team];
  if (slot?.name) return slot.name;
  return team === 'team1' ? room.settings.team1Name : room.settings.team2Name;
}

function pickNextQuestion(room: GameRoom): ChooseQuestion {
  if (room.unusedQueue.length === 0) {
    room.unusedQueue = shuffle(room.questionsPool);
  }
  const q = room.unusedQueue.pop()!;
  return {
    ...q,
    options: shuffle(q.options),
  };
}

function startTurnTimer(room: GameRoom, seconds: number, onExpire: () => void) {
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  room.timerTotal = seconds;
  room.timerRemaining = seconds;
  room.timerEndsAt = room.paused ? null : Date.now() + seconds * 1000;

  // Low-usage design: server tracks expiry silently with ZERO 1-second broadcasts!
  // Clients animate countdown smoothly locally using `timerEndsAt`.
  room.tickTimer = setInterval(() => {
    if (room.paused) return;
    room.timerRemaining = Math.max(0, room.timerRemaining - 1);
    if (room.timerRemaining <= 0) {
      if (room.tickTimer) {
        clearInterval(room.tickTimer);
        room.tickTimer = null;
      }
      room.timerEndsAt = null;
      onExpire();
    }
  }, 1000);
}

function isBeakQuizGame(gt: GameType): boolean {
  return (
    gt === 'quizrace' ||
    gt === 'millionaire' ||
    gt === 'survival' ||
    gt === 'double' ||
    gt === 'mystery'
  );
}

function openActiveQuestion(room: GameRoom) {
  if (room.phaseTimeout) {
    clearTimeout(room.phaseTimeout);
    room.phaseTimeout = null;
  }
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  room.feedback = null;
  room.goalEvent = null;
  room.lastReplay = null;
  room.activeQuestion = pickNextQuestion(room);
  room.phase = 'QUESTION';
  room.lastShot = null;

  if (room.settings.gameType === 'millionaire' && room.millionaire) {
    room.millionaire.hiddenOptions = [];
    room.millionaire.audiencePoll = null;
    room.millionaire.phoneHint = null;
    room.millionaire.dipArmed = false;
    room.millionaire.dipWrongOption = null;
  }

  // Reset penalty keeper secret choice at the start of the NEW turn so defender can pick secretly during QUESTION or AIMING
  if (room.settings.gameType === 'penalty' && room.penalty) {
    if (room.keeperWaitTimeout) {
      clearTimeout(room.keeperWaitTimeout);
      room.keeperWaitTimeout = null;
    }
    room.penaltyKeeperChoice = null;
    room.penalty.keeperLocked = false;
    room.penalty.keeperWaitEndsAt = null;
  }

  pushEvent(
    room,
    'info',
    `${teamDisplayName(room, room.currentTurn)} — new question (${room.activeQuestion.lesson})`,
    room.currentTurn
  );

  startTurnTimer(room, room.settings.questionTimeSec, () => {
    if (room.phase !== 'QUESTION' || !room.activeQuestion) return;
    handleAnswerResolution(room, room.currentTurn, null, true);
  });

  broadcastState(room);

  // If playing vs System and it's the System's turn, System plays automatically after a realistic short pause!
  if (room.settings.vsSystem && room.currentTurn === 'team2') {
    scheduleSystemTurn(room);
  }
}

function beginQuestionPhase(room: GameRoom, nextTeam?: TeamId) {
  if (room.phaseTimeout) {
    clearTimeout(room.phaseTimeout);
    room.phaseTimeout = null;
  }
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  if (nextTeam) room.currentTurn = nextTeam;
  room.turnNumber += 1;
  room.feedback = null;
  room.goalEvent = null;
  room.lastReplay = null;
  room.activeQuestion = null;

  // Double or Nothing: choose Risk ×2 or Safe ×1 BEFORE showing the question!
  if (room.settings.gameType === 'double' && room.double) {
    room.double.pendingChoice = true;
    room.double.currentStrategy = null;
    room.phase = 'AIMING';
    pushEvent(
      room,
      'info',
      `${teamDisplayName(room, room.currentTurn)} — choose Risk ×2 or Safe ×1!`,
      room.currentTurn
    );
    startTurnTimer(room, Math.max(10, Math.min(20, room.settings.shotTimeSec)), () => {
      if (room.phase !== 'AIMING' || room.settings.gameType !== 'double' || !room.double) return;
      room.double.pendingChoice = false;
      room.double.currentStrategy = 'safe';
      openActiveQuestion(room);
    });
    broadcastState(room);
    if (room.settings.vsSystem && room.currentTurn === 'team2') {
      room.phaseTimeout = setTimeout(() => {
        room.phaseTimeout = null;
        if (room.paused || room.phase !== 'AIMING' || !room.double) return;
        room.double.pendingChoice = false;
        room.double.currentStrategy = Math.random() < 0.45 ? 'risk' : 'safe';
        pushEvent(
          room,
          'info',
          `${teamDisplayName(room, 'team2')} chose ${room.double.currentStrategy === 'risk' ? 'Risk ×2' : 'Safe ×1'}`,
          'team2'
        );
        openActiveQuestion(room);
      }, 1300);
    }
    return;
  }

  // Mystery Box: pick a closed golden box BEFORE showing the question!
  if (room.settings.gameType === 'mystery' && room.mystery) {
    const closed = room.mystery.boxes.filter((b) => b.status === 'closed');
    if (closed.length === 0) {
      const w: TeamId | 'draw' =
        room.score.team1 > room.score.team2
          ? 'team1'
          : room.score.team2 > room.score.team1
          ? 'team2'
          : 'draw';
      finishMatchState(room, w, w === 'draw' ? 'Mystery Box ended in a tie!' : `${teamDisplayName(room, w)} won Mystery Box!`);
      return;
    }
    room.mystery.currentBoxIndex = null;
    room.phase = 'AIMING';
    pushEvent(
      room,
      'info',
      `${teamDisplayName(room, room.currentTurn)} — pick a mystery box!`,
      room.currentTurn
    );
    startTurnTimer(room, Math.max(10, Math.min(20, room.settings.shotTimeSec)), () => {
      if (room.phase !== 'AIMING' || room.settings.gameType !== 'mystery' || !room.mystery) return;
      const openable = room.mystery.boxes.filter((b) => b.status === 'closed');
      if (openable.length === 0) return;
      const pick = openable[Math.floor(Math.random() * openable.length)];
      pick.status = 'open';
      room.mystery.currentBoxIndex = pick.index;
      openActiveQuestion(room);
    });
    broadcastState(room);
    if (room.settings.vsSystem && room.currentTurn === 'team2') {
      room.phaseTimeout = setTimeout(() => {
        room.phaseTimeout = null;
        if (room.paused || room.phase !== 'AIMING' || !room.mystery) return;
        const openable = room.mystery.boxes.filter((b) => b.status === 'closed');
        if (openable.length === 0) return;
        const pick = openable[Math.floor(Math.random() * openable.length)];
        pick.status = 'open';
        room.mystery.currentBoxIndex = pick.index;
        pushEvent(room, 'info', `${teamDisplayName(room, 'team2')} opened Box #${pick.index + 1}`, 'team2');
        openActiveQuestion(room);
      }, 1300);
    }
    return;
  }

  openActiveQuestion(room);
}

function transitionToNextTurnWithDelay(room: GameRoom, nextTeam: TeamId, delayMs = 1750) {
  if (room.phaseTimeout) {
    clearTimeout(room.phaseTimeout);
    room.phaseTimeout = null;
  }
  broadcastState(room);
  room.phaseTimeout = setTimeout(() => {
    room.phaseTimeout = null;
    if (room.phase === 'FINISHED' || room.phase === 'LOBBY') return;
    beginQuestionPhase(room, nextTeam);
  }, delayMs);
}

function finishMatchState(room: GameRoom, winTeam: TeamId | 'draw', msgText: string) {
  cleanupRoomTimers(room);
  room.phase = 'FINISHED';
  room.winner = winTeam;
  room.goalEvent = null;
  room.timerEndsAt = null;
  pushEvent(room, 'system', msgText, winTeam === 'draw' ? undefined : winTeam);
  broadcastRaw(room, { type: 'sfx', sound: 'whistle' });
  broadcastState(room);
}

function pickSmartXoCell(board: Array<TeamId | null>, cpuTeam: TeamId): number {
  const humanTeam = otherTeam(cpuTeam);
  const empty = board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  if (empty.length === 0) return -1;

  // 1. Take immediate win
  for (const idx of empty) {
    const test = [...board];
    test[idx] = cpuTeam;
    if (checkXoWinner(test).winner === cpuTeam) return idx;
  }
  // 2. Block opponent win
  for (const idx of empty) {
    const test = [...board];
    test[idx] = humanTeam;
    if (checkXoWinner(test).winner === humanTeam) return idx;
  }
  // 3. Center, then corners, then random
  if (board[4] === null) return 4;
  const corners = [0, 2, 6, 8].filter((i) => board[i] === null);
  if (corners.length > 0) return corners[Math.floor(Math.random() * corners.length)];
  return empty[Math.floor(Math.random() * empty.length)];
}

function pickSmartConnect4Col(state: Connect4State, cpuTeam: TeamId): number {
  const humanTeam = otherTeam(cpuTeam);
  const validCols: number[] = [];
  for (let c = 0; c < state.cols; c++) {
    if (state.board[0][c] === null) validCols.push(c);
  }
  if (validCols.length === 0) return -1;

  const tryWin = (col: number, team: TeamId): boolean => {
    const copy = state.board.map((r) => [...r]);
    for (let r = state.rows - 1; r >= 0; r--) {
      if (copy[r][col] === null) {
        copy[r][col] = team;
        return checkConnect4Winner(copy).winner === team;
      }
    }
    return false;
  };

  for (const c of validCols) if (tryWin(c, cpuTeam)) return c;
  for (const c of validCols) if (tryWin(c, humanTeam)) return c;

  const preferred = [3, 2, 4, 1, 5, 0, 6].filter((c) => validCols.includes(c));
  return preferred[Math.floor(Math.random() * Math.min(3, preferred.length))];
}

function scheduleSystemTurn(room: GameRoom) {
  if (room.phaseTimeout) {
    clearTimeout(room.phaseTimeout);
    room.phaseTimeout = null;
  }
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  room.timerEndsAt = null;

  // For the 5 BeAK quiz games, System AI actually answers the question with ~72% accuracy
  if (isBeakQuizGame(room.settings.gameType) && room.activeQuestion) {
    pushEvent(room, 'info', `${teamDisplayName(room, 'team2')} is answering...`, 'team2');
    broadcastState(room);
    room.phaseTimeout = setTimeout(() => {
      room.phaseTimeout = null;
      if (room.paused || room.phase !== 'QUESTION' || room.currentTurn !== 'team2' || !room.activeQuestion) return;
      const q = room.activeQuestion;
      const pickRight = Math.random() < 0.72;
      let chosen = q.answer;
      if (!pickRight) {
        const wrongs = q.options.filter(
          (o) => o.trim().toLowerCase() !== q.answer.trim().toLowerCase()
        );
        if (wrongs.length > 0) {
          chosen = wrongs[Math.floor(Math.random() * wrongs.length)];
        }
      }
      handleAnswerResolution(room, 'team2', chosen, false);
    }, 1550);
    return;
  }

  room.phase = 'AIMING';
  pushEvent(room, 'info', `${teamDisplayName(room, 'team2')} is thinking...`, 'team2');
  broadcastState(room);

  room.phaseTimeout = setTimeout(() => {
    room.phaseTimeout = null;
    if (room.paused || room.phase !== 'AIMING' || room.currentTurn !== 'team2') return;
    executeSystemMove(room);
  }, 1500);
}

function executeSystemMove(room: GameRoom) {
  const cpu: TeamId = 'team2';
  const student: TeamId = 'team1';
  const gt = room.settings.gameType;

  if (gt === 'soccer') {
    const ball = room.bodies.find((b) => b.isBall);
    const cpuPucks = room.bodies.filter((b) => !b.isBall && b.team === cpu);
    if (!ball || cpuPucks.length === 0) {
      beginQuestionPhase(room, student);
      return;
    }
    // Choose closest CPU puck to the ball and shoot toward ball
    let best = cpuPucks[0];
    let bestDist = Infinity;
    for (const p of cpuPucks) {
      const d = Math.hypot(ball.x - p.x, ball.y - p.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    const dx = ball.x - best.x;
    const dy = ball.y - best.y;
    const mag = Math.hypot(dx, dy) || 1;
    const speed = 13 + Math.random() * 5;
    const { vx, vy, power } = clampShotVelocity((dx / mag) * speed, (dy / mag) * speed);
    best.vx = vx;
    best.vy = vy;
    if (room.players.team2) room.players.team2.shotsTaken += 1;
    room.lastShot = { team: cpu, puckId: best.id, power };
    pushEvent(room, 'shot', `${teamDisplayName(room, cpu)} took a shot!`, cpu);
    startPhysicsSimulation(room, cpu, best.id, vx, vy);
    return;
  }

  if (gt === 'xo' && room.xo) {
    const idx = pickSmartXoCell(room.xo.board, cpu);
    if (idx < 0) {
      beginQuestionPhase(room, student);
      return;
    }
    applyXoMove(room, cpu, idx);
    return;
  }

  if (gt === 'connect4' && room.connect4) {
    const col = pickSmartConnect4Col(room.connect4, cpu);
    if (col < 0) {
      beginQuestionPhase(room, student);
      return;
    }
    applyConnect4Move(room, cpu, col);
    return;
  }

  if (gt === 'penalty' && room.penalty) {
    const shotZone = pickRandomPenaltyZone();
    applyPenaltyKick(room, cpu, shotZone);
    return;
  }

  if (gt === 'tug' && room.tug) {
    applyTugPull(room, cpu);
    return;
  }

  if (gt === 'battleship' && room.battleship) {
    const available = room.battleship.attacksByTeam2
      .map((v, i) => (v === null ? i : -1))
      .filter((i) => i >= 0);
    if (available.length === 0) {
      beginQuestionPhase(room, student);
      return;
    }
    const idx = available[Math.floor(Math.random() * available.length)];
    applyBattleshipStrike(room, cpu, idx);
    return;
  }

  if (gt === 'castle' && room.castle) {
    const choice: 'attack' | 'shield' =
      room.castle.team2Hp <= Math.ceil(room.castle.maxHp * 0.45) && room.castle.team2Shield < 2
        ? 'shield'
        : 'attack';
    applyCastleAction(room, cpu, choice);
    return;
  }

  if (gt === 'race' && room.race) {
    applyRaceBoost(room, cpu);
    return;
  }

  beginQuestionPhase(room, student);
}

function applyXoMove(room: GameRoom, actingTeam: TeamId, idx: number) {
  if (!room.xo || !Number.isInteger(idx) || idx < 0 || idx > 8) return;
  if (room.xo.board[idx] !== null) return;
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  room.timerEndsAt = null;
  room.xo.board[idx] = actingTeam;
  room.xo.lastMoveIndex = idx;
  if (room.players[actingTeam]) room.players[actingTeam]!.shotsTaken += 1;

  const mark = actingTeam === 'team1' ? 'X' : 'O';
  const { winner: roundWinner, line } = checkXoWinner(room.xo.board);
  broadcastRaw(room, { type: 'sfx', sound: 'shoot' });

  if (roundWinner === 'team1' || roundWinner === 'team2') {
    room.xo.winningLine = line;
    room.xo.lastRoundWinner = roundWinner;
    room.score[roundWinner] += 1;
    if (room.players[roundWinner]) room.players[roundWinner]!.goals += 1;
    room.goalEvent = {
      scoringTeam: roundWinner,
      ownGoal: false,
      scorerName: teamDisplayName(room, roundWinner),
      minuteLabel: `R${room.xo.roundNumber}`,
      text: `${teamDisplayName(room, roundWinner)} wins round ${room.xo.roundNumber}!`,
      badgeText: 'WIN!',
    };
    room.phase = 'GOAL';
    pushEvent(room, 'goal', `${teamDisplayName(room, roundWinner)} (${mark}) won Round ${room.xo.roundNumber}!`, roundWinner);
    broadcastRaw(room, { type: 'sfx', sound: 'goal' });
    broadcastState(room);

    room.phaseTimeout = setTimeout(() => {
      room.phaseTimeout = null;
      if (room.score[roundWinner] >= room.settings.goalsToWin) {
        finishMatchState(room, roundWinner, `${teamDisplayName(room, roundWinner)} wins XO Duel!`);
        return;
      }
      const nextRound = (room.xo?.roundNumber || 1) + 1;
      room.xo = createInitialXoState(nextRound);
      room.goalEvent = null;
      beginQuestionPhase(room, otherTeam(roundWinner));
    }, 2500);
    return;
  }

  if (roundWinner === 'draw') {
    room.xo.winningLine = null;
    room.xo.lastRoundWinner = 'draw';
    room.goalEvent = {
      scoringTeam: actingTeam,
      ownGoal: false,
      scorerName: 'Draw Round',
      minuteLabel: `R${room.xo.roundNumber}`,
      text: `Round ${room.xo.roundNumber} ended in a draw!`,
      badgeText: 'DRAW',
    };
    room.phase = 'GOAL';
    pushEvent(room, 'system', `Round ${room.xo.roundNumber} ended in a draw — resetting board.`);
    broadcastState(room);

    room.phaseTimeout = setTimeout(() => {
      room.phaseTimeout = null;
      const nextRound = (room.xo?.roundNumber || 1) + 1;
      room.xo = createInitialXoState(nextRound);
      room.goalEvent = null;
      beginQuestionPhase(room, otherTeam(actingTeam));
    }, 2100);
    return;
  }

  pushEvent(room, 'shot', `${teamDisplayName(room, actingTeam)} placed ${mark}.`, actingTeam);
  // Pause 1.75s so the opponent clearly sees the mark placed before the next quiz question appears!
  transitionToNextTurnWithDelay(room, otherTeam(actingTeam), 1750);
}

function applyConnect4Move(room: GameRoom, actingTeam: TeamId, col: number) {
  if (!room.connect4) return;
  const dropped = dropConnect4Disc(room.connect4, col, actingTeam);
  if (!dropped) return;
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  room.timerEndsAt = null;
  if (room.players[actingTeam]) room.players[actingTeam]!.shotsTaken += 1;
  broadcastRaw(room, { type: 'sfx', sound: 'shoot' });

  const { winner: roundWinner, cells } = checkConnect4Winner(room.connect4.board);
  if (roundWinner === 'team1' || roundWinner === 'team2') {
    room.connect4.winningCells = cells;
    room.connect4.lastRoundWinner = roundWinner;
    room.score[roundWinner] += 1;
    if (room.players[roundWinner]) room.players[roundWinner]!.goals += 1;
    room.goalEvent = {
      scoringTeam: roundWinner,
      ownGoal: false,
      scorerName: teamDisplayName(room, roundWinner),
      minuteLabel: `R${room.connect4.roundNumber}`,
      text: `${teamDisplayName(room, roundWinner)} connected 4!`,
      badgeText: 'CONNECT 4!',
    };
    room.phase = 'GOAL';
    broadcastRaw(room, { type: 'sfx', sound: 'goal' });
    broadcastState(room);

    room.phaseTimeout = setTimeout(() => {
      room.phaseTimeout = null;
      if (room.score[roundWinner] >= room.settings.goalsToWin) {
        finishMatchState(room, roundWinner, `${teamDisplayName(room, roundWinner)} wins Connect 4!`);
        return;
      }
      const nextRound = (room.connect4?.roundNumber || 1) + 1;
      room.connect4 = createInitialConnect4State(nextRound);
      room.goalEvent = null;
      beginQuestionPhase(room, otherTeam(roundWinner));
    }, 2400);
    return;
  }
  if (roundWinner === 'draw') {
    room.connect4.lastRoundWinner = 'draw';
    room.goalEvent = {
      scoringTeam: actingTeam,
      ownGoal: false,
      scorerName: 'Draw Round',
      minuteLabel: `R${room.connect4.roundNumber}`,
      text: 'Board full — Draw!',
      badgeText: 'DRAW',
    };
    room.phase = 'GOAL';
    broadcastState(room);
    room.phaseTimeout = setTimeout(() => {
      room.phaseTimeout = null;
      const nextRound = (room.connect4?.roundNumber || 1) + 1;
      room.connect4 = createInitialConnect4State(nextRound);
      room.goalEvent = null;
      beginQuestionPhase(room, otherTeam(actingTeam));
    }, 2000);
    return;
  }
  transitionToNextTurnWithDelay(room, otherTeam(actingTeam), 1700);
}

function applyPenaltyKick(room: GameRoom, actingTeam: TeamId, shotZone: PenaltyZone) {
  if (!room.penalty) return;
  const defenderTeam = otherTeam(actingTeam);
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  room.timerEndsAt = null;
  const keeperZone = room.penaltyKeeperChoice || pickRandomPenaltyZone();
  const scored = shotZone !== keeperZone;
  if (room.keeperWaitTimeout) {
    clearTimeout(room.keeperWaitTimeout);
    room.keeperWaitTimeout = null;
  }
  room.penaltyKeeperChoice = null;
  room.penalty.keeperLocked = false;
  room.penalty.keeperWaitEndsAt = null;
  room.penalty.lastKick = { shooter: actingTeam, shotZone, keeperZone, scored };
  room.penalty.kicks.push({ team: actingTeam, shotZone, keeperZone, scored });
  if (room.players[actingTeam]) room.players[actingTeam]!.shotsTaken += 1;

  if (scored) {
    room.score[actingTeam] += 1;
    if (room.players[actingTeam]) room.players[actingTeam]!.goals += 1;
    broadcastRaw(room, { type: 'sfx', sound: 'goal' });
  } else {
    broadcastRaw(room, { type: 'sfx', sound: 'wrong' });
  }

  room.goalEvent = {
    scoringTeam: scored ? actingTeam : defenderTeam,
    ownGoal: false,
    scorerName: scored ? teamDisplayName(room, actingTeam) : teamDisplayName(room, defenderTeam),
    minuteLabel: `K${room.penalty.kicks.length}`,
    text: scored ? 'GOAL!' : 'SAVED!',
    badgeText: scored ? 'GOAL!' : 'SAVED!',
  };
  room.phase = 'GOAL';
  pushEvent(
    room,
    scored ? 'goal' : 'info',
    scored
      ? `${teamDisplayName(room, actingTeam)} scored a penalty!`
      : `${teamDisplayName(room, defenderTeam)} saved the penalty!`,
    actingTeam
  );
  broadcastState(room);

  room.phaseTimeout = setTimeout(() => {
    room.phaseTimeout = null;
    if (room.phase === 'FINISHED' || room.phase === 'LOBBY') return;
    // Play cinematic slow-motion replay for BOTH Goal and Save!
    room.phase = 'REPLAY';
    broadcastRaw(room, { type: 'sfx', sound: 'replay' });
    broadcastState(room);

    room.phaseTimeout = setTimeout(() => {
      room.phaseTimeout = null;
      if (room.phase === 'FINISHED' || room.phase === 'LOBBY') return;
      if (room.score[actingTeam] >= room.settings.goalsToWin) {
        finishMatchState(room, actingTeam, `${teamDisplayName(room, actingTeam)} wins the shootout!`);
        return;
      }
      room.goalEvent = null;
      beginQuestionPhase(room, defenderTeam);
    }, 3400);
  }, 2200);
}

function applyTugPull(room: GameRoom, actingTeam: TeamId) {
  if (!room.tug) return;
  const defenderTeam = otherTeam(actingTeam);
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  room.timerEndsAt = null;
  const delta = actingTeam === 'team1' ? -1 : 1;
  room.tug.position = Math.max(-room.tug.target, Math.min(room.tug.target, room.tug.position + delta));
  room.tug.lastPullTeam = actingTeam;
  room.tug.pullCount += 1;
  if (room.players[actingTeam]) room.players[actingTeam]!.shotsTaken += 1;
  room.score.team1 = Math.max(0, -room.tug.position);
  room.score.team2 = Math.max(0, room.tug.position);
  broadcastRaw(room, { type: 'sfx', sound: 'shoot' });
  pushEvent(room, 'shot', `${teamDisplayName(room, actingTeam)} pulled the rope!`, actingTeam);

  if (Math.abs(room.tug.position) >= room.tug.target) {
    const winTeam: TeamId = room.tug.position < 0 ? 'team1' : 'team2';
    finishMatchState(room, winTeam, `${teamDisplayName(room, winTeam)} won Tug of War!`);
    return;
  }
  transitionToNextTurnWithDelay(room, defenderTeam, 1650);
}

function applyBattleshipStrike(room: GameRoom, actingTeam: TeamId, idx: number) {
  if (!room.battleship) return;
  const defenderTeam = otherTeam(actingTeam);
  const attacks =
    actingTeam === 'team1' ? room.battleship.attacksByTeam1 : room.battleship.attacksByTeam2;
  const enemyShips =
    actingTeam === 'team1' ? room.battleship.team2Ships : room.battleship.team1Ships;
  if (!Number.isInteger(idx) || idx < 0 || idx >= attacks.length || attacks[idx] !== null) return;

  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  room.timerEndsAt = null;
  const isHit = enemyShips.includes(idx);
  attacks[idx] = isHit ? 'hit' : 'miss';
  const enemyShipObjs =
    actingTeam === 'team1' ? room.battleship.team2ShipObjects : room.battleship.team1ShipObjects;
  const hitShip = isHit ? enemyShipObjs.find((s) => s.cells.includes(idx)) || null : null;
  const sunkNow = Boolean(hitShip && hitShip.cells.every((c) => attacks[c] === 'hit'));
  room.battleship.lastStrike = {
    attacker: actingTeam,
    cellIndex: idx,
    result: isHit ? 'hit' : 'miss',
    sunkShipId: sunkNow && hitShip ? hitShip.id : null,
  };
  if (room.players[actingTeam]) room.players[actingTeam]!.shotsTaken += 1;

  if (isHit) {
    room.score[actingTeam] += 1;
    if (room.players[actingTeam]) room.players[actingTeam]!.goals += 1;
    broadcastRaw(room, { type: 'sfx', sound: 'goal' });
    pushEvent(
      room,
      'goal',
      sunkNow
        ? `${teamDisplayName(room, actingTeam)} SUNK an enemy warship!`
        : `${teamDisplayName(room, actingTeam)} HIT an enemy ship!`,
      actingTeam
    );
  } else {
    broadcastRaw(room, { type: 'sfx', sound: 'shoot' });
    pushEvent(room, 'info', `${teamDisplayName(room, actingTeam)} missed.`, actingTeam);
  }

  room.goalEvent = {
    scoringTeam: actingTeam,
    ownGoal: false,
    scorerName: teamDisplayName(room, actingTeam),
    minuteLabel: sunkNow ? 'SUNK' : isHit ? 'HIT' : 'MISS',
    text: sunkNow ? 'Ship Sunk!' : isHit ? 'Direct Hit!' : 'Splash!',
    badgeText: sunkNow ? 'SUNK!' : isHit ? 'HIT!' : 'MISS',
  };
  room.phase = 'GOAL';
  broadcastState(room);

  room.phaseTimeout = setTimeout(() => {
    room.phaseTimeout = null;
    // Battleship ends ONLY after every single cell of all enemy ships is destroyed!
    const targetHits = enemyShips.length;
    if (room.score[actingTeam] >= targetHits) {
      finishMatchState(room, actingTeam, `${teamDisplayName(room, actingTeam)} sunk the entire fleet!`);
      return;
    }
    room.goalEvent = null;
    if (isHit) {
      // Classic Battleship streak rule: on HIT, keep striking immediately WITHOUT a new question until a MISS!
      pushEvent(
        room,
        'info',
        `${teamDisplayName(room, actingTeam)} scored a HIT — bonus strike unlocked!`,
        actingTeam
      );
      beginAimingPhase(room);
      if (room.settings.vsSystem && actingTeam === 'team2') {
        room.phaseTimeout = setTimeout(() => {
          room.phaseTimeout = null;
          if (room.phase === 'AIMING' && room.currentTurn === 'team2') {
            executeSystemMove(room);
          }
        }, 1250);
      }
      return;
    }
    beginQuestionPhase(room, defenderTeam);
  }, 1600);
}

function applyCastleAction(room: GameRoom, actingTeam: TeamId, choice: 'attack' | 'shield') {
  if (!room.castle) return;
  const defenderTeam = otherTeam(actingTeam);
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  room.timerEndsAt = null;
  if (room.players[actingTeam]) room.players[actingTeam]!.shotsTaken += 1;

  let damageDealt = 0;
  let blocked = 0;
  let healed = 0;

  if (choice === 'attack') {
    const base = 2;
    if (actingTeam === 'team1') {
      blocked = Math.min(room.castle.team2Shield, base);
      room.castle.team2Shield -= blocked;
      damageDealt = base - blocked;
      room.castle.team2Hp = Math.max(0, room.castle.team2Hp - damageDealt);
    } else {
      blocked = Math.min(room.castle.team1Shield, base);
      room.castle.team1Shield -= blocked;
      damageDealt = base - blocked;
      room.castle.team1Hp = Math.max(0, room.castle.team1Hp - damageDealt);
    }
    broadcastRaw(room, { type: 'sfx', sound: 'goal' });
    pushEvent(room, 'goal', `${teamDisplayName(room, actingTeam)} fired cannons (${damageDealt} DMG)!`, actingTeam);
  } else {
    if (actingTeam === 'team1') {
      room.castle.team1Shield = Math.min(3, room.castle.team1Shield + 1);
      const before = room.castle.team1Hp;
      room.castle.team1Hp = Math.min(room.castle.maxHp, room.castle.team1Hp + 1);
      healed = room.castle.team1Hp - before;
    } else {
      room.castle.team2Shield = Math.min(3, room.castle.team2Shield + 1);
      const before = room.castle.team2Hp;
      room.castle.team2Hp = Math.min(room.castle.maxHp, room.castle.team2Hp + 1);
      healed = room.castle.team2Hp - before;
    }
    broadcastRaw(room, { type: 'sfx', sound: 'correct' });
    pushEvent(room, 'shot', `${teamDisplayName(room, actingTeam)} raised shields!`, actingTeam);
  }

  room.castle.lastAction = { team: actingTeam, choice, damageDealt, blocked, healed };
  room.score.team1 = room.castle.maxHp - room.castle.team2Hp;
  room.score.team2 = room.castle.maxHp - room.castle.team1Hp;

  if (room.castle.team1Hp <= 0 || room.castle.team2Hp <= 0) {
    const winTeam: TeamId = room.castle.team2Hp <= 0 ? 'team1' : 'team2';
    room.phase = 'SIMULATING';
    broadcastState(room);
    if (room.phaseTimeout) clearTimeout(room.phaseTimeout);
    room.phaseTimeout = setTimeout(() => {
      room.phaseTimeout = null;
      finishMatchState(room, winTeam, `${teamDisplayName(room, winTeam)} destroyed the enemy fortress!`);
    }, 1900);
    return;
  }
  transitionToNextTurnWithDelay(room, defenderTeam, 2000);
}

function applyRaceBoost(room: GameRoom, actingTeam: TeamId) {
  if (!room.race) return;
  const defenderTeam = otherTeam(actingTeam);
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  room.timerEndsAt = null;
  const steps = rollNitroSteps();
  if (room.players[actingTeam]) room.players[actingTeam]!.shotsTaken += 1;
  if (actingTeam === 'team1') {
    room.race.team1Pos = Math.min(room.race.trackLength, room.race.team1Pos + steps);
    room.score.team1 = room.race.team1Pos;
  } else {
    room.race.team2Pos = Math.min(room.race.trackLength, room.race.team2Pos + steps);
    room.score.team2 = room.race.team2Pos;
  }
  room.race.lastBoost = { team: actingTeam, steps, isNitro: steps === 3 };
  broadcastRaw(room, { type: 'sfx', sound: steps === 3 ? 'goal' : 'shoot' });
  pushEvent(
    room,
    steps === 3 ? 'goal' : 'shot',
    `${teamDisplayName(room, actingTeam)} boosted +${steps}${steps === 3 ? ' NITRO!' : ''}`,
    actingTeam
  );

  if (room.race.team1Pos >= room.race.trackLength || room.race.team2Pos >= room.race.trackLength) {
    const winTeam: TeamId = room.race.team1Pos >= room.race.trackLength ? 'team1' : 'team2';
    finishMatchState(room, winTeam, `${teamDisplayName(room, winTeam)} crossed the finish line!`);
    return;
  }
  transitionToNextTurnWithDelay(room, defenderTeam, 1700);
}

function beginAimingPhase(room: GameRoom) {
  if (room.phaseTimeout) {
    clearTimeout(room.phaseTimeout);
    room.phaseTimeout = null;
  }
  if (room.keeperWaitTimeout) {
    clearTimeout(room.keeperWaitTimeout);
    room.keeperWaitTimeout = null;
  }
  room.phase = 'AIMING';
  room.feedback = null;

  // Give a human goalkeeper a guaranteed 6-second lock-in window if they haven't picked yet!
  const defenderTeam = otherTeam(room.currentTurn);
  const hasHumanDefender =
    !(room.settings.vsSystem && defenderTeam === 'team2') &&
    Boolean(room.players[defenderTeam]);
  let extraWaitSec = 0;

  if (
    room.settings.gameType === 'penalty' &&
    room.penalty &&
    hasHumanDefender &&
    !room.penalty.keeperLocked
  ) {
    const KEEPER_WINDOW_MS = 6000;
    extraWaitSec = 6;
    room.penalty.keeperWaitEndsAt = Date.now() + KEEPER_WINDOW_MS;
    pushEvent(
      room,
      'info',
      `${teamDisplayName(room, defenderTeam)} — 6s to pick dive corner!`,
      defenderTeam
    );
    room.keeperWaitTimeout = setTimeout(() => {
      room.keeperWaitTimeout = null;
      if (room.penalty && room.phase === 'AIMING') {
        room.penalty.keeperWaitEndsAt = null;
        broadcastState(room);
      }
    }, KEEPER_WINDOW_MS);
  } else if (room.penalty) {
    room.penalty.keeperWaitEndsAt = null;
  }

  // Preserve keeper's secret choice made during QUESTION so they aren't wiped right as the striker unlocks their shot!
  startTurnTimer(room, room.settings.shotTimeSec + extraWaitSec, () => {
    if (room.phase !== 'AIMING') return;
    pushEvent(
      room,
      'timeout',
      `${teamDisplayName(room, room.currentTurn)} action timer expired — turn switches`,
      room.currentTurn
    );
    broadcastRaw(room, { type: 'aim_preview', preview: null });
    beginQuestionPhase(room, otherTeam(room.currentTurn));
  });

  broadcastState(room);
}

function handleAnswerResolution(
  room: GameRoom,
  team: TeamId,
  selectedOption: string | null,
  timedOut: boolean
) {
  if (!room.activeQuestion) return;

  const q = room.activeQuestion;
  const isCorrect =
    !timedOut &&
    selectedOption !== null &&
    selectedOption.trim().toLowerCase() === q.answer.trim().toLowerCase();

  // Millionaire "2nd Try / Double Dip" absorbs the first wrong answer and keeps QUESTION live
  if (
    room.settings.gameType === 'millionaire' &&
    room.millionaire &&
    room.millionaire.dipArmed &&
    !isCorrect &&
    !timedOut &&
    selectedOption
  ) {
    room.millionaire.dipArmed = false;
    room.millionaire.dipWrongOption = selectedOption;
    pushEvent(
      room,
      'wrong',
      `${teamDisplayName(room, team)} missed — 2nd Try active!`,
      team
    );
    broadcastRaw(room, { type: 'sfx', sound: 'wrong' });
    broadcastState(room);
    return;
  }

  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }

  const slot = room.players[team];
  if (slot) {
    if (isCorrect) slot.correctCount += 1;
    else slot.wrongCount += 1;
  }

  room.feedback = {
    team,
    selectedOption,
    correctAnswer: q.answer,
    isCorrect,
    timedOut,
    questionText: q.question,
  };
  room.phase = 'ANSWER_FEEDBACK';

  const gt = room.settings.gameType;

  // Immediate scoring & state update for BeAK quiz games
  if (gt === 'quizrace' && room.quizrace) {
    if (isCorrect) {
      room.score[team] += 1;
      const nextStreak =
        (team === 'team1' ? room.quizrace.team1Streak : room.quizrace.team2Streak) + 1;
      if (team === 'team1') {
        room.quizrace.team1Streak = nextStreak;
        room.quizrace.bestStreak.team1 = Math.max(room.quizrace.bestStreak.team1, nextStreak);
      } else {
        room.quizrace.team2Streak = nextStreak;
        room.quizrace.bestStreak.team2 = Math.max(room.quizrace.bestStreak.team2, nextStreak);
      }
      room.quizrace.lastPoint = { team, isCorrect: true, streak: nextStreak };
    } else {
      if (team === 'team1') room.quizrace.team1Streak = 0;
      else room.quizrace.team2Streak = 0;
      room.quizrace.lastPoint = { team, isCorrect: false, streak: 0 };
    }
  } else if (gt === 'millionaire' && room.millionaire) {
    const m = room.millionaire;
    const prevLevel = team === 'team1' ? m.team1Level : m.team2Level;
    if (isCorrect) {
      const nextLevel = Math.min(m.ladder.length, prevLevel + 1);
      const prize = m.ladder[nextLevel - 1] || 0;
      if (team === 'team1') {
        m.team1Level = nextLevel;
        m.team1Prize = prize;
      } else {
        m.team2Level = nextLevel;
        m.team2Prize = prize;
      }
      room.score[team] = prize;
      m.lastOutcome = { team, isCorrect: true, prize, fellToSafe: false };
    } else {
      const safePrize = getMillionaireSafePrize(prevLevel);
      if (team === 'team1') {
        m.team1Prize = safePrize;
        m.team1Eliminated = true;
      } else {
        m.team2Prize = safePrize;
        m.team2Eliminated = true;
      }
      room.score[team] = safePrize;
      m.lastOutcome = { team, isCorrect: false, prize: safePrize, fellToSafe: true };
    }
  } else if (gt === 'survival' && room.survival) {
    const s = room.survival;
    s.roundNumber += 1;
    if (isCorrect) {
      room.score[team] += 1;
      const lives = team === 'team1' ? s.team1Lives : s.team2Lives;
      s.lastHit = { team, survived: true, livesLeft: lives };
    } else {
      const nextLives = Math.max(0, (team === 'team1' ? s.team1Lives : s.team2Lives) - 1);
      if (team === 'team1') {
        s.team1Lives = nextLives;
        if (nextLives === 0) s.team1Eliminated = true;
      } else {
        s.team2Lives = nextLives;
        if (nextLives === 0) s.team2Eliminated = true;
      }
      s.lastHit = { team, survived: false, livesLeft: nextLives };
    }
  } else if (gt === 'double' && room.double) {
    const strategy: DoubleStrategy = room.double.currentStrategy || 'safe';
    let delta = 0;
    if (strategy === 'risk') {
      delta = isCorrect ? DOUBLE_RISK_WIN : -DOUBLE_RISK_LOSS;
    } else {
      delta = isCorrect ? DOUBLE_SAFE_WIN : 0;
    }
    room.score[team] = Math.max(0, room.score[team] + delta);
    room.double.lastResult = { team, strategy, isCorrect, delta };
  } else if (gt === 'mystery' && room.mystery) {
    const idx = room.mystery.currentBoxIndex;
    if (idx !== null && room.mystery.boxes[idx]) {
      room.mystery.boxes[idx] = {
        index: idx,
        status: 'revealed',
        owner: team,
        ownerName: teamDisplayName(room, team),
        isCorrect,
      };
      room.mystery.lastReveal = { index: idx, team, isCorrect };
    }
    if (isCorrect) room.score[team] += 1;
    room.mystery.currentBoxIndex = null;
  }

  if (isCorrect) {
    const unlockedVerb = GAME_META[room.settings.gameType]?.actionVerbEn || 'move unlocked!';
    pushEvent(room, 'correct', `${teamDisplayName(room, team)} answered correctly — ${unlockedVerb}`, team);
    broadcastRaw(room, { type: 'sfx', sound: 'correct' });
  } else if (timedOut) {
    pushEvent(room, 'timeout', `${teamDisplayName(room, team)} timed out — turn switched`, team);
    broadcastRaw(room, { type: 'sfx', sound: 'wrong' });
  } else {
    pushEvent(room, 'wrong', `${teamDisplayName(room, team)} answered wrong — turn switched`, team);
    broadcastRaw(room, { type: 'sfx', sound: 'wrong' });
  }

  broadcastState(room);

  room.phaseTimeout = setTimeout(() => {
    room.phaseTimeout = null;
    if (room.phase !== 'ANSWER_FEEDBACK') return;

    // BeAK quiz game transitions (no AIMING board step after question)
    if (gt === 'quizrace' && room.quizrace) {
      if (room.score[team] >= room.quizrace.targetScore) {
        finishMatchState(room, team, `${teamDisplayName(room, team)} won Quiz Race!`);
        return;
      }
      beginQuestionPhase(room, otherTeam(team));
      return;
    }

    if (gt === 'millionaire' && room.millionaire) {
      const m = room.millionaire;
      if (isCorrect) {
        if (m.team1Level >= m.ladder.length) {
          m.wonMillion = true;
          finishMatchState(room, 'team1', `${teamDisplayName(room, 'team1')} won ${formatPrize(1000000)}!`);
          return;
        }
        // Solo contestant stays on team1 for the next question!
        beginQuestionPhase(room, 'team1');
        return;
      }
      // Wrong answer or timeout ends solo run at the guaranteed safe haven!
      finishMatchState(
        room,
        'team1',
        `${teamDisplayName(room, 'team1')} leaves with ${formatPrize(m.team1Prize)}.`
      );
      return;
    }

    if (gt === 'survival' && room.survival) {
      if (room.survival.team1Eliminated || room.survival.team2Eliminated) {
        const survivor: TeamId = room.survival.team1Eliminated ? 'team2' : 'team1';
        finishMatchState(room, survivor, `${teamDisplayName(room, survivor)} survived and won!`);
        return;
      }
      beginQuestionPhase(room, otherTeam(team));
      return;
    }

    if (gt === 'double' && room.double) {
      if (room.score[team] >= room.double.targetScore) {
        finishMatchState(room, team, `${teamDisplayName(room, team)} won Double or Nothing!`);
        return;
      }
      beginQuestionPhase(room, otherTeam(team));
      return;
    }

    if (gt === 'mystery' && room.mystery) {
      const remaining = room.mystery.boxes.filter((b) => b.status === 'closed').length;
      if (remaining === 0) {
        const w: TeamId | 'draw' =
          room.score.team1 > room.score.team2
            ? 'team1'
            : room.score.team2 > room.score.team1
            ? 'team2'
            : 'draw';
        finishMatchState(
          room,
          w,
          w === 'draw'
            ? 'All boxes opened — it is a tie!'
            : `${teamDisplayName(room, w)} won Mystery Box!`
        );
        return;
      }
      beginQuestionPhase(room, otherTeam(team));
      return;
    }

    // Standard arena games
    if (isCorrect) {
      beginAimingPhase(room);
    } else {
      beginQuestionPhase(room, otherTeam(team));
    }
  }, isCorrect ? 1450 : 2200);
}

/** Drift-compensated 60Hz authoritative physics loop + instant client dead-reckoning launch */
function startPhysicsSimulation(room: GameRoom, shootingTeam: TeamId, shotPuckId: string, shotVx: number, shotVy: number) {
  if (room.physicsTimer) {
    clearTimeout(room.physicsTimer);
    room.physicsTimer = null;
  }
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }

  room.phase = 'SIMULATING';
  room.simFrameCount = 0;
  room.replayBuffer = [cloneBodies(room.bodies)];

  broadcastRaw(room, { type: 'aim_preview', preview: null });
  broadcastRaw(room, { type: 'sfx', sound: 'shoot' });
  // Emit shot_start with initial bodies so ALL clients run silky 60/120fps local physics prediction from frame 0!
  broadcastState(room);
  broadcastRaw(room, {
    type: 'shot_start',
    puckId: shotPuckId,
    vx: shotVx,
    vy: shotVy,
    bodies: room.bodies,
  });

  const STEP_MS = 1000 / 60;
  const MAX_SIM_FRAMES = 60 * 10;
  let nextTickAt = Date.now() + STEP_MS;
  let goalPostRollFrames = -1;
  let pendingScoredTeam: TeamId | null = null;

  const loop = () => {
    if (room.phase !== 'SIMULATING') return;
    if (room.paused) {
      nextTickAt = Date.now() + STEP_MS;
      room.physicsTimer = setTimeout(loop, STEP_MS);
      return;
    }

    room.simFrameCount += 1;
    const result = stepPhysics(room.bodies);

    // Record frame into replay ring buffer
    room.replayBuffer.push(cloneBodies(room.bodies));
    if (room.replayBuffer.length > MAX_REPLAY_FRAMES) {
      room.replayBuffer.shift();
    }

    // Ultra-low-usage Realtime: deterministic local physics runs on ALL clients from the single `shot_start` event!
    // Only send a single settle reconciliation frame when bodies stop or score (zero 20Hz spam!).
    if (!result.moving || result.scored) {
      broadcastRaw(room, {
        type: 'bodies',
        seq: room.simFrameCount,
        bodies: room.bodies,
      });
    }

    // Trigger goal detection, then capture 22 extra frames of the ball hitting the net for cinematic replay!
    if (result.scored && goalPostRollFrames < 0) {
      pendingScoredTeam = result.scored;
      goalPostRollFrames = 24;
    }

    if (goalPostRollFrames > 0) {
      goalPostRollFrames -= 1;
      if (goalPostRollFrames === 0 && pendingScoredTeam) {
        room.physicsTimer = null;
        handleGoalScored(room, pendingScoredTeam, shootingTeam);
        return;
      }
    } else if (!result.moving || room.simFrameCount >= MAX_SIM_FRAMES) {
      room.physicsTimer = null;
      for (const b of room.bodies) {
        b.vx = 0;
        b.vy = 0;
      }
      broadcastRaw(room, { type: 'bodies', seq: room.simFrameCount, bodies: room.bodies });
      beginQuestionPhase(room, otherTeam(shootingTeam));
      return;
    }

    nextTickAt += STEP_MS;
    const delay = Math.max(0, nextTickAt - Date.now());
    room.physicsTimer = setTimeout(loop, delay);
  };

  room.physicsTimer = setTimeout(loop, STEP_MS);
}

function advanceAfterGoalOrReplay(room: GameRoom, scoringTeam: TeamId) {
  if (room.phaseTimeout) {
    clearTimeout(room.phaseTimeout);
    room.phaseTimeout = null;
  }
  if (room.score[scoringTeam] >= room.settings.goalsToWin) {
    const scorerName = teamDisplayName(room, scoringTeam);
    room.phase = 'FINISHED';
    room.winner = scoringTeam;
    room.goalEvent = null;
    room.lastReplay = null;
    pushEvent(
      room,
      'system',
      `Full Time! ${scorerName} wins (${room.score.team1} - ${room.score.team2})`,
      scoringTeam
    );
    broadcastRaw(room, { type: 'sfx', sound: 'whistle' });
    broadcastState(room);
    return;
  }

  room.bodies = createInitialBodies();
  room.lastReplay = null;
  beginQuestionPhase(room, otherTeam(scoringTeam));
}

function handleGoalScored(room: GameRoom, scoringTeam: TeamId, shootingTeam: TeamId) {
  room.score[scoringTeam] += 1;
  const ownGoal = scoringTeam !== shootingTeam;
  const scorerName = teamDisplayName(room, scoringTeam);
  const minuteLabel = formatClockMinute(room.matchElapsedSec);

  const scorerSlot = room.players[scoringTeam];
  if (scorerSlot && !ownGoal) {
    scorerSlot.goals += 1;
  }

  room.goalEvent = {
    scoringTeam,
    ownGoal,
    scorerName,
    minuteLabel,
    text: ownGoal ? `Own Goal for ${scorerName}!` : `${scorerName} scores!`,
  };
  room.phase = 'GOAL';

  // Save crisp replay slice (last ~105 frames leading straight into goal net!)
  const sliceStart = Math.max(0, room.replayBuffer.length - 108);
  const frames = room.replayBuffer.slice(sliceStart);
  room.lastReplay = {
    scoringTeam,
    scorerName,
    ownGoal,
    frames,
  };

  pushEvent(
    room,
    'goal',
    ownGoal
      ? `${minuteLabel} Own Goal! (${room.score.team1} - ${room.score.team2})`
      : `${minuteLabel} GOAL! ${scorerName} (${room.score.team1} - ${room.score.team2})`,
    scoringTeam
  );

  broadcastRaw(room, { type: 'sfx', sound: 'goal' });
  broadcastState(room);

  // Transition after initial 1.6s explosion straight into Cinematic Slow-Mo Goal Replay!
  room.phaseTimeout = setTimeout(() => {
    if (room.phase !== 'GOAL') return;
    if (room.lastReplay && room.lastReplay.frames.length >= 16) {
      room.phase = 'REPLAY';
      broadcastRaw(room, { type: 'sfx', sound: 'replay' });
      broadcastRaw(room, { type: 'replay_data', replay: room.lastReplay });
      broadcastState(room);

      // Slow-mo duration = frames * (1000/60) / 0.45 capped cleanly between 2.8s and 4.4s
      const replayMs = Math.min(4400, Math.max(2800, Math.round((room.lastReplay.frames.length * 1000) / (60 * 0.45))));
      room.phaseTimeout = setTimeout(() => {
        if (room.phase !== 'REPLAY') return;
        advanceAfterGoalOrReplay(room, scoringTeam);
      }, replayMs);
    } else {
      advanceAfterGoalOrReplay(room, scoringTeam);
    }
  }, 1650);
}

function resetMatchState(room: GameRoom) {
  cleanupRoomTimers(room);
  room.score = { team1: 0, team2: 0 };
  room.bodies = createInitialBodies();
  initGameSpecificState(room);
  room.replayBuffer = [];
  room.lastReplay = null;
  room.turnNumber = 0;
  room.matchElapsedSec = 0;
  room.clockAnchorMs = null;
  room.timerEndsAt = null;
  room.currentTurn = 'team1';
  room.winner = null;
  room.feedback = null;
  room.goalEvent = null;
  room.activeQuestion = null;
  room.paused = false;
  room.lastShot = null;
  room.unusedQueue = shuffle(room.questionsPool);
  if (room.players.team1) {
    room.players.team1.correctCount = 0;
    room.players.team1.wrongCount = 0;
    room.players.team1.shotsTaken = 0;
    room.players.team1.goals = 0;
  }
  if (room.players.team2) {
    room.players.team2.correctCount = 0;
    room.players.team2.wrongCount = 0;
    room.players.team2.shotsTaken = 0;
    room.players.team2.goals = 0;
  }
  ensureMatchClock(room);
}

// ---------------------------------------------------------------------------
// Express App + Auth + Admin + Bank + Room API Routes
// ---------------------------------------------------------------------------

const app = express();
app.use(express.json({ limit: '15mb' }));

// Security headers & optional ALLOWED_ORIGINS domain lock (protects backend API from unauthorized clones)
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const origin = String(req.headers.origin || '').trim().toLowerCase();
  if (origin && ALLOWED_ORIGINS.length > 0) {
    if (ALLOWED_ORIGINS.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    } else if (req.path.startsWith('/api/')) {
      res.status(403).json({ error: 'Origin not allowed.' });
      return;
    }
  }
  next();
});

// --- Public Game Covers (Admin-controlled Cloudinary URLs) ---
app.get('/api/games/covers', (_req, res) => {
  const cfg = getGameCoversConfig();
  res.json({ covers: cfg.covers });
});

app.get('/api/admin/covers', requireAdmin, (_req, res) => {
  res.json(getGameCoversConfig());
});

app.put('/api/admin/covers', requireAdmin, (req, res) => {
  try {
    const updated = updateGameCoversConfig(req.body || {});
    res.json(updated);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to save covers.',
    });
  }
});

// --- Realtime Config (public/browser-safe anon key ONLY — never exposes secret/service keys) ---
app.get('/api/realtime/config', (_req, res) => {
  res.json(getRealtimeClientConfig());
});

// --- Auth ---
app.get('/api/auth/status', (_req, res) => {
  res.json(isAdminConfigured());
});

app.post('/api/auth/setup-admin', (req, res) => {
  try {
    const { username, password, displayName } = (req.body || {}) as {
      username?: string;
      password?: string;
      displayName?: string;
    };
    const user = setupInitialAdmin(username || '', password || '', displayName);
    const token = issueSessionToken(user);
    res.json({ token, user });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to create admin account.',
    });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = (req.body || {}) as {
    username?: string;
    password?: string;
  };
  const user = authenticateUser(username || '', password || '');
  if (!user) {
    res.status(401).json({ error: 'Invalid username or password.' });
    return;
  }
  const token = issueSessionToken(user);
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', (_req, res) => {
  res.json({ ok: true });
});

// --- Admin Console (Strictly Admin Only) ---
app.get('/api/admin/teachers', requireAdmin, (_req, res) => {
  res.json({ teachers: listTeachers() });
});

app.post('/api/admin/teachers', requireAdmin, (req, res) => {
  try {
    const record = createTeacherAccount(req.body || {});
    res.json({ teacher: record });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to create teacher.',
    });
  }
});

app.patch('/api/admin/teachers/:id', requireAdmin, (req, res) => {
  try {
    const record = updateTeacherAccount(String(req.params.id), req.body || {});
    res.json({ teacher: record });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to update teacher.',
    });
  }
});

app.delete('/api/admin/teachers/:id', requireAdmin, (req, res) => {
  const ok = deleteTeacherAccount(String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Teacher account not found.' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/admin/overrides', requireAdmin, (_req, res) => {
  res.json({ overrides: getAllOverrideSummaries() });
});

app.post('/api/admin/overrides/restore', requireAdmin, (req, res) => {
  const grade = String(req.body?.grade || '') as GradeId;
  if (!GRADE_LIST.some((g) => g.id === grade)) {
    res.status(400).json({ error: 'Invalid grade.' });
    return;
  }
  restoreAllOverridesForGrade(grade);
  res.json({ ok: true, overrides: getAllOverrideSummaries() });
});

// Admin Grade Content Control (full view including hidden lessons & questions)
app.get('/api/admin/bank/:grade', requireAdmin, async (req, res) => {
  try {
    const grade = String(req.params.grade) as GradeId;
    if (!GRADE_LIST.some((g) => g.id === grade)) {
      res.status(400).json({ error: 'Invalid grade.' });
      return;
    }
    const forceRefresh = req.query.refresh === '1';
    const bank = await getGradeBank(grade, forceRefresh, { includeHidden: true });
    res.json({ summary: bank.summary });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to load grade content.',
    });
  }
});

app.get('/api/admin/bank/:grade/questions', requireAdmin, async (req, res) => {
  try {
    const grade = String(req.params.grade) as GradeId;
    if (!GRADE_LIST.some((g) => g.id === grade)) {
      res.status(400).json({ error: 'Invalid grade.' });
      return;
    }
    const bank = await getGradeBank(grade, false, { includeHidden: true });
    const lessonKey = typeof req.query.lessonKey === 'string' ? req.query.lessonKey : '';
    const list = lessonKey
      ? getQuestionsByLessonKeys(bank, [lessonKey])
      : bank.chooseQuestions.slice(0, 80);
    res.json({ questions: list, total: list.length });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to load questions.',
    });
  }
});

app.post('/api/admin/bank/:grade/lesson-visibility', requireAdmin, async (req, res) => {
  try {
    const grade = String(req.params.grade) as GradeId;
    if (!GRADE_LIST.some((g) => g.id === grade)) {
      res.status(400).json({ error: 'Invalid grade.' });
      return;
    }
    const body = (req.body || {}) as {
      lessonKey?: string;
      lessonKeys?: string[];
      hidden?: boolean;
    };
    const keys = Array.isArray(body.lessonKeys)
      ? body.lessonKeys
      : body.lessonKey
      ? [body.lessonKey]
      : [];
    setLessonVisibilityBatch(grade, keys, Boolean(body.hidden));
    const bank = await getGradeBank(grade, false, { includeHidden: true });
    res.json({ ok: true, summary: bank.summary, overrides: getAllOverrideSummaries() });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to update visibility.',
    });
  }
});

app.post('/api/admin/bank/:grade/question-visibility', requireAdmin, async (req, res) => {
  try {
    const grade = String(req.params.grade) as GradeId;
    if (!GRADE_LIST.some((g) => g.id === grade)) {
      res.status(400).json({ error: 'Invalid grade.' });
      return;
    }
    const body = (req.body || {}) as { questionId?: string; hidden?: boolean };
    setQuestionVisibility(grade, String(body.questionId || ''), Boolean(body.hidden));
    const bank = await getGradeBank(grade, false, { includeHidden: true });
    res.json({ ok: true, summary: bank.summary, overrides: getAllOverrideSummaries() });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to update question visibility.',
    });
  }
});

app.patch('/api/admin/bank/:grade/questions/:id', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const grade = String(req.params.grade) as GradeId;
    if (!GRADE_LIST.some((g) => g.id === grade)) {
      res.status(400).json({ error: 'Invalid grade.' });
      return;
    }
    const qid = String(req.params.id);
    const entry = editQuestionOverride(grade, qid, req.body || {}, req.user!.username);
    const bank = await getGradeBank(grade, false, { includeHidden: true });
    res.json({ ok: true, entry, summary: bank.summary });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to update question.',
    });
  }
});

app.post('/api/admin/bank/:grade/questions/:id/restore', requireAdmin, async (req, res) => {
  try {
    const grade = String(req.params.grade) as GradeId;
    if (!GRADE_LIST.some((g) => g.id === grade)) {
      res.status(400).json({ error: 'Invalid grade.' });
      return;
    }
    restoreQuestionOverride(grade, String(req.params.id));
    const bank = await getGradeBank(grade, false, { includeHidden: true });
    res.json({ ok: true, summary: bank.summary });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to restore question.',
    });
  }
});

// --- Question Bank (Authenticated & Scoped to Allowed Grades) ---
app.get('/api/bank/status', (_req, res) => {
  res.json(getBankStatus());
});

app.get('/api/bank/grades', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const grades =
    user.role === 'admin'
      ? GRADE_LIST
      : GRADE_LIST.filter((g) => user.allowedGrades.includes(g.id));
  res.json({ grades, status: getBankStatus() });
});

app.get('/api/bank/overview', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const user = req.user!;
    const allowed = user.role === 'admin' ? undefined : user.allowedGrades;
    const counts = await getAllGradeCounts(allowed);
    res.json({ counts, status: getBankStatus() });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to load bank overview.',
    });
  }
});

app.get('/api/bank/:grade', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const grade = String(req.params.grade) as GradeId;
    if (!GRADE_LIST.some((g) => g.id === grade)) {
      res.status(400).json({ error: 'Invalid grade.' });
      return;
    }
    if (!canAccessGrade(req.user!, grade)) {
      res.status(403).json({ error: 'You do not have access to this grade.' });
      return;
    }
    const forceRefresh = req.query.refresh === '1';
    const bank = await getGradeBank(grade, forceRefresh);
    res.json({ summary: bank.summary, status: getBankStatus() });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to load question bank.',
    });
  }
});

app.get('/api/bank/:grade/questions', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const grade = String(req.params.grade) as GradeId;
    if (!GRADE_LIST.some((g) => g.id === grade)) {
      res.status(400).json({ error: 'Invalid grade.' });
      return;
    }
    if (!canAccessGrade(req.user!, grade)) {
      res.status(403).json({ error: 'You do not have access to this grade.' });
      return;
    }
    const bank = await getGradeBank(grade, false);
    const lessonKey = typeof req.query.lessonKey === 'string' ? req.query.lessonKey : '';
    const list = lessonKey
      ? getQuestionsByLessonKeys(bank, [lessonKey])
      : bank.chooseQuestions.slice(0, 60);
    res.json({ questions: list, total: list.length });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to read questions.',
    });
  }
});

app.patch('/api/bank/:grade/questions/:id', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const grade = String(req.params.grade) as GradeId;
    if (!GRADE_LIST.some((g) => g.id === grade)) {
      res.status(400).json({ error: 'Invalid grade.' });
      return;
    }
    if (!canAccessGrade(req.user!, grade)) {
      res.status(403).json({ error: 'You do not have permission to edit this grade.' });
      return;
    }
    const qid = String(req.params.id);
    const entry = editQuestionOverride(grade, qid, req.body || {}, req.user!.username);
    const updated = await getGradeBank(grade, false);
    res.json({ ok: true, entry, summary: updated.summary });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to update question.',
    });
  }
});

app.delete('/api/bank/:grade/questions/:id', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const grade = String(req.params.grade) as GradeId;
    if (!GRADE_LIST.some((g) => g.id === grade)) {
      res.status(400).json({ error: 'Invalid grade.' });
      return;
    }
    if (!canAccessGrade(req.user!, grade)) {
      res.status(403).json({ error: 'You do not have permission to delete from this grade.' });
      return;
    }
    hideQuestion(grade, String(req.params.id));
    const updated = await getGradeBank(grade, false);
    res.json({ ok: true, summary: updated.summary });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to delete question.',
    });
  }
});

app.post('/api/bank/:grade/questions/:id/restore', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const grade = String(req.params.grade) as GradeId;
    if (!GRADE_LIST.some((g) => g.id === grade)) {
      res.status(400).json({ error: 'Invalid grade.' });
      return;
    }
    if (!canAccessGrade(req.user!, grade)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    restoreQuestionOverride(grade, String(req.params.id));
    const updated = await getGradeBank(grade, false);
    res.json({ ok: true, summary: updated.summary });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to restore question.',
    });
  }
});

app.post('/api/bank/:grade/import', requireAdmin, (req: AuthedRequest, res) => {
  try {
    const grade = String(req.params.grade) as GradeId;
    if (!GRADE_LIST.some((g) => g.id === grade)) {
      res.status(400).json({ error: 'Invalid grade.' });
      return;
    }
    const summary = importRawBankJson(grade, req.body?.data ?? req.body);
    res.json({ ok: true, summary, status: getBankStatus() });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Invalid file format.',
    });
  }
});

// --- Rooms (Creation requires Teacher/Admin; Joining stays public for Students!) ---
app.post('/api/rooms', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const body = (req.body || {}) as Partial<{
      gameType: GameType;
      grade: GradeId;
      lessonKeys: string[];
      goalsToWin: number;
      questionTimeSec: number;
      shotTimeSec: number;
      team1Name: string;
      team2Name: string;
      allowSinglePlayerStart: boolean;
      vsSystem: boolean;
    }>;

    const requestedType = String(body.gameType || 'soccer') as GameType;
    const gameType: GameType = ALL_GAME_TYPES.includes(requestedType)
      ? requestedType
      : 'soccer';
    const grade: GradeId = GRADE_LIST.some((g) => g.id === body.grade)
      ? (body.grade as GradeId)
      : 'g4';

    if (!canAccessGrade(req.user!, grade)) {
      res.status(403).json({ error: 'You do not have permission to host matches for this grade.' });
      return;
    }

    const bank = await getGradeBank(grade, false);
    const lessonKeys = Array.isArray(body.lessonKeys)
      ? body.lessonKeys.filter((k) => typeof k === 'string')
      : [];
    const pool = getQuestionsByLessonKeys(bank, lessonKeys);

    if (pool.length === 0) {
      res.status(400).json({ error: 'No questions available in the selected lessons.' });
      return;
    }

    const lessonLabels = Array.from(new Set(pool.map((q) => q.lesson)));
    const gradeMeta = GRADE_LIST.find((g) => g.id === grade)!;

    const code = generateCode();
    const teacherToken = generateToken();
    const isSoloMillionaire = gameType === 'millionaire';
    const vsSystem = isSoloMillionaire ? false : Boolean(body.vsSystem);
    if (gameType === 'tug' && vsSystem) {
      res.status(400).json({ error: 'Tug of War requires two live students.' });
      return;
    }
    const goalsToWin = Math.min(10, Math.max(1, Number(body.goalsToWin) || 3));
    const questionTimeSec = Math.min(90, Math.max(10, Number(body.questionTimeSec) || 25));
    const shotTimeSec = Math.min(60, Math.max(10, Number(body.shotTimeSec) || 25));

    const settings: RoomSettings = {
      gameType,
      grade,
      gradeLabelAr: bank.summary.gradeNameAr || gradeMeta.labelAr,
      lessonKeys,
      lessonLabels,
      goalsToWin,
      questionTimeSec,
      shotTimeSec,
      team1Name: (
        body.team1Name ||
        (isSoloMillionaire ? 'Contestant' : gameType === 'xo' ? 'Team X' : 'Blue FC')
      )
        .toString()
        .trim()
        .slice(0, 28),
      team2Name: isSoloMillionaire
        ? ''
        : vsSystem
        ? 'System'
        : (body.team2Name || (gameType === 'xo' ? 'Team O' : 'Red FC')).toString().trim().slice(0, 28),
      allowSinglePlayerStart: isSoloMillionaire || vsSystem ? true : Boolean(body.allowSinglePlayerStart),
      vsSystem,
      questionSource: bank.summary.source,
    };

    const room: GameRoom = {
      code,
      teacherToken,
      createdAt: Date.now(),
      phase: 'LOBBY',
      paused: false,
      settings,
      score: { team1: 0, team2: 0 },
      currentTurn: 'team1',
      turnNumber: 0,
      matchElapsedSec: 0,
      players: {
        team1: null,
        team2: vsSystem
          ? {
              team: 'team2',
              name: 'System',
              connected: true,
              correctCount: 0,
              wrongCount: 0,
              shotsTaken: 0,
              goals: 0,
            }
          : null,
      },
      playerTokens: { team1: null, team2: vsSystem ? '__SYSTEM__' : null },
      bodies: createInitialBodies(),
      xo: null,
      connect4: null,
      penalty: null,
      penaltyKeeperChoice: null,
      tug: null,
      battleship: null,
      castle: null,
      race: null,
      quizrace: null,
      millionaire: null,
      survival: null,
      double: null,
      mystery: null,
      clockAnchorMs: null,
      timerEndsAt: null,
      replayBuffer: [],
      lastReplay: null,
      questionsPool: pool,
      unusedQueue: shuffle(pool),
      activeQuestion: null,
      feedback: null,
      goalEvent: null,
      winner: null,
      timerRemaining: questionTimeSec,
      timerTotal: questionTimeSec,
      lastShot: null,
      events: [
        {
          id: crypto.randomUUID(),
          timestamp: Date.now(),
          kind: 'system',
          text: `${gameDisplayName(gameType)} lobby created (${pool.length} questions${vsSystem ? ' · vs System' : ''})`,
        },
      ],
      clients: new Set(),
      physicsTimer: null,
      tickTimer: null,
      clockTimer: null,
      phaseTimeout: null,
      keeperWaitTimeout: null,
      simFrameCount: 0,
    };

    initGameSpecificState(room);
    rooms.set(code, room);

    res.json({
      roomCode: code,
      teacherToken,
      sharePath: `/?room=${code}`,
      questionCount: pool.length,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to create room.',
    });
  }
});

app.get('/api/rooms/:code', (req, res) => {
  const code = String(req.params.code).toUpperCase().trim();
  const room = rooms.get(code);
  if (!room) {
    res.status(404).json({ error: 'Room not found or expired.' });
    return;
  }
  const summary: RoomPublicSummary = {
    code: room.code,
    gameType: room.settings.gameType,
    phase: room.phase,
    grade: room.settings.grade,
    gradeLabelAr: room.settings.gradeLabelAr,
    lessonLabels: room.settings.lessonLabels,
    goalsToWin: room.settings.goalsToWin,
    team1Name: room.settings.team1Name,
    team2Name: room.settings.team2Name,
    team1Occupied: Boolean(room.players.team1),
    team2Occupied: Boolean(room.players.team2),
    team1PlayerName: room.players.team1?.name || null,
    team2PlayerName: room.players.team2?.name || null,
    vsSystem: Boolean(room.settings.vsSystem),
    teacherConnected: Array.from(room.clients).some((c) => c.role === 'teacher'),
  };
  res.json(summary);
});

// ---------------------------------------------------------------------------
// HTTP Server + WebSocket Upgrade (/ws)
// ---------------------------------------------------------------------------

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws: WebSocket) => {
  let joinedRoom: GameRoom | null = null;
  let clientEntry: ConnectedClient | null = null;

  ws.on('message', (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw.toString()) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = String(msg.type || '');

    if (type === 'join') {
      const code = String(msg.roomCode || '').toUpperCase().trim();
      const room = rooms.get(code);
      if (!room) {
        sendJson(ws, { type: 'error', message: 'Room not found or expired.' });
        return;
      }

      if (joinedRoom && clientEntry) {
        joinedRoom.clients.delete(clientEntry);
      }

      const requestedRole = String(msg.role || 'auto');
      const incomingToken = typeof msg.token === 'string' ? msg.token : '';
      const rawName = typeof msg.name === 'string' ? msg.name.trim().slice(0, 26) : '';

      let assignedRole: ClientRole = 'spectator';
      let sessionToken = incomingToken || generateToken();

      if (requestedRole === 'teacher' && incomingToken === room.teacherToken) {
        assignedRole = 'teacher';
        sessionToken = room.teacherToken;
      } else if (incomingToken && incomingToken === room.playerTokens.team1) {
        assignedRole = 'team1';
        if (room.players.team1) room.players.team1.connected = true;
      } else if (incomingToken && incomingToken === room.playerTokens.team2) {
        assignedRole = 'team2';
        if (room.players.team2) room.players.team2.connected = true;
      } else if (requestedRole === 'team1' && !room.players.team1) {
        assignedRole = 'team1';
        room.playerTokens.team1 = sessionToken;
        room.players.team1 = {
          team: 'team1',
          name: rawName || room.settings.team1Name,
          connected: true,
          correctCount: 0,
          wrongCount: 0,
          shotsTaken: 0,
          goals: 0,
        };
        pushEvent(room, 'system', `${room.players.team1.name} joined ${room.settings.team1Name}`, 'team1');
      } else if (requestedRole === 'team2' && !room.players.team2 && room.settings.gameType !== 'millionaire') {
        assignedRole = 'team2';
        room.playerTokens.team2 = sessionToken;
        room.players.team2 = {
          team: 'team2',
          name: rawName || room.settings.team2Name,
          connected: true,
          correctCount: 0,
          wrongCount: 0,
          shotsTaken: 0,
          goals: 0,
        };
        pushEvent(room, 'system', `${room.players.team2.name} joined ${room.settings.team2Name}`, 'team2');
      } else if (requestedRole === 'student' || requestedRole === 'auto') {
        if (!room.players.team1) {
          assignedRole = 'team1';
          room.playerTokens.team1 = sessionToken;
          room.players.team1 = {
            team: 'team1',
            name: rawName || room.settings.team1Name,
            connected: true,
            correctCount: 0,
            wrongCount: 0,
            shotsTaken: 0,
            goals: 0,
          };
          pushEvent(room, 'system', `${room.players.team1.name} joined ${room.settings.team1Name}`, 'team1');
        } else if (!room.players.team2 && room.settings.gameType !== 'millionaire') {
          assignedRole = 'team2';
          room.playerTokens.team2 = sessionToken;
          room.players.team2 = {
            team: 'team2',
            name: rawName || room.settings.team2Name,
            connected: true,
            correctCount: 0,
            wrongCount: 0,
            shotsTaken: 0,
            goals: 0,
          };
          pushEvent(room, 'system', `${room.players.team2.name} joined ${room.settings.team2Name}`, 'team2');
        } else {
          assignedRole = 'spectator';
        }
      } else {
        assignedRole = 'spectator';
      }

      joinedRoom = room;
      clientEntry = {
        ws,
        role: assignedRole,
        token: sessionToken,
        name: rawName || assignedRole,
      };
      room.clients.add(clientEntry);

      sendJson(ws, {
        type: 'joined',
        role: assignedRole,
        token: sessionToken,
        state: buildPublicState(room, assignedRole),
      });
      if (room.phase === 'REPLAY' && room.lastReplay) {
        sendJson(ws, { type: 'replay_data', replay: room.lastReplay });
      }
      broadcastState(room);
      return;
    }

    if (!joinedRoom || !clientEntry) return;
    const room = joinedRoom;
    const role = clientEntry.role;

    if (type === 'start_match') {
      if (role !== 'teacher') return;
      if (room.phase !== 'LOBBY' && room.phase !== 'FINISHED') return;

      const hasT1 = Boolean(room.players.team1);
      const hasT2 = Boolean(room.players.team2);
      if (!room.settings.allowSinglePlayerStart && (!hasT1 || !hasT2)) {
        sendJson(ws, {
          type: 'error',
          message: 'Wait for both players to join or enable solo test mode.',
        });
        return;
      }

      resetMatchState(room);
      if (room.settings.gameType === 'battleship' && room.battleship) {
        room.phase = 'SETUP';
        pushEvent(room, 'system', 'Fleet deployment started — place your ships!');
        broadcastRaw(room, { type: 'sfx', sound: 'whistle' });
        broadcastState(room);
        return;
      }
      pushEvent(room, 'system', 'Kickoff! Match started by host.');
      broadcastRaw(room, { type: 'sfx', sound: 'whistle' });
      beginQuestionPhase(room, 'team1');
      return;
    }

    if (type === 'submit_answer') {
      if (room.phase !== 'QUESTION' || room.paused) return;
      const actingTeam = room.currentTurn;
      const isAuthorized =
        role === actingTeam ||
        (room.settings.allowSinglePlayerStart && role === 'team1' && !room.players[actingTeam]);
      if (!isAuthorized) return;

      const selectedOption = typeof msg.option === 'string' ? msg.option : null;
      handleAnswerResolution(room, actingTeam, selectedOption, false);
      return;
    }

    if (type === 'aim_update') {
      if (room.phase !== 'AIMING' || room.paused) return;
      const actingTeam = room.currentTurn;
      const isAuthorized =
        role === actingTeam ||
        (room.settings.allowSinglePlayerStart && role === 'team1' && !room.players[actingTeam]);
      if (!isAuthorized) return;

      const preview = msg.preview as AimPreview | null;
      if (preview && typeof preview.puckId === 'string') {
        const puck = room.bodies.find((b) => b.id === preview.puckId && b.team === actingTeam);
        if (!puck) return;
        broadcastRaw(room, { type: 'aim_preview', preview: { ...preview, team: actingTeam } }, ws);
      } else {
        broadcastRaw(room, { type: 'aim_preview', preview: null }, ws);
      }
      return;
    }

    if (type === 'shoot') {
      if (room.phase !== 'AIMING' || room.paused) return;
      const actingTeam = room.currentTurn;
      const isAuthorized =
        role === actingTeam ||
        (room.settings.allowSinglePlayerStart && role === 'team1' && !room.players[actingTeam]);
      if (!isAuthorized) return;

      const puckId = String(msg.puckId || '');
      const puck = room.bodies.find((b) => b.id === puckId && !b.isBall && b.team === actingTeam);
      if (!puck) return;

      const { vx: cvx, vy: cvy, power } = clampShotVelocity(Number(msg.vx), Number(msg.vy));
      if (power < 0.05) return;

      puck.vx = cvx;
      puck.vy = cvy;

      const slot = room.players[actingTeam];
      if (slot) slot.shotsTaken += 1;

      room.lastShot = { team: actingTeam, puckId, power };
      pushEvent(room, 'shot', `${teamDisplayName(room, actingTeam)} took a shot!`, actingTeam);
      startPhysicsSimulation(room, actingTeam, puckId, cvx, cvy);
      return;
    }

    if (type === 'xo_move') {
      if (room.settings.gameType !== 'xo' || !room.xo) return;
      if (room.phase !== 'AIMING' || room.paused) return;
      const actingTeam = room.currentTurn;
      const isAuthorized =
        role === actingTeam ||
        (room.settings.allowSinglePlayerStart && role === 'team1' && !room.players[actingTeam]);
      if (!isAuthorized) return;
      applyXoMove(room, actingTeam, Math.floor(Number(msg.cellIndex)));
      return;
    }

    if (type === 'game_action') {
      const kind = String(msg.kind || '');

      // Battleship manual fleet placement during SETUP phase
      if (kind === 'bs_place_fleet' && room.settings.gameType === 'battleship' && room.battleship) {
        if (room.phase !== 'SETUP') return;
        const targetTeam: TeamId | null =
          role === 'team1' ? 'team1' : role === 'team2' ? 'team2' : null;
        if (!targetTeam) return;
        const validated = validateFleetPlacement(msg.ships);
        if (!validated) {
          sendJson(ws, { type: 'error', message: 'Invalid ship placement.' });
          return;
        }
        const cells = validated.flatMap((s) => s.cells).sort((a, b) => a - b);
        if (targetTeam === 'team1') {
          room.battleship.team1ShipObjects = validated;
          room.battleship.team1Ships = cells;
          room.battleship.team1Ready = true;
        } else {
          room.battleship.team2ShipObjects = validated;
          room.battleship.team2Ships = cells;
          room.battleship.team2Ready = true;
        }
        pushEvent(room, 'info', `${teamDisplayName(room, targetTeam)} deployed their fleet.`, targetTeam);
        broadcastRaw(room, { type: 'sfx', sound: 'correct' });

        if (room.battleship.team1Ready && room.battleship.team2Ready) {
          pushEvent(room, 'system', 'Both fleets locked in — battle begins!');
          broadcastRaw(room, { type: 'sfx', sound: 'whistle' });
          beginQuestionPhase(room, 'team1');
        } else {
          broadcastState(room);
        }
        return;
      }

      // Penalty goalkeeper can secretly pick dive zone during QUESTION, ANSWER_FEEDBACK, OR AIMING
      if (kind === 'penalty_dive' && room.settings.gameType === 'penalty' && room.penalty) {
        if (
          room.paused ||
          (room.phase !== 'QUESTION' && room.phase !== 'ANSWER_FEEDBACK' && room.phase !== 'AIMING')
        ) {
          return;
        }
        const defenderTeam = otherTeam(room.currentTurn);
        if (role !== defenderTeam) return;
        const zone = String(msg.zone || '') as PenaltyZone;
        if (!PENALTY_ZONES.includes(zone)) return;
        room.penaltyKeeperChoice = zone;
        room.penalty.keeperLocked = true;
        if (room.keeperWaitTimeout) {
          clearTimeout(room.keeperWaitTimeout);
          room.keeperWaitTimeout = null;
        }
        room.penalty.keeperWaitEndsAt = null;
        broadcastState(room);
        return;
      }

      // Millionaire lifelines during QUESTION phase
      if (kind === 'mil_lifeline' && room.settings.gameType === 'millionaire' && room.millionaire) {
        if (room.phase !== 'QUESTION' || room.paused || !room.activeQuestion) return;
        const actingTeam = room.currentTurn;
        const isAuth =
          role === actingTeam ||
          (room.settings.allowSinglePlayerStart && role === 'team1' && !room.players[actingTeam]);
        if (!isAuth) return;

        const m = room.millionaire;
        const lifelines = actingTeam === 'team1' ? m.team1Lifelines : m.team2Lifelines;
        const q = room.activeQuestion;
        const lifeline = String(msg.lifeline || '');

        if (lifeline === 'fifty' && lifelines.fifty && q.options.length >= 3) {
          lifelines.fifty = false;
          const wrongs = q.options.filter(
            (o) => o.trim().toLowerCase() !== q.answer.trim().toLowerCase()
          );
          const shuffledWrongs = [...wrongs].sort(() => Math.random() - 0.5);
          m.hiddenOptions = shuffledWrongs.slice(0, Math.min(2, wrongs.length));
          pushEvent(room, 'info', `${teamDisplayName(room, actingTeam)} used 50:50!`, actingTeam);
          broadcastRaw(room, { type: 'sfx', sound: 'correct' });
          broadcastState(room);
          return;
        }

        if (lifeline === 'audience' && lifelines.audience) {
          lifelines.audience = false;
          const rightPct = 48 + Math.floor(Math.random() * 21); // 48..68%
          const remaining = 100 - rightPct;
          const wrongIndices = q.options
            .map((o, i) => ({ o, i }))
            .filter((x) => x.o.trim().toLowerCase() !== q.answer.trim().toLowerCase());
          const bars: MillionaireAudienceBar[] = q.options.map((option) => ({ option, pct: 0 }));
          let left = remaining;
          q.options.forEach((opt, i) => {
            if (opt.trim().toLowerCase() === q.answer.trim().toLowerCase()) {
              bars[i].pct = rightPct;
            }
          });
          wrongIndices.forEach((entry, idx) => {
            const val =
              idx === wrongIndices.length - 1
                ? Math.max(0, left)
                : Math.floor(Math.random() * (left + 1));
            bars[entry.i].pct = val;
            left -= val;
          });
          m.audiencePoll = bars;
          pushEvent(room, 'info', `${teamDisplayName(room, actingTeam)} asked the Audience!`, actingTeam);
          broadcastRaw(room, { type: 'sfx', sound: 'correct' });
          broadcastState(room);
          return;
        }

        if (lifeline === 'phone' && lifelines.phone) {
          lifelines.phone = false;
          const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
          const rightIdx = q.options.findIndex(
            (o) => o.trim().toLowerCase() === q.answer.trim().toLowerCase()
          );
          const trustFriend = Math.random() < 0.85;
          let pickIdx = rightIdx >= 0 ? rightIdx : 0;
          if (!trustFriend) {
            const wrongIdxs = q.options
              .map((_, i) => i)
              .filter((i) => i !== rightIdx && !m.hiddenOptions.includes(q.options[i]));
            if (wrongIdxs.length > 0) {
              pickIdx = wrongIdxs[Math.floor(Math.random() * wrongIdxs.length)];
            }
          }
          m.phoneHint = {
            option: q.options[pickIdx] || q.answer,
            letter: LETTERS[pickIdx] || String(pickIdx + 1),
            confidence: 70 + Math.floor(Math.random() * 24),
          };
          pushEvent(room, 'info', `${teamDisplayName(room, actingTeam)} phoned a friend!`, actingTeam);
          broadcastRaw(room, { type: 'sfx', sound: 'correct' });
          broadcastState(room);
          return;
        }

        if (lifeline === 'dip' && lifelines.dip && !m.dipArmed) {
          lifelines.dip = false;
          m.dipArmed = true;
          pushEvent(room, 'info', `${teamDisplayName(room, actingTeam)} armed 2nd Try!`, actingTeam);
          broadcastRaw(room, { type: 'sfx', sound: 'correct' });
          broadcastState(room);
          return;
        }
        return;
      }

      // Millionaire Walk Away — lock in current earned prize and end solo game
      if (kind === 'mil_walk_away' && room.settings.gameType === 'millionaire' && room.millionaire) {
        if (room.phase !== 'QUESTION' || room.paused) return;
        const isAuth = role === 'team1' || role === 'teacher';
        if (!isAuth) return;
        const prize = room.millionaire.team1Prize;
        room.millionaire.walkedAway = true;
        room.score.team1 = prize;
        finishMatchState(
          room,
          'team1',
          `${teamDisplayName(room, 'team1')} walked away with ${formatPrize(prize)}!`
        );
        return;
      }

      if (room.phase !== 'AIMING' || room.paused) return;
      const actingTeam = room.currentTurn;
      const isStriker =
        role === actingTeam ||
        (room.settings.allowSinglePlayerStart && role === 'team1' && !room.players[actingTeam]);

      if (kind === 'c4_drop' && room.settings.gameType === 'connect4') {
        if (!isStriker) return;
        applyConnect4Move(room, actingTeam, Math.floor(Number(msg.column)));
        return;
      }

      if (kind === 'penalty_shoot' && room.settings.gameType === 'penalty') {
        if (!isStriker) return;
        if (
          room.penalty?.keeperWaitEndsAt &&
          Date.now() < room.penalty.keeperWaitEndsAt &&
          !room.penalty.keeperLocked
        ) {
          return;
        }
        const shotZone = String(msg.zone || '') as PenaltyZone;
        if (!PENALTY_ZONES.includes(shotZone)) return;
        applyPenaltyKick(room, actingTeam, shotZone);
        return;
      }

      if (kind === 'tug_pull' && room.settings.gameType === 'tug') {
        if (!isStriker) return;
        applyTugPull(room, actingTeam);
        return;
      }

      if (kind === 'bs_strike' && room.settings.gameType === 'battleship') {
        if (!isStriker) return;
        applyBattleshipStrike(room, actingTeam, Math.floor(Number(msg.cellIndex)));
        return;
      }

      if (kind === 'castle_action' && room.settings.gameType === 'castle') {
        if (!isStriker) return;
        applyCastleAction(room, actingTeam, msg.choice === 'shield' ? 'shield' : 'attack');
        return;
      }

      if (kind === 'race_boost' && room.settings.gameType === 'race') {
        if (!isStriker) return;
        applyRaceBoost(room, actingTeam);
        return;
      }

      if (kind === 'double_strategy' && room.settings.gameType === 'double' && room.double) {
        if (!isStriker || !room.double.pendingChoice) return;
        const strategy: DoubleStrategy = msg.strategy === 'risk' ? 'risk' : 'safe';
        room.double.pendingChoice = false;
        room.double.currentStrategy = strategy;
        pushEvent(
          room,
          'info',
          `${teamDisplayName(room, actingTeam)} chose ${strategy === 'risk' ? 'Risk ×2' : 'Safe ×1'}!`,
          actingTeam
        );
        openActiveQuestion(room);
        return;
      }

      if (kind === 'mystery_pick' && room.settings.gameType === 'mystery' && room.mystery) {
        if (!isStriker) return;
        const boxIndex = Math.floor(Number(msg.boxIndex));
        const box = room.mystery.boxes[boxIndex];
        if (!box || box.status !== 'closed') return;
        box.status = 'open';
        room.mystery.currentBoxIndex = boxIndex;
        pushEvent(
          room,
          'info',
          `${teamDisplayName(room, actingTeam)} opened Box #${boxIndex + 1}!`,
          actingTeam
        );
        openActiveQuestion(room);
        return;
      }
      return;
    }

    if (type === 'teacher_action') {
      if (role !== 'teacher') return;
      const action = String(msg.action || '');

      if (action === 'pause') {
        snapshotMatchClock(room);
        room.paused = true;
        room.clockAnchorMs = null;
        room.timerEndsAt = null;
        pushEvent(room, 'system', 'Match paused by host.');
        broadcastState(room);
      } else if (action === 'resume') {
        room.paused = false;
        room.clockAnchorMs = Date.now() - room.matchElapsedSec * 1000;
        if (room.phase === 'QUESTION' || room.phase === 'AIMING') {
          room.timerEndsAt = Date.now() + room.timerRemaining * 1000;
        }
        pushEvent(room, 'system', 'Match resumed.');
        broadcastState(room);
      } else if (action === 'skip_replay') {
        if (room.settings.gameType === 'penalty' && (room.phase === 'REPLAY' || room.phase === 'GOAL')) {
          if (room.phaseTimeout) {
            clearTimeout(room.phaseTimeout);
            room.phaseTimeout = null;
          }
          const actingTeam = room.currentTurn;
          if (room.score[actingTeam] >= room.settings.goalsToWin) {
            finishMatchState(room, actingTeam, `${teamDisplayName(room, actingTeam)} wins the shootout!`);
          } else {
            room.goalEvent = null;
            beginQuestionPhase(room, otherTeam(actingTeam));
          }
        } else if ((room.phase === 'REPLAY' || room.phase === 'GOAL') && room.lastReplay) {
          advanceAfterGoalOrReplay(room, room.lastReplay.scoringTeam);
        }
      } else if (action === 'bs_auto_deploy') {
        if (room.settings.gameType === 'battleship' && room.battleship && room.phase === 'SETUP') {
          if (!room.battleship.team1Ready) {
            const f1 = generateRandomFleet();
            room.battleship.team1ShipObjects = f1;
            room.battleship.team1Ships = f1.flatMap((s) => s.cells).sort((a, b) => a - b);
            room.battleship.team1Ready = true;
          }
          if (!room.battleship.team2Ready) {
            const f2 = generateRandomFleet();
            room.battleship.team2ShipObjects = f2;
            room.battleship.team2Ships = f2.flatMap((s) => s.cells).sort((a, b) => a - b);
            room.battleship.team2Ready = true;
          }
          pushEvent(room, 'system', 'Host auto-deployed remaining fleets.');
          broadcastRaw(room, { type: 'sfx', sound: 'whistle' });
          beginQuestionPhase(room, 'team1');
        }
      } else if (action === 'skip_turn') {
        if (room.phase === 'LOBBY' || room.phase === 'FINISHED') return;
        if (room.physicsTimer) {
          clearTimeout(room.physicsTimer);
          room.physicsTimer = null;
        }
        pushEvent(room, 'system', 'Host switched turn.');
        broadcastRaw(room, { type: 'aim_preview', preview: null });
        beginQuestionPhase(room, otherTeam(room.currentTurn));
      } else if (action === 'skip_question') {
        if (room.phase !== 'QUESTION') return;
        room.activeQuestion = pickNextQuestion(room);
        pushEvent(room, 'system', 'Host skipped to a new question.');
        startTurnTimer(room, room.settings.questionTimeSec, () => {
          if (room.phase !== 'QUESTION' || !room.activeQuestion) return;
          handleAnswerResolution(room, room.currentTurn, null, true);
        });
        broadcastState(room);
      } else if (action === 'reset_positions') {
        if (room.physicsTimer) {
          clearTimeout(room.physicsTimer);
          room.physicsTimer = null;
        }
        if (room.settings.gameType === 'soccer') {
          room.bodies = createInitialBodies();
          pushEvent(room, 'system', 'Host reset player formation.');
        } else {
          initGameSpecificState(room);
          pushEvent(room, 'system', 'Host reset the game board.');
        }
        broadcastState(room);
      } else if (action === 'rematch') {
        resetMatchState(room);
        if (room.settings.gameType === 'battleship' && room.battleship) {
          room.phase = 'SETUP';
          pushEvent(room, 'system', 'Rematch! Deploy your fleets.');
          broadcastRaw(room, { type: 'sfx', sound: 'whistle' });
          broadcastState(room);
        } else {
          pushEvent(room, 'system', 'Rematch started!');
          broadcastRaw(room, { type: 'sfx', sound: 'whistle' });
          beginQuestionPhase(room, 'team1');
        }
      } else if (action === 'end_match') {
        cleanupRoomTimers(room);
        room.phase = 'FINISHED';
        room.winner =
          room.score.team1 > room.score.team2
            ? 'team1'
            : room.score.team2 > room.score.team1
            ? 'team2'
            : 'draw';
        pushEvent(room, 'system', 'Match ended by host.');
        broadcastRaw(room, { type: 'sfx', sound: 'whistle' });
        broadcastState(room);
      } else if (action === 'kick_player') {
        const target = msg.team === 'team1' || msg.team === 'team2' ? msg.team : null;
        if (!target || room.phase !== 'LOBBY') return;
        const oldToken = room.playerTokens[target];
        room.players[target] = null;
        room.playerTokens[target] = null;
        for (const c of room.clients) {
          if (c.role === target && c.token === oldToken) {
            sendJson(c.ws, { type: 'error', message: 'Removed from seat by host.' });
            c.role = 'spectator';
          }
        }
        broadcastState(room);
      } else if (action === 'toggle_single_demo') {
        room.settings.allowSinglePlayerStart = Boolean(msg.value);
        broadcastState(room);
      }
    }
  });

  ws.on('close', () => {
    if (!joinedRoom || !clientEntry) return;
    joinedRoom.clients.delete(clientEntry);
    if (clientEntry.role === 'team1' && joinedRoom.players.team1) {
      joinedRoom.players.team1.connected = false;
    } else if (clientEntry.role === 'team2' && joinedRoom.players.team2) {
      joinedRoom.players.team2.connected = false;
    }
    broadcastState(joinedRoom);
  });
});

// ---------------------------------------------------------------------------
// Mount Vite (dev) or static dist/ (prod)
// ---------------------------------------------------------------------------

async function startServer() {
  await initAuthStore();

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    // Standalone Admin Console route in dev
    app.get(/^\/admin(?:\/.*)?$/, async (req, res, next) => {
      try {
        const htmlPath = path.resolve(__dirname, 'admin.html');
        const template = fs.readFileSync(htmlPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (e) {
        next(e);
      }
    });

    app.use(vite.middlewares);

    // Main game SPA fallback in dev
    app.get(/^(?!\/api|\/ws|\/admin).*/, async (req, res, next) => {
      try {
        const htmlPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(htmlPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));

    // Standalone Admin Console in prod
    app.get(/^\/admin(?:\/.*)?$/, (_req, res) => {
      res.sendFile(path.join(distPath, 'admin.html'));
    });

    app.get(/^(?!\/api|\/ws|\/admin).*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Play server listening on http://localhost:${PORT} (auth: ${getAuthStorageMode()}, realtime: ${
        isSupabaseRealtimeActive() ? 'supabase-low-usage' : 'ws-low-usage'
      })`
    );
    console.log(`Play Admin Console listening on http://localhost:${PORT}/admin`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
