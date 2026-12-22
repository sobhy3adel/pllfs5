import { useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  ExternalLink,
  Play,
  UserMinus,
  Users,
  ArrowLeft,
} from 'lucide-react';
import type {
  ClientRole,
  PublicRoomState,
  RoomPublicSummary,
  TeamId,
} from '../shared/types.ts';
import { GAME_META } from '../shared/gameEngines.ts';
import { COPY, type Lang } from '../i18n.ts';

interface LobbyViewProps {
  lang: Lang;
  roomState: PublicRoomState | null;
  roomSummary: RoomPublicSummary | null;
  role: ClientRole | null;
  copiedLink: boolean;
  onCopyLink: () => void;
  onJoinAsStudent: (name: string, preferredTeam: TeamId | 'auto') => void;
  onStartMatch: () => void;
  onTeacherAction: (action: string, extra?: Record<string, unknown>) => void;
  onLeave: () => void;
}

export function LobbyView({
  lang,
  roomState,
  roomSummary,
  role,
  copiedLink,
  onCopyLink,
  onJoinAsStudent,
  onStartMatch,
  onTeacherAction,
  onLeave,
}: LobbyViewProps) {
  const t = COPY[lang];
  const [studentName, setStudentName] = useState('');
  const [preferredTeam, setPreferredTeam] = useState<TeamId | 'auto'>('auto');

  if (!role && roomSummary) {
    const t1Free = !roomSummary.team1Occupied;
    const t2Free = !roomSummary.team2Occupied;
    const bothFull = !t1Free && !t2Free;

    return (
      <div className="mx-auto flex w-full max-w-xl flex-col px-4 py-12 sm:px-6">
        <div className="ps-glass rounded-3xl p-7 sm:p-9">
          <div className="mb-1 text-xs font-semibold text-sky-300">
            {t.joinRoomCodeSub(roomSummary.code)}
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            {t.joinHeading}
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            {lang === 'ar'
              ? GAME_META[roomSummary.gameType]?.nameAr
              : GAME_META[roomSummary.gameType]?.nameEn}{' '}
            · {roomSummary.gradeLabelAr} · {t.firstTo(roomSummary.goalsToWin)}
          </p>

          {roomSummary.lessonLabels.length > 0 && (
            <div className="mt-4 rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-xs text-slate-300">
              <div className="mb-1 font-semibold text-white">{t.lessonsLabel}</div>
              <div dir="auto" className="leading-relaxed">
                {roomSummary.lessonLabels.slice(0, 4).join(' · ')}
                {roomSummary.lessonLabels.length > 4
                  ? ` (+${roomSummary.lessonLabels.length - 4})`
                  : ''}
              </div>
            </div>
          )}

          <div className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-300">
                {t.studentName}
              </span>
              <input
                type="text"
                placeholder={t.studentNamePlaceholder}
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                maxLength={24}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && studentName.trim()) {
                    onJoinAsStudent(
                      studentName.trim(),
                      roomSummary.gameType === 'millionaire'
                        ? t1Free
                          ? 'team1'
                          : 'auto'
                        : preferredTeam
                    );
                  }
                }}
                className="w-full rounded-xl border border-white/15 bg-black/35 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-white focus:outline-none"
              />
            </label>

            <div>
              <span className="mb-2 block text-xs font-medium text-slate-300">
                {roomSummary.gameType === 'millionaire'
                  ? lang === 'ar'
                    ? 'مقعد المتسابق'
                    : 'Contestant Seat'
                  : t.chooseTeam}
              </span>
              <div className={`grid gap-3 ${roomSummary.gameType === 'millionaire' ? 'grid-cols-1' : 'grid-cols-2'}`}>
                <button
                  type="button"
                  disabled={!t1Free}
                  onClick={() => setPreferredTeam('team1')}
                  className={`rounded-2xl border px-3 py-3.5 text-center text-sm font-semibold transition-all ${
                    preferredTeam === 'team1' && t1Free
                      ? 'border-white bg-[#0070d1]/35 text-white shadow-[0_0_0_1px_rgba(255,255,255,0.65)]'
                      : !t1Free
                      ? 'border-white/8 bg-white/[0.02] text-slate-500 cursor-not-allowed'
                      : 'border-white/12 bg-black/25 text-slate-200 hover:border-white/40'
                  }`}
                >
                  <div>{roomSummary.team1Name}</div>
                  <div className="mt-0.5 text-[11px] font-normal text-slate-400">
                    {t1Free ? t.seatOpen : t.seatTaken(roomSummary.team1PlayerName || '')}
                  </div>
                </button>

                {roomSummary.gameType !== 'millionaire' && (
                  <button
                    type="button"
                    disabled={!t2Free}
                    onClick={() => setPreferredTeam('team2')}
                    className={`rounded-2xl border px-3 py-3.5 text-center text-sm font-semibold transition-all ${
                      preferredTeam === 'team2' && t2Free
                        ? 'border-white bg-rose-600/35 text-white shadow-[0_0_0_1px_rgba(255,255,255,0.65)]'
                        : !t2Free
                        ? 'border-white/8 bg-white/[0.02] text-slate-500 cursor-not-allowed'
                        : 'border-white/12 bg-black/25 text-slate-200 hover:border-white/40'
                    }`}
                  >
                    <div>{roomSummary.team2Name}</div>
                    <div className="mt-0.5 text-[11px] font-normal text-slate-400">
                      {roomSummary.vsSystem
                        ? lang === 'ar'
                          ? 'النظام'
                          : 'System'
                        : t2Free
                        ? t.seatOpen
                        : t.seatTaken(roomSummary.team2PlayerName || '')}
                    </div>
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={!studentName.trim()}
              onClick={() =>
                onJoinAsStudent(
                  studentName.trim(),
                  roomSummary.gameType === 'millionaire'
                    ? t1Free
                      ? 'team1'
                      : 'auto'
                    : bothFull
                    ? 'auto'
                    : preferredTeam
                )
              }
              className="flex min-h-[50px] w-full items-center justify-center rounded-full bg-white px-6 py-3 text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(255,255,255,0.22)] hover:bg-slate-100 disabled:opacity-45"
            >
              {roomSummary.gameType === 'millionaire'
                ? t1Free
                  ? t.enterPitch
                  : t.enterSpectator
                : bothFull
                ? t.enterSpectator
                : t.enterPitch}
            </button>

            <button
              type="button"
              onClick={onLeave}
              className="w-full py-2 text-center text-xs text-slate-400 hover:text-white"
            >
              {t.backHome}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!roomState) {
    return (
      <div className="py-24 text-center text-sm text-slate-400">
        Connecting to lobby...
      </div>
    );
  }

  const { code, players, settings } = roomState;
  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?room=${code}` : `/?room=${code}`;

  const canStart =
    (Boolean(players.team1) && Boolean(players.team2)) ||
    (settings.allowSinglePlayerStart && (Boolean(players.team1) || Boolean(players.team2)));

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <div className="ps-glass rounded-3xl p-6 sm:p-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <p className="text-xs font-semibold text-sky-300">
              {role === 'teacher'
                ? t.lobbyTeacherTag
                : role === 'team1'
                ? settings.team1Name
                : role === 'team2'
                ? settings.team2Name
                : t.lobbySpectatorTag}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {role === 'teacher'
                ? settings.vsSystem || settings.gameType === 'millionaire'
                  ? lang === 'ar'
                    ? 'شارك الرابط مع الطالب'
                    : 'Share This Link With the Student'
                  : t.lobbyTitleTeacher
                : t.lobbyTitleStudent}
            </h1>
            <p className="mt-1.5 text-xs text-slate-400">
              {settings.gameType === 'millionaire'
                ? `${settings.grade.toUpperCase()} · ${roomState.totalQuestionsPool} Q · ${
                    lang === 'ar' ? 'لاعب واحد فقط' : 'Solo Contestant'
                  }`
                : `${settings.grade.toUpperCase()} · ${roomState.totalQuestionsPool} Q · ${t.firstTo(settings.goalsToWin)}${
                    settings.vsSystem ? (lang === 'ar' ? ' · ضد النظام' : ' · vs System') : ''
                  }`}
            </p>
          </div>

          <div className="text-center">
            <div className="text-[11px] font-medium text-slate-400">{t.roomCode}</div>
            <div className="font-mono text-3xl font-bold tracking-[0.18em] text-white tabular-nums">
              {code}
            </div>
          </div>
        </div>

        {role === 'teacher' && (
          <div className="mb-6 rounded-2xl border border-[#0070d1]/35 bg-[#0070d1]/12 p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                readOnly
                dir="ltr"
                value={shareUrl}
                className="min-w-0 flex-1 rounded-full border border-white/15 bg-black/40 px-4 py-2 font-mono text-xs text-slate-100"
              />
              <button
                type="button"
                onClick={onCopyLink}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedLink ? t.copied : t.copyLink}
              </button>
              <a
                href={shareUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white hover:bg-white/[0.14] whitespace-nowrap shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {t.openStudentTab}
              </a>
            </div>
          </div>
        )}

        <div className={`mb-6 grid gap-4 ${settings.gameType === 'millionaire' ? 'grid-cols-1' : 'sm:grid-cols-2'}`}>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#3898ff]/35 bg-[#0070d1]/15 p-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0070d1] font-display text-lg font-bold text-white shadow-lg">
                1
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-sky-300">{settings.team1Name}</div>
                <div className="truncate text-base font-bold text-white">
                  {players.team1 ? players.team1.name : t.waitingStudent}
                </div>
                {players.team1 && (
                  <div className="text-[11px] text-slate-300">
                    {players.team1.connected ? t.connected : t.disconnected}
                  </div>
                )}
              </div>
            </div>

            {role === 'teacher' && players.team1 && (
              <button
                type="button"
                onClick={() => onTeacherAction('kick_player', { team: 'team1' })}
                className="rounded-full border border-white/12 bg-white/5 p-2 text-slate-300 hover:bg-red-500/25 hover:text-red-200"
              >
                <UserMinus className="h-4 w-4" />
              </button>
            )}
          </div>

          {settings.gameType !== 'millionaire' && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-600/12 p-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose-600 font-display text-lg font-bold text-white shadow-lg">
                  {settings.vsSystem ? <Cpu className="h-5 w-5" /> : '2'}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-rose-300">{settings.team2Name}</div>
                  <div className="truncate text-base font-bold text-white">
                    {settings.vsSystem
                      ? lang === 'ar'
                        ? 'النظام (جاهز)'
                        : 'System (Ready)'
                      : players.team2
                      ? players.team2.name
                      : t.waitingStudent}
                  </div>
                  {!settings.vsSystem && players.team2 && (
                    <div className="text-[11px] text-slate-300">
                      {players.team2.connected ? t.connected : t.disconnected}
                    </div>
                  )}
                </div>
              </div>

              {role === 'teacher' && players.team2 && !settings.vsSystem && (
                <button
                  type="button"
                  onClick={() => onTeacherAction('kick_player', { team: 'team2' })}
                  className="rounded-full border border-white/12 bg-white/5 p-2 text-slate-300 hover:bg-red-500/25 hover:text-red-200"
                >
                  <UserMinus className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="mb-6 text-xs text-slate-400">
          <span className="font-semibold text-slate-200">{t.lessonsLabel}: </span>
          <span dir="auto">{settings.lessonLabels.join(' · ')}</span>
        </div>

        {role === 'teacher' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
            {settings.gameType === 'millionaire' ? (
              <span className="inline-flex items-center gap-2 text-xs font-medium text-amber-300">
                {lang === 'ar'
                  ? 'لاعب واحد فقط — تحدي فردي بدون منافس'
                  : 'Solo contestant — no opponent'}
              </span>
            ) : settings.vsSystem ? (
              <span className="inline-flex items-center gap-2 text-xs font-medium text-sky-300">
                <Cpu className="h-4 w-4" />
                {lang === 'ar'
                  ? 'يدخل طالب واحد فقط للبدء ضد النظام'
                  : '1 student joins to start vs System'}
              </span>
            ) : (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={settings.allowSinglePlayerStart}
                  onChange={(e) =>
                    onTeacherAction('toggle_single_demo', { value: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#0070d1]"
                />
                <span>{t.soloDemo}</span>
              </label>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onLeave}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-5 py-2 text-sm font-medium text-slate-200 hover:bg-white/[0.12] whitespace-nowrap"
              >
                <ArrowLeft className={`h-4 w-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={!canStart}
                onClick={onStartMatch}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-7 py-2.5 text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(255,255,255,0.28)] transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                {t.startMatch}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between border-t border-white/10 pt-4 text-xs text-slate-400">
            <span className="inline-flex items-center gap-2">
              <Users className="h-4 w-4 text-[#3898ff]" />
              {roomState.teacherConnected ? t.hostConnected : t.waitingHost}
            </span>
            <button type="button" onClick={onLeave} className="hover:text-white">
              {t.leave}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
