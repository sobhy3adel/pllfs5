import React from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  FastForward,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Square,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AimPreview,
  ClientRole,
  PhysicsEvent,
  PublicRoomState,
  ReplayPayload,
  TeamId,
} from '../shared/types.ts';
import { SoccerPitchCanvas, type ShotStartEvent } from './SoccerPitchCanvas.tsx';
import { XoBoard } from './XoBoard.tsx';
import { Connect4Board } from './games/Connect4Board.tsx';
import { PenaltyBoard } from './games/PenaltyBoard.tsx';
import { TugOfWarBoard } from './games/TugOfWarBoard.tsx';
import { BattleshipBoard } from './games/BattleshipBoard.tsx';
import { CastleDefenseBoard } from './games/CastleDefenseBoard.tsx';
import { SpeedRaceBoard } from './games/SpeedRaceBoard.tsx';
import {
  DoubleOrNothingBoard,
  MysteryBoxBoard,
  QuizRaceBoard,
  SurvivalBoard,
} from './games/BeakGamesBoards.tsx';
import { MillionaireStage } from './games/MillionaireStage.tsx';
import { QuestionPanel } from './QuestionPanel.tsx';
import { COPY, type Lang } from '../i18n.ts';
import { PLAY_LOGO_URL } from '../constants.ts';

interface MatchArenaProps {
  lang: Lang;
  roomState: PublicRoomState;
  role: ClientRole;
  remoteAim: AimPreview | null;
  collisionQueueRef: React.MutableRefObject<PhysicsEvent[]>;
  shotStartEvent: ShotStartEvent | null;
  replayData: ReplayPayload | null;
  muted: boolean;
  onToggleMute: () => void;
  onSubmitAnswer: (option: string) => void;
  onShoot: (puckId: string, vx: number, vy: number) => void;
  onXoMove: (cellIndex: number) => void;
  onGameAction: (kind: string, payload?: Record<string, unknown>) => void;
  onAimChange: (preview: AimPreview | null) => void;
  onTeacherAction: (action: string, extra?: Record<string, unknown>) => void;
  onLeave: () => void;
  onCopyLink: () => void;
  copiedLink: boolean;
}

