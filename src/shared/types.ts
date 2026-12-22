export type GradeId = 'g4' | 'g5' | 'g6' | 'g7' | 'g8' | 'g9' | 'g10';

export interface GradeMeta {
  id: GradeId;
  shortLabel: string;
  labelEn: string;
  labelAr: string;
}

export const GRADE_LIST: GradeMeta[] = [
  { id: 'g4', shortLabel: 'G4', labelEn: 'Grade 4 Science', labelAr: 'رابعة ابتدائي' },
  { id: 'g5', shortLabel: 'G5', labelEn: 'Grade 5 Science', labelAr: 'خامسة ابتدائي' },
  { id: 'g6', shortLabel: 'G6', labelEn: 'Grade 6 Science', labelAr: 'سادسة ابتدائي' },
  { id: 'g7', shortLabel: 'G7', labelEn: 'Prep 1 Science', labelAr: 'أولى إعدادي' },
  { id: 'g8', shortLabel: 'G8', labelEn: 'Prep 2 Science', labelAr: 'تانية إعدادي' },
  { id: 'g9', shortLabel: 'G9', labelEn: 'Prep 3 Science', labelAr: 'تالتة إعدادي' },
  { id: 'g10', shortLabel: 'G10', labelEn: 'Sec 1 Integrated Sciences', labelAr: 'أولى ثانوي' },
];

export type UserRole = 'admin' | 'teacher';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  allowedGrades: GradeId[];
}

export interface TeacherPublicRecord {
  id: string;
  username: string;
  displayName: string;
  allowedGrades: GradeId[];
  active: boolean;
  createdAt: string;
}

export interface AuthStatusResponse {
  adminConfigured: boolean;
  envAdminActive: boolean;
}

export interface QuestionOverrideEntry {
  question?: string;
  options?: string[];
  answer?: string;
  difficulty?: string;
  updatedBy?: string;
  updatedAt: string;
}

export interface GradeOverrideSummary {
  grade: GradeId;
  deletedCount: number;
  editedCount: number;
  hiddenLessonsCount: number;
  deletedIds: string[];
  hiddenLessonKeys: string[];
}

export interface RawBankQuestion {
  id?: string;
  type?: string;
  difficulty?: string;
  question: string;
  options?: string[];
  answer?: string;
  answers?: string[];
  image?: string;
}

export type RawQuestionBank = Record<
  string,
  Record<string, Record<string, RawBankQuestion[]>>
>;

export interface ChooseQuestion {
  id: string;
  unit: string;
  concept: string;
  lesson: string;
  lessonKey: string; // `${unit}|||${concept}|||${lesson}`
  questionType?: 'choose' | 'tf';
  difficulty?: string;
  question: string;
  options: string[];
  answer: string;
  image?: string;
  isEdited?: boolean;
  isHidden?: boolean;
  hiddenByLesson?: boolean;
}

/** Public view sent to active/waiting students (no answer leaked while answering) */
export interface PublicQuestion {
  id: string;
  unit: string;
  concept: string;
  lesson: string;
  questionType?: 'choose' | 'tf';
  difficulty?: string;
  question: string;
  options: string[];
  image?: string;
  /** Only populated for the teacher spectator OR after the answer is submitted */
  correctAnswer?: string;
}

export interface LessonNode {
  lessonKey: string;
  lesson: string;
  unit: string;
  concept: string;
  chooseCount: number;
  totalCount: number;
  hiddenFromTeachers?: boolean;
  hiddenQuestionsCount?: number;
}

export interface ConceptNode {
  concept: string;
  unit: string;
  lessons: LessonNode[];
  chooseCount: number;
}

export interface UnitNode {
  unit: string;
  concepts: ConceptNode[];
  chooseCount: number;
}

