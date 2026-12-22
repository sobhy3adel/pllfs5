import { useCallback, useEffect, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import {
  type AimPreview,
  type AuthStatusResponse,
  type AuthUser,
  type BankStatusInfo,
  type ClientRole,
  type GradeId,
  type PhysicsEvent,
  type PublicRoomState,
  type RealtimeClientConfig,
  type ReplayPayload,
  type RoomPublicSummary,
  type TeamId,
} from './shared/types.ts';
import { soundFx } from './utils/soundFx.ts';
import { COPY, type Lang } from './i18n.ts';
import { PLAY_LOGO_URL } from './constants.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { TeacherSetup } from './components/TeacherSetup.tsx';
import { BankExplorer } from './components/BankExplorer.tsx';
import { JoinByCode } from './components/JoinByCode.tsx';
import { LobbyView } from './components/LobbyView.tsx';
import { MatchArena } from './components/MatchArena.tsx';
import { IntroSplash } from './components/IntroSplash.tsx';
import type { ShotStartEvent } from './components/SoccerPitchCanvas.tsx';

type AppView = 'setup' | 'bank' | 'join' | 'room';

const SESSION_KEY_PREFIX = 'science_stars_session_';
const LANG_KEY = 'science_stars_lang';

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem(LANG_KEY) : null;
    return saved === 'ar' ? 'ar' : 'en';
  });
  const [view, setView] = useState<AppView>('setup');
  const [bankStatus, setBankStatus] = useState<BankStatusInfo | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  // Auth token & user stay strictly in React memory (never persisted to browser storage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  const [explorerGrade, setExplorerGrade] = useState<GradeId>('g4');
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [roomSummary, setRoomSummary] = useState<RoomPublicSummary | null>(null);
  const [roomState, setRoomState] = useState<PublicRoomState | null>(null);
  const [role, setRole] = useState<ClientRole | null>(null);
  const [remoteAim, setRemoteAim] = useState<AimPreview | null>(null);
  const [shotStartEvent, setShotStartEvent] = useState<ShotStartEvent | null>(null);
  const [replayData, setReplayData] = useState<ReplayPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [muted, setMuted] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return sessionStorage.getItem('play_intro_seen') !== '1';
    } catch {
      return true;
    }
  });

  const wsRef = useRef<WebSocket | null>(null);
  const sbClientRef = useRef<SupabaseClient | null>(null);
  const sbChannelRef = useRef<RealtimeChannel | null>(null);
  const lastAimSentAtRef = useRef<number>(0);
  const collisionQueueRef = useRef<PhysicsEvent[]>([]);
  const reconnectTimerRef = useRef<number | null>(null);
  const shotSeqRef = useRef(0);
  const pendingJoinRef = useRef<{
    code: string;
    role: string;
    token?: string;
    name?: string;
  } | null>(null);

  const t = COPY[lang];

  // Sync document language & direction while keeping browser auto-translate strictly disabled
  useEffect(() => {
    localStorage.setItem(LANG_KEY, lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.setAttribute('translate', 'no');
    document.documentElement.classList.add('notranslate');
  }, [lang]);

  useEffect(() => {
    const unlock = () => soundFx.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  useEffect(() => {
    fetch('/api/bank/status')
      .then((r) => r.json())
      .then((d: BankStatusInfo) => setBankStatus(d))
      .catch(() => {});

    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((d: AuthStatusResponse) => setAuthStatus(d))
      .catch(() => setAuthStatus({ adminConfigured: true, envAdminActive: false }));

    // Optional browser-safe Supabase Realtime config (public anon key only — never secret keys)
    fetch('/api/realtime/config')
      .then((r) => r.json())
      .then((cfg: RealtimeClientConfig) => {
        if (cfg.mode === 'supabase' && cfg.supabaseUrl && cfg.publishableKey && !sbClientRef.current) {
          sbClientRef.current = createClient(cfg.supabaseUrl, cfg.publishableKey, {
            auth: { persistSession: false, autoRefreshToken: false },
            realtime: { params: { eventsPerSecond: 6 } },
          });
        }
      })
      .catch(() => {});
  }, []);

  // Zero-broadcast local clock & turn timer ticking (saves ~120 Realtime messages/minute per room!)
  useEffect(() => {
    if (!roomState || roomState.paused || roomState.phase === 'LOBBY' || roomState.phase === 'FINISHED') {
      return;
    }
    const id = window.setInterval(() => {
      const now = Date.now();
      setRoomState((prev) => {
        if (!prev || prev.paused) return prev;
        let nextElapsed = prev.matchElapsedSec;
        let nextRemaining = prev.timerRemaining;
        if (prev.clockAnchorMs) {
          nextElapsed = Math.max(0, Math.floor((now - prev.clockAnchorMs) / 1000));
        }
        if (prev.timerEndsAt && (prev.phase === 'QUESTION' || prev.phase === 'AIMING')) {
          nextRemaining = Math.max(0, Math.ceil((prev.timerEndsAt - now) / 1000));
        }
        if (nextElapsed === prev.matchElapsedSec && nextRemaining === prev.timerRemaining) {
          return prev;
        }
        return { ...prev, matchElapsedSec: nextElapsed, timerRemaining: nextRemaining };
      });
    }, 500);
    return () => window.clearInterval(id);
  }, [roomState?.code, roomState?.paused, roomState?.phase, roomState?.clockAnchorMs, roomState?.timerEndsAt]);

  // Subscribe to low-usage ephemeral Supabase Realtime Broadcast channel when configured (spectator sync backup)
  useEffect(() => {
    const client = sbClientRef.current;
    if (!client || !activeRoomCode) return;

    const channel = client.channel(`play_room_${activeRoomCode.toUpperCase()}`, {
      config: { broadcast: { self: false, ack: false } },
    });

    channel.on('broadcast', { event: 'sfx' }, ({ payload }) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
      const sound = String((payload as Record<string, unknown>)?.sound || '');
      if (sound === 'shoot') soundFx.playShoot();
      else if (sound === 'correct') soundFx.playCorrect();
      else if (sound === 'wrong') soundFx.playWrong();
      else if (sound === 'goal') soundFx.playGoal();
      else if (sound === 'whistle') soundFx.playWhistle();
      else if (sound === 'replay') soundFx.playReplayWhoosh();
    });

    channel.on('broadcast', { event: 'state_sync' }, ({ payload }) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
      const nextState = (payload as { state?: PublicRoomState })?.state;
      if (nextState) setRoomState(nextState);
    });

    channel.subscribe();
    sbChannelRef.current = channel;
    return () => {
      void client.removeChannel(channel);
      if (sbChannelRef.current === channel) sbChannelRef.current = null;
    };
  }, [activeRoomCode]);

  const connectWebSocket = useCallback((joinPayload: {
    code: string;
    role: string;
    token?: string;
    name?: string;
  }) => {
    pendingJoinRef.current = joinPayload;
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'join',
          roomCode: joinPayload.code,
          role: joinPayload.role,
          token: joinPayload.token || '',
          name: joinPayload.name || '',
        })
      );
    };

    ws.onmessage = (evt) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'joined') {
        const assignedRole = msg.role as ClientRole;
        const token = String(msg.token || '');
        const state = msg.state as PublicRoomState;
        setRole(assignedRole);
        setRoomState(state);
        setErrorMsg('');
        sessionStorage.setItem(
          `${SESSION_KEY_PREFIX}${joinPayload.code}`,
          JSON.stringify({ role: assignedRole, token })
        );
      } else if (type === 'state') {
        const state = msg.state as PublicRoomState;
        setRoomState(state);
        if (msg.role) setRole(msg.role as ClientRole);
        if (state.phase !== 'AIMING') setRemoteAim(null);
        if (state.phase !== 'REPLAY') setReplayData(null);
      } else if (type === 'bodies') {
        const bodies = msg.bodies as PublicRoomState['bodies'];
        setRoomState((prev) => (prev ? { ...prev, bodies } : prev));
      } else if (type === 'shot_start') {
        const bodies = msg.bodies as PublicRoomState['bodies'];
        const puckId = String(msg.puckId || '');
        const vx = Number(msg.vx || 0);
        const vy = Number(msg.vy || 0);
        shotSeqRef.current += 1;
        setShotStartEvent({
          puckId,
          vx,
          vy,
          bodies,
          id: shotSeqRef.current,
        });
      } else if (type === 'replay_data') {
        const replay = msg.replay as ReplayPayload | undefined;
        if (replay && Array.isArray(replay.frames)) {
          setReplayData(replay);
        }
      } else if (type === 'clock') {
        const elapsedSec = Number(msg.elapsedSec);
        if (Number.isFinite(elapsedSec)) {
          setRoomState((prev) => (prev ? { ...prev, matchElapsedSec: elapsedSec } : prev));
        }
      } else if (type === 'timer') {
        const remaining = Number(msg.remaining);
        const total = Number(msg.total);
        setRoomState((prev) =>
          prev ? { ...prev, timerRemaining: remaining, timerTotal: total } : prev
        );
      } else if (type === 'aim_preview') {
        setRemoteAim((msg.preview as AimPreview | null) || null);
      } else if (type === 'physics_events') {
        const events = (msg.events as PhysicsEvent[]) || [];
        collisionQueueRef.current.push(...events);
        const loudest = events.reduce<PhysicsEvent | null>(
          (best, e) => (!best || e.intensity > best.intensity ? e : best),
          null
        );
        if (loudest) soundFx.playCollision(loudest);
      } else if (type === 'sfx') {
        const sound = String(msg.sound || '');
        if (sound === 'shoot') soundFx.playShoot();
        else if (sound === 'correct') soundFx.playCorrect();
        else if (sound === 'wrong') soundFx.playWrong();
        else if (sound === 'goal') soundFx.playGoal();
        else if (sound === 'whistle') soundFx.playWhistle();
        else if (sound === 'replay') soundFx.playReplayWhoosh();
      } else if (type === 'error') {
        setErrorMsg(String(msg.message || 'Connection error.'));
      }
    };

    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      if (pendingJoinRef.current) {
        reconnectTimerRef.current = window.setTimeout(() => {
          if (pendingJoinRef.current) {
            connectWebSocket(pendingJoinRef.current);
          }
        }, 1800);
      }
    };
  }, []);

  const openRoomByCode = useCallback(
    async (code: string) => {
      const upper = code.toUpperCase().trim();
      setErrorMsg('');
      try {
        const resp = await fetch(`/api/rooms/${encodeURIComponent(upper)}`);
        if (!resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          setErrorMsg(data.error || 'Room not found.');
          setView('join');
          return;
        }
        const summary = (await resp.json()) as RoomPublicSummary;
        setActiveRoomCode(upper);
        setRoomSummary(summary);
        setView('room');

        const savedRaw = sessionStorage.getItem(`${SESSION_KEY_PREFIX}${upper}`);
        if (savedRaw) {
          try {
            const saved = JSON.parse(savedRaw) as { role: string; token: string };
            if (saved?.token) {
              connectWebSocket({ code: upper, role: saved.role, token: saved.token });
              return;
            }
          } catch {
            // ignore
          }
        }
        setRole(null);
        setRoomState(null);
      } catch {
        setErrorMsg('Unable to reach server.');
      }
    },
    [connectWebSocket]
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      openRoomByCode(roomParam);
    }
    return () => {
      pendingJoinRef.current = null;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [openRoomByCode]);

  const handleAuthenticated = (
    token: string,
    user: AuthUser,
    updatedStatus?: AuthStatusResponse
  ) => {
    setAuthToken(token);
    setAuthUser(user);
    if (updatedStatus) setAuthStatus(updatedStatus);
    if (user.allowedGrades.length > 0) {
      setExplorerGrade(user.allowedGrades[0]);
    }
  };

  const handleSignOut = () => {
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setAuthUser(null);
    setView('setup');
  };

  const handleRoomCreated = (roomCode: string, teacherToken: string) => {
    sessionStorage.setItem(
      `${SESSION_KEY_PREFIX}${roomCode}`,
      JSON.stringify({ role: 'teacher', token: teacherToken })
    );
    window.history.replaceState({}, '', `/?room=${roomCode}`);
    setActiveRoomCode(roomCode);
    setView('room');
    connectWebSocket({ code: roomCode, role: 'teacher', token: teacherToken });
  };

  const handleJoinAsStudent = (name: string, preferredTeam: TeamId | 'auto') => {
    if (!activeRoomCode) return;
    connectWebSocket({
      code: activeRoomCode,
      role: preferredTeam === 'auto' ? 'student' : preferredTeam,
      name,
    });
  };

  const sendWs = (payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  // Throttle continuous aim drag previews to max 4Hz for ultra-low realtime usage
  const sendAimUpdate = (preview: AimPreview | null) => {
    const now = Date.now();
    if (preview !== null && now - lastAimSentAtRef.current < 240) return;
    lastAimSentAtRef.current = now;
    sendWs({ type: 'aim_update', preview });
  };

  const handleLeave = () => {
    pendingJoinRef.current = null;
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    window.history.replaceState({}, '', '/');
    setActiveRoomCode(null);
    setRoomSummary(null);
    setRoomState(null);
    setRole(null);
    setRemoteAim(null);
    setReplayData(null);
    setShotStartEvent(null);
    setErrorMsg('');
    setView('setup');
  };

  const handleCopyLink = () => {
    if (!activeRoomCode) return;
    const url = `${window.location.origin}/?room=${activeRoomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFx.muted = next;
  };

  const handleStatusChange = useCallback((s: BankStatusInfo) => {
    setBankStatus(s);
  }, []);

  const isInActiveMatch = view === 'room' && roomState && roomState.phase !== 'LOBBY';
  const requiresAuth = view === 'setup' || view === 'bank';
  const isAuthed = Boolean(authToken && authUser);

  const handleIntroDone = useCallback(() => {
    setShowIntro(false);
    try {
      sessionStorage.setItem('play_intro_seen', '1');
    } catch {
      // ignore storage errors in restricted iframes
    }
  }, []);

  return (
    <div translate="no" className="notranslate min-h-screen text-slate-100">
      {showIntro && <IntroSplash onDone={handleIntroDone} />}
      {/* Ultra-Clean Console Top Bar */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-6 border-b border-white/[0.08] bg-[#05080f]/75 px-4 backdrop-blur-2xl sm:px-8">
        <button
          type="button"
          onClick={handleLeave}
          className="flex items-center whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
          aria-label="Home"
        >
          <img
            src={PLAY_LOGO_URL}
            alt="Logo"
            referrerPolicy="no-referrer"
            className="h-9 w-auto object-contain"
          />
        </button>

        <nav className="hidden items-center gap-6 text-sm font-medium text-slate-400 md:flex">
          <button
            type="button"
            onClick={() => {
              if (view === 'room' && roomState && roomState.phase !== 'LOBBY') {
                handleLeave();
              } else {
                window.history.replaceState({}, '', '/');
                setView('setup');
              }
            }}
            className={`transition-colors hover:text-white whitespace-nowrap shrink-0 ${
              view === 'setup' ? 'text-white' : ''
            }`}
          >
            {t.navSetup}
          </button>
          <button
            type="button"
            onClick={() => setView('bank')}
            className={`transition-colors hover:text-white whitespace-nowrap shrink-0 ${
              view === 'bank' ? 'text-white' : ''
            }`}
          >
            {t.navBank}
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setView('join');
            }}
            className={`transition-colors hover:text-white whitespace-nowrap shrink-0 ${
              view === 'join' ? 'text-white' : ''
            }`}
          >
            {t.navJoin}
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {authUser && (
            <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-200 sm:flex">
              <span className="max-w-[120px] truncate font-medium">
                {authUser.displayName}
              </span>
              <span className="text-[10px] font-bold uppercase text-[#5eb1ff]">
                {authUser.role === 'admin' ? 'ADMIN' : 'TEACHER'}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="ms-1 text-slate-400 transition hover:text-rose-300"
                title={lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
            className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-slate-100 transition hover:bg-white/[0.14] whitespace-nowrap shrink-0"
            title="Switch Language"
          >
            {lang === 'en' ? 'عربي' : 'EN'}
          </button>
          <button
            type="button"
            onClick={() => {
              handleLeave();
              setView('setup');
            }}
            className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-slate-200 whitespace-nowrap shrink-0"
          >
            {t.newMatch}
          </button>
        </div>
      </header>

      {errorMsg && view === 'room' && (
        <div className="mx-auto mt-3 max-w-2xl px-4">
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-2.5 text-center text-xs text-rose-200">
            {errorMsg}
          </div>
        </div>
      )}

      <main>
        {requiresAuth && !isAuthed && (
          <AuthGate
            lang={lang}
            authStatus={authStatus}
            onAuthenticated={handleAuthenticated}
            onGoJoinRoom={() => {
              setErrorMsg('');
              setView('join');
            }}
          />
        )}

        {view === 'setup' && isAuthed && authToken && authUser && (
          <TeacherSetup
            lang={lang}
            authToken={authToken}
            user={authUser}
            bankStatus={bankStatus}
            onStatusChange={handleStatusChange}
            onRoomCreated={handleRoomCreated}
            onOpenBankExplorer={(g) => {
              setExplorerGrade(g);
              setView('bank');
            }}
          />
        )}

        {view === 'bank' && isAuthed && authToken && authUser && (
          <BankExplorer
            lang={lang}
            authToken={authToken}
            user={authUser}
            initialGrade={explorerGrade}
            bankStatus={bankStatus}
            onStatusChange={handleStatusChange}
            onCreateGameForGrade={() => setView('setup')}
          />
        )}

        {view === 'join' && (
          <JoinByCode lang={lang} onLookupRoom={openRoomByCode} errorMsg={errorMsg} />
        )}

        {view === 'room' && !isInActiveMatch && (
          <LobbyView
            lang={lang}
            roomState={roomState}
            roomSummary={roomSummary}
            role={role}
            copiedLink={copiedLink}
            onCopyLink={handleCopyLink}
            onJoinAsStudent={handleJoinAsStudent}
            onStartMatch={() => sendWs({ type: 'start_match' })}
            onTeacherAction={(action, extra) =>
              sendWs({ type: 'teacher_action', action, ...(extra || {}) })
            }
            onLeave={handleLeave}
          />
        )}

        {isInActiveMatch && roomState && role && (
          <MatchArena
            lang={lang}
            roomState={roomState}
            role={role}
            remoteAim={remoteAim}
            collisionQueueRef={collisionQueueRef}
            shotStartEvent={shotStartEvent}
            replayData={replayData}
            muted={muted}
            onToggleMute={handleToggleMute}
            onSubmitAnswer={(option) => sendWs({ type: 'submit_answer', option })}
            onShoot={(puckId, vx, vy) => sendWs({ type: 'shoot', puckId, vx, vy })}
            onXoMove={(cellIndex) => sendWs({ type: 'xo_move', cellIndex })}
            onGameAction={(kind, payload) =>
              sendWs({ type: 'game_action', kind, ...(payload || {}) })
            }
            onAimChange={sendAimUpdate}
            onTeacherAction={(action, extra) =>
              sendWs({ type: 'teacher_action', action, ...(extra || {}) })
            }
            onLeave={handleLeave}
            onCopyLink={handleCopyLink}
            copiedLink={copiedLink}
          />
        )}
      </main>
    </div>
  );
}