function clubAbbrev(name: string, fallback: string): string {
  const clean = name.replace(/[^A-Za-z0-9\u0600-\u06FF]/g, '').trim();
  if (!clean) return fallback;
  // Use 3 letters for Latin names, first word (up to 4 chars) for Arabic
  if (/^[A-Za-z0-9]+$/.test(clean)) return clean.slice(0, 3).toUpperCase();
  return name.trim().split(/\s+/)[0].slice(0, 4);
}

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  const secs = Math.floor(Math.max(0, totalSeconds) % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function MatchArena({
  lang,
  roomState,
  role,
  remoteAim,
  collisionQueueRef,
  shotStartEvent,
  replayData,
  muted,
  onToggleMute,
  onSubmitAnswer,
  onShoot,
  onXoMove,
  onGameAction,
  onAimChange,
  onTeacherAction,
  onLeave,
  onCopyLink,
  copiedLink,
}: MatchArenaProps) {
  const t = COPY[lang];
  const {
    code,
    phase,
    paused,
    settings,
    score,
    currentTurn,
    matchElapsedSec,
    players,
    bodies,
    activeQuestion,
    feedback,
    goalEvent,
    winner,
    timerRemaining,
    timerTotal,
    events,
  } = roomState;

  const t1Name = players.team1?.name || settings.team1Name;
  const t2Name = players.team2?.name || settings.team2Name;
  const t1Code = clubAbbrev(t1Name, 'BLU');
  const t2Code = clubAbbrev(t2Name, 'RED');
  const activeTeamName = currentTurn === 'team1' ? t1Name : t2Name;

  const isSingleDemoAuthorized =
    settings.allowSinglePlayerStart &&
    role === 'team1' &&
    !players[currentTurn];

  const canActAsActive = role === currentTurn || isSingleDemoAuthorized;
  const controlledTeam: TeamId | null =
    role === 'team1' || role === 'team2'
      ? isSingleDemoAuthorized
        ? currentTurn
        : role
      : null;

  const showQuestionOverlay =
    (phase === 'QUESTION' || phase === 'ANSWER_FEEDBACK') && activeQuestion !== null;

  const phaseChip = paused
    ? 'PAUSED'
    : phase === 'SETUP'
    ? 'DEPLOY'
    : phase === 'QUESTION'
    ? 'QUIZ'
    : phase === 'ANSWER_FEEDBACK'
    ? feedback?.isCorrect
      ? 'UNLOCKED'
      : 'TURN'
    : phase === 'AIMING'
    ? 'AIM'
    : phase === 'SIMULATING'
    ? 'LIVE'
    : phase === 'GOAL'
    ? goalEvent?.badgeText || 'GOAL'
    : phase === 'REPLAY'
    ? 'REPLAY'
    : phase === 'FINISHED'
    ? 'FT'
    : '';

  const timerPct =
    (phase === 'QUESTION' || phase === 'AIMING') && timerTotal > 0
      ? Math.max(0, Math.min(100, (timerRemaining / timerTotal) * 100))
      : 0;

  const winnerName =
    winner === 'team1' ? t1Name : winner === 'team2' ? t2Name : 'Draw';

  const accuracy = (team: TeamId) => {
    const p = players[team];
    if (!p) return '0/0';
    return `${p.correctCount}/${p.correctCount + p.wrongCount}`;
  };

  const isMillionaire = settings.gameType === 'millionaire';

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-4 sm:px-6">
      {/* Premier League TV Broadcast Scoreboard Strip (hidden for solo Millionaire TV stage) */}
      {!isMillionaire && (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        {/* Authentic EPL-style rectangular broadcast bug */}
        <div
          dir="ltr"
          className="relative inline-flex items-stretch overflow-hidden rounded-lg bg-[#240332] shadow-[0_12px_36px_rgba(0,0,0,0.6)] ring-1 ring-white/15"
        >
          {/* Play Brand Block */}
          <div className="flex w-10 items-center justify-center bg-gradient-to-b from-[#00ff85] to-[#02d474] px-1">
            <img
              src={PLAY_LOGO_URL}
              alt="Play"
              referrerPolicy="no-referrer"
              className="h-6 w-6 object-contain"
            />
          </div>

          {/* Team 1 Club Strip + Name */}
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 text-[#1f0629]">
            <span className="h-5 w-1.5 rounded-sm bg-[#0070d1]" />
            <span className="font-display text-sm font-extrabold tracking-wide sm:text-base">
              {t1Code}
            </span>
          </div>

          {/* Score Center Box */}
          <div className="flex items-center gap-1.5 bg-[#37003c] px-3 py-1.5 font-mono text-lg font-extrabold tabular-nums text-white sm:text-xl">
            <span className={currentTurn === 'team1' && phase !== 'FINISHED' ? 'text-[#00ff85]' : 'text-white'}>
              {score.team1}
            </span>
            <span className="text-white/35">-</span>
            <span className={currentTurn === 'team2' && phase !== 'FINISHED' ? 'text-[#00ff85]' : 'text-white'}>
              {score.team2}
            </span>
          </div>

          {/* Team 2 Name + Club Strip */}
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 text-[#1f0629]">
            <span className="font-display text-sm font-extrabold tracking-wide sm:text-base">
              {t2Code}
            </span>
            <span className="h-5 w-1.5 rounded-sm bg-[#e11d48]" />
          </div>

          {/* Match Broadcast Clock */}
          <div className="flex items-center gap-2 bg-[#f3f4f6] px-3 py-1.5 font-mono text-sm font-bold tabular-nums text-[#1f0629]">
            <span>{formatClock(matchElapsedSec)}</span>
          </div>

          {/* Broadcast Phase / Turn Tag */}
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 font-display text-[11px] font-bold tracking-wider text-white ${
              phase === 'GOAL' || phase === 'REPLAY'
                ? 'bg-[#e11d48]'
                : phase === 'AIMING'
                ? 'bg-[#0070d1]'
                : 'bg-[#190422]'
            }`}
          >
            <span>{phaseChip}</span>
            {(phase === 'QUESTION' || phase === 'AIMING') && (
              <span className={`font-mono tabular-nums ${timerRemaining <= 6 ? 'text-[#ffdf6b]' : 'text-[#00ff85]'}`}>
                {timerRemaining}s
              </span>
            )}
          </div>

          {/* Slim Broadcast Timer Rail */}
          {(phase === 'QUESTION' || phase === 'AIMING') && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-black/30">
              <div
                className={`h-full transition-all duration-300 ${
                  timerRemaining <= 6 ? 'bg-[#ff476f]' : 'bg-[#00ff85]'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
          )}
        </div>

        {/* Quiet inline player names & quiz accuracy */}
        <div className="flex items-center gap-4 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0070d1]" />
            <span className={`font-semibold ${currentTurn === 'team1' ? 'text-white' : 'text-slate-400'}`}>
              {t1Name}
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {accuracy('team1')}
            </span>
          </div>
          <span className="text-white/20">vs</span>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#e11d48]" />
            <span className={`font-semibold ${currentTurn === 'team2' ? 'text-white' : 'text-slate-400'}`}>
              {t2Name}
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {accuracy('team2')}
            </span>
          </div>
        </div>
      </div>
      )}

      {/* Main Arena Layout */}
      <div className={`grid gap-4 ${role === 'teacher' ? 'lg:grid-cols-[1fr_360px] lg:items-start' : 'grid-cols-1'}`}>
        <div className="relative">
          {settings.gameType === 'xo' && roomState.xo ? (
            <XoBoard
              lang={lang}
              xo={roomState.xo}
              phase={phase}
              currentTurn={currentTurn}
              canControl={canActAsActive && !paused}
              team1Name={t1Name}
              team2Name={t2Name}
              onMove={onXoMove}
            />
          ) : settings.gameType === 'connect4' && roomState.connect4 ? (
            <Connect4Board
              lang={lang}
              state={roomState.connect4}
              phase={phase}
              currentTurn={currentTurn}
              canControl={canActAsActive && !paused}
              team1Name={t1Name}
              team2Name={t2Name}
              onDrop={(column) => onGameAction('c4_drop', { column })}
            />
          ) : settings.gameType === 'penalty' && roomState.penalty ? (
            <PenaltyBoard
              lang={lang}
              state={roomState.penalty}
              phase={phase}
              currentTurn={currentTurn}
              role={role}
              canControl={canActAsActive && !paused}
              isDefender={role === (currentTurn === 'team1' ? 'team2' : 'team1') && !paused}
              team1Name={t1Name}
              team2Name={t2Name}
              onShootZone={(zone) => onGameAction('penalty_shoot', { zone })}
              onDiveZone={(zone) => onGameAction('penalty_dive', { zone })}
            />
          ) : settings.gameType === 'tug' && roomState.tug ? (
            <TugOfWarBoard
              lang={lang}
              state={roomState.tug}
              phase={phase}
              currentTurn={currentTurn}
              canControl={canActAsActive && !paused}
              team1Name={t1Name}
              team2Name={t2Name}
              onPull={() => onGameAction('tug_pull')}
            />
          ) : settings.gameType === 'battleship' && roomState.battleship ? (
            <BattleshipBoard
              lang={lang}
              state={roomState.battleship}
              phase={phase}
              currentTurn={currentTurn}
              role={role}
              canControl={canActAsActive && !paused}
              team1Name={t1Name}
              team2Name={t2Name}
              goalsToWin={roomState.battleship.totalShipCells}
              onStrike={(cellIndex) => onGameAction('bs_strike', { cellIndex })}
              onPlaceFleet={(ships) => onGameAction('bs_place_fleet', { ships })}
              onTeacherAutoDeploy={() => onTeacherAction('bs_auto_deploy')}
            />
          ) : settings.gameType === 'castle' && roomState.castle ? (
            <CastleDefenseBoard
              lang={lang}
              state={roomState.castle}
              phase={phase}
              currentTurn={currentTurn}
              canControl={canActAsActive && !paused}
              team1Name={t1Name}
              team2Name={t2Name}
              onAction={(choice) => onGameAction('castle_action', { choice })}
            />
          ) : settings.gameType === 'race' && roomState.race ? (
            <SpeedRaceBoard
              lang={lang}
              state={roomState.race}
              phase={phase}
              currentTurn={currentTurn}
              canControl={canActAsActive && !paused}
              team1Name={t1Name}
              team2Name={t2Name}
              onBoost={() => onGameAction('race_boost')}
            />
          ) : settings.gameType === 'quizrace' && roomState.quizrace ? (
            <QuizRaceBoard
              lang={lang}
              state={roomState.quizrace}
              score={score}
              team1Name={t1Name}
              team2Name={t2Name}
              activeTeam={currentTurn}
            />
          ) : settings.gameType === 'millionaire' && roomState.millionaire ? (
            <MillionaireStage
              lang={lang}
              state={roomState.millionaire}
              question={activeQuestion}
              phase={phase}
              feedback={feedback}
              role={role}
              canAnswer={canActAsActive && !paused}
              contestantName={t1Name}
              timerRemaining={timerRemaining}
              timerTotal={timerTotal}
              onSubmitAnswer={onSubmitAnswer}
              onUseLifeline={(lifeline) => onGameAction('mil_lifeline', { lifeline })}
              onWalkAway={() => onGameAction('mil_walk_away')}
              onRematch={() => onTeacherAction('rematch')}
              onLeave={onLeave}
            />
          ) : settings.gameType === 'survival' && roomState.survival ? (
            <SurvivalBoard
              lang={lang}
              state={roomState.survival}
              team1Name={t1Name}
              team2Name={t2Name}
              activeTeam={currentTurn}
            />
          ) : settings.gameType === 'double' && roomState.double ? (
            <DoubleOrNothingBoard
              lang={lang}
              state={roomState.double}
              score={score}
              team1Name={t1Name}
              team2Name={t2Name}
              activeTeam={currentTurn}
              activeTeamName={activeTeamName}
              phase={phase}
              canChoose={canActAsActive && !paused}
              onChooseStrategy={(strategy) => onGameAction('double_strategy', { strategy })}
            />
          ) : settings.gameType === 'mystery' && roomState.mystery ? (
            <MysteryBoxBoard
              lang={lang}
              state={roomState.mystery}
              score={score}
              team1Name={t1Name}
              team2Name={t2Name}
              activeTeam={currentTurn}
              activeTeamName={activeTeamName}
              phase={phase}
              canPick={canActAsActive && !paused}
              onPickBox={(boxIndex) => onGameAction('mystery_pick', { boxIndex })}
            />
          ) : (
            <SoccerPitchCanvas
              bodies={bodies}
              phase={phase}
              currentTurn={currentTurn}
              canControl={canActAsActive && !paused}
              controlledTeam={controlledTeam}
              remoteAim={remoteAim}
              collisionQueueRef={collisionQueueRef}
              goalFlashTeam={phase === 'GOAL' && goalEvent ? goalEvent.scoringTeam : null}
              shotStartEvent={shotStartEvent}
              replayData={replayData}
              onShoot={onShoot}
              onAimChange={onAimChange}
            />
          )}

          {settings.gameType === 'soccer' && phase === 'AIMING' && (
            <div className="ps-glass mt-2.5 flex items-center justify-between gap-3 rounded-xl px-4 py-2 text-xs sm:text-sm">
              <span className={canActAsActive ? 'font-semibold text-white' : 'text-slate-300'}>
                {canActAsActive ? t.aimHintActive : t.aimHintWait(activeTeamName)}
              </span>
              <span className="shrink-0 font-mono text-xs text-slate-400 tabular-nums">
                {t.firstTo(settings.goalsToWin)}
              </span>
            </div>
          )}

          {/* Skip Replay control during slow-mo */}
          {phase === 'REPLAY' && role === 'teacher' && (
            <div className="mt-2.5 flex justify-end">
              <button
                type="button"
                onClick={() => onTeacherAction('skip_replay')}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-slate-200"
              >
                <FastForward className="h-3.5 w-3.5" />
                Skip Replay
              </button>
            </div>
          )}

          {/* Quiz Overlay for Students / Spectators (Penalty goalkeeper stays on live pitch to pick secret dive corner!) */}
          {showQuestionOverlay &&
            !isMillionaire &&
            role !== 'teacher' &&
            activeQuestion &&
            !(settings.gameType === 'penalty' && role === (currentTurn === 'team1' ? 'team2' : 'team1')) && (
            <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#03060c]/75 p-4 backdrop-blur-md">
              <QuestionPanel
                lang={lang}
                question={activeQuestion}
                phase={phase}
                feedback={feedback}
                activeTeam={currentTurn}
                activeTeamName={activeTeamName}
                role={role}
                canAnswer={canActAsActive && !paused}
                timerRemaining={timerRemaining}
                timerTotal={timerTotal}
                onSubmit={onSubmitAnswer}
                hiddenOptions={roomState.millionaire?.hiddenOptions}
                audiencePoll={roomState.millionaire?.audiencePoll}
                dipArmed={roomState.millionaire?.dipArmed}
                dipWrongOption={roomState.millionaire?.dipWrongOption}
                lifelines={
                  settings.gameType === 'millionaire' && roomState.millionaire
                    ? currentTurn === 'team1'
                      ? roomState.millionaire.team1Lifelines
                      : roomState.millionaire.team2Lifelines
                    : null
                }
                onUseLifeline={
                  settings.gameType === 'millionaire'
                    ? (lifeline) => onGameAction('mil_lifeline', { lifeline })
                    : undefined
                }
                strategyBadge={
                  settings.gameType === 'double' ? roomState.double?.currentStrategy : null
                }
              />
            </div>
          )}

          {/* Premier League-Style Broadcast Goal Lower-Third Banner */}
          {(phase === 'GOAL' || phase === 'REPLAY') && goalEvent && (
            <div className="pointer-events-none absolute inset-x-4 bottom-12 flex justify-center">
              <div
                dir="ltr"
                className="animate-modal-rise flex items-stretch overflow-hidden rounded-xl bg-[#240332]/95 shadow-[0_20px_60px_rgba(0,0,0,0.75)] ring-1 ring-white/25 backdrop-blur-xl"
              >
                <div
                  className={`flex items-center px-5 py-3 font-display text-2xl font-black tracking-wider text-white sm:text-3xl ${
                    goalEvent.scoringTeam === 'team1' ? 'bg-[#0070d1]' : 'bg-[#e11d48]'
                  }`}
                >
                  {goalEvent.badgeText
                    ? goalEvent.badgeText
                    : settings.gameType === 'xo'
                    ? roomState.xo?.lastRoundWinner === 'draw'
                      ? 'DRAW'
                      : 'WIN!'
                    : 'GOAL!'}
                </div>
                <div className="flex items-center gap-4 px-5 py-3">
                  <div>
                    <div className="font-display text-lg font-bold text-white sm:text-xl">
                      {goalEvent.scorerName}
                    </div>
                    <div className="text-xs font-medium text-[#00ff85]">
                      {goalEvent.minuteLabel} · {score.team1} - {score.team2}
                      {phase === 'REPLAY' ? ' · 0.45× Replay' : ''}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Full Time Modal (Millionaire renders its own Golden Cheque inside MillionaireStage) */}
          {phase === 'FINISHED' && !isMillionaire && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#03060c]/82 p-4 backdrop-blur-lg">
              <div className="animate-modal-rise ps-glass w-full max-w-lg rounded-3xl p-7 text-center">
                <Trophy className="mx-auto mb-3 h-12 w-12 text-[#00ff85]" />
                <h2 className="font-display text-3xl font-bold tracking-tight text-white">
                  {winner === 'draw' ? t.drawHeading : t.winnerHeading(winnerName)}
                </h2>
                <div className="my-4 font-mono text-4xl font-bold tabular-nums">
                  <span className="text-[#5eb1ff]">{score.team1}</span>
                  <span className="mx-3 text-white/25">—</span>
                  <span className="text-rose-400">{score.team2}</span>
                </div>

                <div className="mb-6 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-2xl border border-[#3898ff]/30 bg-[#0070d1]/15 p-3.5">
                    <div className="font-semibold text-white">{t1Name}</div>
                    <div className="mt-2 space-y-1 text-xs text-slate-300">
                      <div>{t.correctAnswers}: <span className="font-mono font-bold tabular-nums text-white">{players.team1?.correctCount ?? 0}</span></div>
                      <div>{t.wrongAnswers}: <span className="font-mono font-bold tabular-nums text-white">{players.team1?.wrongCount ?? 0}</span></div>
                      <div>{t.shotsTaken}: <span className="font-mono font-bold tabular-nums text-white">{players.team1?.shotsTaken ?? 0}</span></div>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-rose-500/30 bg-rose-600/15 p-3.5">
                    <div className="font-semibold text-white">{t2Name}</div>
                    <div className="mt-2 space-y-1 text-xs text-slate-300">
                      <div>{t.correctAnswers}: <span className="font-mono font-bold tabular-nums text-white">{players.team2?.correctCount ?? 0}</span></div>
                      <div>{t.wrongAnswers}: <span className="font-mono font-bold tabular-nums text-white">{players.team2?.wrongCount ?? 0}</span></div>
                      <div>{t.shotsTaken}: <span className="font-mono font-bold tabular-nums text-white">{players.team2?.shotsTaken ?? 0}</span></div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  {role === 'teacher' && (
                    <button
                      type="button"
                      onClick={() => onTeacherAction('rematch')}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-slate-100 whitespace-nowrap"
                    >
                      <RotateCcw className="h-4 w-4" />
                      {t.rematch}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onLeave}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/[0.12] whitespace-nowrap"
                  >
                    <ArrowLeft className={`h-4 w-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
                    {t.backHome}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-slate-200">{code}</span>
              <span aria-hidden="true">·</span>
              <span>{settings.grade.toUpperCase()}</span>
              <span aria-hidden="true">·</span>
              <span>{t.firstTo(settings.goalsToWin)}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleMute}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3.5 py-1.5 text-slate-200 hover:bg-white/[0.12] whitespace-nowrap"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                {muted ? t.unmute : t.mute}
              </button>
              <button
                type="button"
                onClick={onLeave}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3.5 py-1.5 text-slate-200 hover:bg-white/[0.12] whitespace-nowrap"
              >
                {t.exit}
              </button>
            </div>
          </div>
        </div>

        {/* Host Live Spectator Blade */}
        {role === 'teacher' && (
          <aside className="flex flex-col gap-3">
            {showQuestionOverlay && !isMillionaire && activeQuestion && (
              <QuestionPanel
                lang={lang}
                question={activeQuestion}
                phase={phase}
                feedback={feedback}
                activeTeam={currentTurn}
                activeTeamName={activeTeamName}
                role="teacher"
                canAnswer={false}
                timerRemaining={timerRemaining}
                timerTotal={timerTotal}
                compactForTeacher
                onSubmit={onSubmitAnswer}
                hiddenOptions={roomState.millionaire?.hiddenOptions}
                audiencePoll={roomState.millionaire?.audiencePoll}
                dipArmed={roomState.millionaire?.dipArmed}
                dipWrongOption={roomState.millionaire?.dipWrongOption}
                strategyBadge={
                  settings.gameType === 'double' ? roomState.double?.currentStrategy : null
                }
              />
            )}

            <div className="ps-glass rounded-2xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">{t.hostControls}</h3>
                <button
                  type="button"
                  onClick={onCopyLink}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-medium text-white hover:bg-white/[0.12] whitespace-nowrap"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedLink ? t.copied : t.copyLink}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onTeacherAction(paused ? 'resume' : 'pause')}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:bg-white/[0.12] whitespace-nowrap"
                >
                  {paused ? <Play className="h-3.5 w-3.5 text-emerald-400" /> : <Pause className="h-3.5 w-3.5 text-amber-300" />}
                  {paused ? t.resume : t.pause}
                </button>

                <button
                  type="button"
                  onClick={() => onTeacherAction('skip_turn')}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:bg-white/[0.12] whitespace-nowrap"
                >
                  <SkipForward className="h-3.5 w-3.5 text-[#3898ff]" />
                  {t.switchTurn}
                </button>

                <button
                  type="button"
                  disabled={phase !== 'QUESTION'}
                  onClick={() => onTeacherAction('skip_question')}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:bg-white/[0.12] disabled:opacity-40 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-emerald-400" />
                  {t.newQuestion}
                </button>

                <button
                  type="button"
                  onClick={() => onTeacherAction('reset_positions')}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:bg-white/[0.12] whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-slate-300" />
                  {t.resetPositions}
                </button>
              </div>

              <button
                type="button"
                onClick={() => onTeacherAction('end_match')}
                className="mt-2 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5" />
                {t.endMatch}
              </button>
            </div>

            <div className="ps-glass rounded-2xl p-4">
              <div className="mb-2.5 flex items-center justify-between text-xs text-slate-400">
                <span className="font-display text-sm font-bold text-white">{t.matchFeed}</span>
                <span className="font-mono tabular-nums">
                  {t.remainingQuestions(roomState.questionsRemaining, roomState.totalQuestionsPool)}
                </span>
              </div>
              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className={`text-xs leading-relaxed ${
                      ev.kind === 'goal'
                        ? 'font-bold text-white'
                        : ev.kind === 'correct'
                        ? 'text-emerald-300'
                        : ev.kind === 'wrong' || ev.kind === 'timeout'
                        ? 'text-rose-300'
                        : 'text-slate-300'
                    }`}
                  >
                    {ev.text}
                  </div>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