export interface GradeBankSummary {
  grade: GradeId;
  gradeName: string;
  gradeNameAr: string;
  source: 'supabase' | 'imported' | 'sample';
  lastUpdated: string;
  totalChoose: number;
  deletedCount?: number;
  editedCount?: number;
  hiddenLessonsCount?: number;
  units: UnitNode[];
}

export type GameType =
  | 'soccer'
  | 'xo'
  | 'connect4'
  | 'penalty'
  | 'tug'
  | 'battleship'
  | 'castle'
  | 'race'
  | 'quizrace'
  | 'millionaire'
  | 'survival'
  | 'double'
  | 'mystery';

export const ALL_GAME_TYPES: GameType[] = [
  'soccer',
  'xo',
  'connect4',
  'penalty',
  'tug',
  'battleship',
  'castle',
  'race',
  'quizrace',
  'millionaire',
  'survival',
  'double',
  'mystery',
];

export interface XoState {
  board: Array<TeamId | null>; // 9 cells
  winningLine: number[] | null;
  lastMoveIndex: number | null;
  lastRoundWinner: TeamId | 'draw' | null;
  roundNumber: number;
}

export interface Connect4State {
  rows: number; // 6
  cols: number; // 7
  board: Array<Array<TeamId | null>>; // [row][col], row 0 is top
  winningCells: Array<[number, number]> | null;
  lastDrop: { row: number; col: number; team: TeamId } | null;
  lastRoundWinner: TeamId | 'draw' | null;
  roundNumber: number;
}

export type PenaltyZone = 'tl' | 'tr' | 'center' | 'bl' | 'br';

export interface PenaltyState {
  kicks: Array<{ team: TeamId; shotZone: PenaltyZone; keeperZone: PenaltyZone; scored: boolean }>;
  lastKick: {
    shooter: TeamId;
    shotZone: PenaltyZone;
    keeperZone: PenaltyZone;
    scored: boolean;
  } | null;
  keeperLocked: boolean; // true once defending player has secretly chosen their dive zone
  keeperSelectedZone?: PenaltyZone | null; // ONLY sent to defending player or teacher after lock
  keeperWaitEndsAt?: number | null; // Epoch ms until striker unlocks if human keeper hasn't chosen yet
}

export interface TugState {
  position: number; // -target .. +target (negative = team1 pulling, positive = team2 pulling)
  target: number; // steps needed from center to win
  lastPullTeam: TeamId | null;
  pullCount: number;
}

export interface BattleshipShipDef {
  id: string;
  nameEn: string;
  nameAr: string;
  length: number;
}

export interface BattleshipShip {
  id: string;
  length: number;
  cells: number[]; // sorted cell indices
  horizontal: boolean;
}

export interface BattleshipPublicState {
  size: number; // 5 (25 cells)
  shipsPerTeam: number;
  totalShipCells: number;
  shipDefs: BattleshipShipDef[];
  setupComplete: boolean;
  team1Ready: boolean;
  team2Ready: boolean;
  /** Attacks made BY team1 against team2's board */
  attacksByTeam1: Array<'hit' | 'miss' | null>;
  /** Attacks made BY team2 against team1's board */
  attacksByTeam2: Array<'hit' | 'miss' | null>;
  /** Only populated for the owning team (never leaked to opponent!) */
  myShips: number[] | null;
  myShipObjects: BattleshipShip[] | null;
  /** Enemy ships fully sunk by team1 (revealed on team2's board) */
  sunkTeam2Ships: BattleshipShip[];
  /** Enemy ships fully sunk by team2 (revealed on team1's board) */
  sunkTeam1Ships: BattleshipShip[];
  lastStrike: {
    attacker: TeamId;
    cellIndex: number;
    result: 'hit' | 'miss';
    sunkShipId?: string | null;
  } | null;
}

export interface CastleState {
  maxHp: number;
  team1Hp: number;
  team2Hp: number;
  team1Shield: number;
  team2Shield: number;
  lastAction: {
    team: TeamId;
    choice: 'attack' | 'shield';
    damageDealt: number;
    blocked: number;
    healed: number;
  } | null;
}

export interface RaceState {
  trackLength: number; // checkpoints to finish
  team1Pos: number;
  team2Pos: number;
  lastBoost: {
    team: TeamId;
    steps: 1 | 2 | 3;
    isNitro: boolean;
  } | null;
}

export interface QuizRaceState {
  targetScore: number;
  team1Streak: number;
  team2Streak: number;
  bestStreak: { team1: number; team2: number };
  lastPoint: { team: TeamId; isCorrect: boolean; streak: number } | null;
}

export interface MillionaireLifelines {
  fifty: boolean;
  audience: boolean;
  phone: boolean;
  dip: boolean;
}

export interface MillionaireAudienceBar {
  option: string;
  pct: number;
}

export interface MillionairePhoneHint {
  option: string;
  letter: string;
  confidence: number;
}

export interface MillionaireState {
  ladder: number[];
  safeIndices: number[]; // e.g. [4, 9] ($1,000 and $32,000)
  team1Level: number; // number of correct answers climbed (0..15)
  team2Level: number;
  team1Prize: number;
  team2Prize: number;
  team1Eliminated: boolean;
  team2Eliminated: boolean;
  walkedAway?: boolean;
  wonMillion?: boolean;
  team1Lifelines: MillionaireLifelines;
  team2Lifelines: MillionaireLifelines;
  hiddenOptions: string[];
  audiencePoll: MillionaireAudienceBar[] | null;
  phoneHint: MillionairePhoneHint | null;
  dipArmed: boolean;
  dipWrongOption: string | null;
  lastOutcome: {
    team: TeamId;
    isCorrect: boolean;
    prize: number;
    fellToSafe: boolean;
  } | null;
}

export interface SurvivalState {
  maxLives: number;
  team1Lives: number;
  team2Lives: number;
  team1Eliminated: boolean;
  team2Eliminated: boolean;
  roundNumber: number;
  lastHit: { team: TeamId; survived: boolean; livesLeft: number } | null;
}

export type DoubleStrategy = 'risk' | 'safe';

export interface DoubleState {
  targetScore: number;
  pendingChoice: boolean;
  currentStrategy: DoubleStrategy | null;
  lastResult: {
    team: TeamId;
    strategy: DoubleStrategy;
    isCorrect: boolean;
    delta: number;
  } | null;
}

export type MysteryBoxStatus = 'closed' | 'open' | 'revealed';

export interface MysteryBoxCell {
  index: number;
  status: MysteryBoxStatus;
  owner: TeamId | null;
  ownerName: string | null;
  isCorrect: boolean | null;
}

export interface MysteryState {
  totalBoxes: number;
  boxes: MysteryBoxCell[];
  currentBoxIndex: number | null;
  lastReveal: {
    index: number;
    team: TeamId;
    isCorrect: boolean;
  } | null;
}

export type TeamId = 'team1' | 'team2';
export type ClientRole = 'teacher' | 'team1' | 'team2' | 'spectator';

export type RoomPhase =
  | 'LOBBY'
  | 'SETUP'
  | 'QUESTION'
  | 'ANSWER_FEEDBACK'
  | 'AIMING'
  | 'SIMULATING'
  | 'GOAL'
  | 'REPLAY'
  | 'FINISHED';

export interface DiscBody {
  id: string;
  team?: TeamId;
  jersey?: number;
  isBall: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  angle: number;
}

export interface ReplayPayload {
  scoringTeam: TeamId;
  scorerName: string;
  ownGoal: boolean;
  frames: DiscBody[][];
}

export interface PhysicsEvent {
  kind: 'puck_puck' | 'puck_ball' | 'wall' | 'post' | 'goal_net';
  x: number;
  y: number;
  intensity: number;
}

export interface PlayerSlot {
  team: TeamId;
  name: string;
  connected: boolean;
  correctCount: number;
  wrongCount: number;
  shotsTaken: number;
  goals: number;
}

export interface MatchEventLog {
  id: string;
  timestamp: number;
  kind: 'info' | 'correct' | 'wrong' | 'timeout' | 'shot' | 'goal' | 'system';
  team?: TeamId;
  text: string;
}

export interface AnswerFeedback {
  team: TeamId;
  selectedOption: string | null;
  correctAnswer: string;
  isCorrect: boolean;
  timedOut: boolean;
  questionText: string;
}

export interface GoalCelebration {
  scoringTeam: TeamId;
  ownGoal: boolean;
  scorerName: string;
  minuteLabel: string;
  text: string;
  badgeText?: string;
}

export interface RoomSettings {
  gameType: GameType;
  grade: GradeId;
  gradeLabelAr: string;
  lessonKeys: string[];
  lessonLabels: string[];
  goalsToWin: number;
  questionTimeSec: number;
  shotTimeSec: number;
  team1Name: string;
  team2Name: string;
  allowSinglePlayerStart: boolean;
  vsSystem?: boolean;
  questionSource: 'supabase' | 'imported' | 'sample';
}

export interface PublicRoomState {
  code: string;
  phase: RoomPhase;
  paused: boolean;
  settings: RoomSettings;
  score: { team1: number; team2: number };
  currentTurn: TeamId;
  turnNumber: number;
  matchElapsedSec: number;
  /** Epoch ms when the match clock is currently ticking from (for zero-broadcast local ticking) */
  clockAnchorMs?: number | null;
  /** Epoch ms when the active phase countdown expires (for zero-broadcast local ticking) */
  timerEndsAt?: number | null;
  players: {
    team1: PlayerSlot | null;
    team2: PlayerSlot | null;
  };
  teacherConnected: boolean;
  spectatorCount: number;
  bodies: DiscBody[];
  xo: XoState | null;
  connect4: Connect4State | null;
  penalty: PenaltyState | null;
  tug: TugState | null;
  battleship: BattleshipPublicState | null;
  castle: CastleState | null;
  race: RaceState | null;
  quizrace: QuizRaceState | null;
  millionaire: MillionaireState | null;
  survival: SurvivalState | null;
  double: DoubleState | null;
  mystery: MysteryState | null;
  activeQuestion: PublicQuestion | null;
  feedback: AnswerFeedback | null;
  goalEvent: GoalCelebration | null;
  winner: TeamId | 'draw' | null;
  timerRemaining: number;
  timerTotal: number;
  questionsRemaining: number;
  totalQuestionsPool: number;
  lastShot?: {
    team: TeamId;
    puckId: string;
    power: number;
  } | null;
  events: MatchEventLog[];
}

export interface RealtimeClientConfig {
  mode: 'supabase' | 'ws';
  supabaseUrl?: string;
  publishableKey?: string;
  channelPrefix?: string;
}

export interface AimPreview {
  puckId: string;
  team: TeamId;
  dx: number;
  dy: number;
  power: number; // 0..1
}

export interface RoomPublicSummary {
  code: string;
  gameType: GameType;
  phase: RoomPhase;
  grade: GradeId;
  gradeLabelAr: string;
  lessonLabels: string[];
  goalsToWin: number;
  team1Name: string;
  team2Name: string;
  team1Occupied: boolean;
  team2Occupied: boolean;
  team1PlayerName: string | null;
  team2PlayerName: string | null;
  vsSystem?: boolean;
  teacherConnected: boolean;
}

export interface GameCoversConfig {
  covers: Partial<Record<GameType, string>>;
  cloudinaryCloudName: string;
  cloudinaryUploadPreset: string;
}

export interface BankStatusInfo {
  supabaseConfigured: boolean;
  supabaseReachable: boolean | null;
  message: string;
  importedGrades: GradeId[];
}

export function makeLessonKey(unit: string, concept: string, lesson: string): string {
  return `${unit}|||${concept}|||${lesson}`;
}
