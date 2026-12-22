import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, User } from 'lucide-react';
import type { AuthStatusResponse, AuthUser } from '../shared/types.ts';
import type { Lang } from '../i18n.ts';
import { PLAY_LOGO_URL } from '../constants.ts';

interface AuthGateProps {
  lang: Lang;
  authStatus: AuthStatusResponse | null;
  onAuthenticated: (token: string, user: AuthUser, updatedStatus?: AuthStatusResponse) => void;
  onGoJoinRoom: () => void;
}

export function AuthGate({
  lang,
  authStatus,
  onAuthenticated,
  onGoJoinRoom,
}: AuthGateProps) {
  const needsSetup = authStatus !== null && !authStatus.adminConfigured;
  const [displayName, setDisplayName] = useState(lang === 'ar' ? 'المعلم' : 'Teacher');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [shakeKey, setShakeKey] = useState(0);

  const isAr = lang === 'ar';

  const triggerError = (msg: string) => {
    setErrorMsg(msg);
    setShakeKey((k) => k + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      triggerError(isAr ? 'أدخل اسم المستخدم وكلمة المرور.' : 'Enter username and password.');
      return;
    }

    if (needsSetup) {
      if (password.length < 6) {
        triggerError(
          isAr ? 'كلمة المرور 6 أحرف على الأقل.' : 'Password must be at least 6 characters.'
        );
        return;
      }
      if (password !== confirmPassword) {
        triggerError(isAr ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/auth/setup-admin' : '/api/auth/login';
      const body = needsSetup
        ? { username: cleanUser, password, displayName: displayName.trim() || 'Admin' }
        : { username: cleanUser, password };

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };

      if (!resp.ok || !data.token || !data.user) {
        throw new Error(data.error || (isAr ? 'تعذر تسجيل الدخول.' : 'Sign-in failed.'));
      }

      onAuthenticated(
        data.token,
        data.user,
        needsSetup ? { adminConfigured: true, envAdminActive: false } : undefined
      );
    } catch (err) {
      triggerError(err instanceof Error ? err.message : isAr ? 'حدث خطأ.' : 'Connection error.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-[calc(100vh-4rem)] w-full items-center justify-center overflow-hidden px-4 py-12">
      <style>{`
        @keyframes agMeshDrift1 {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(48px, -36px) scale(1.12); }
        }
        @keyframes agMeshDrift2 {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(-44px, 32px) scale(1.15); }
        }
        @keyframes agGridFlow {
          0% { background-position: 0px 0px; }
          100% { background-position: 0px 56px; }
        }
        @keyframes agCardRise {
          0% { opacity: 0; transform: translateY(26px) scale(0.96); }
          100% { opacity: 1; transform: translateY(0px) scale(1); }
        }
        @keyframes agLogoPulse {
          0%, 100% { transform: translateY(0px); filter: drop-shadow(0 10px 28px rgba(0,112,209,0.52)); }
          50% { transform: translateY(-5px); filter: drop-shadow(0 16px 38px rgba(56,189,248,0.68)); }
        }
        @keyframes agShake {
          0%, 100% { transform: translateX(0px); }
          20% { transform: translateX(-8px); }
          40% { transform: translateX(8px); }
          60% { transform: translateX(-5px); }
          80% { transform: translateX(5px); }
        }
        @keyframes agShimmer {
          0% { transform: translateX(-120%); }
          100% { transform: translateX(120%); }
        }
      `}</style>

      {/* Clean Architectural Multi-Game Console Canvas (NO soccer stadium photo!) */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#03060f]">
        {/* Flowing subtle console dot/line grid */}
        <div
          style={{
            backgroundImage:
              'linear-gradient(rgba(148,163,184,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.06) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            animation: 'agGridFlow 8s linear infinite',
            maskImage: 'radial-gradient(ellipse 75% 65% at 50% 45%, black 30%, transparent 100%)',
          }}
          className="absolute inset-0"
        />

        {/* Soft Drifting Cobalt / Indigo / Cyan Mesh Glows */}
        <div
          style={{ animation: 'agMeshDrift1 11s ease-in-out infinite' }}
          className="absolute top-[6%] left-[12%] h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(0,112,209,0.36)_0%,transparent_70%)] blur-3xl"
        />
        <div
          style={{ animation: 'agMeshDrift2 13s ease-in-out infinite' }}
          className="absolute right-[10%] bottom-[4%] h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(79,70,229,0.28)_0%,rgba(56,189,248,0.14)_45%,transparent_72%)] blur-3xl"
        />
        <div className="absolute top-1/2 left-1/2 h-[320px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse,rgba(56,189,248,0.14)_0%,transparent_70%)] blur-3xl" />

        {/* Subtle Floating Console Light Beams */}
        <div className="absolute -top-24 left-[22%] h-[130%] w-[1px] rotate-[22deg] bg-gradient-to-b from-transparent via-sky-400/20 to-transparent" />
        <div className="absolute -top-24 right-[22%] h-[130%] w-[1px] -rotate-[22deg] bg-gradient-to-b from-transparent via-indigo-400/20 to-transparent" />
      </div>

      {/* Centered Ultra-Clean Frosted Glass Sign-In Card */}
      <div
        key={shakeKey}
        style={{
          animation: errorMsg
            ? 'agShake 0.4s ease-in-out'
            : 'agCardRise 0.65s cubic-bezier(0.16, 1, 0.3, 1) both',
        }}
        className="relative w-full max-w-[430px] overflow-hidden rounded-[2rem] border border-white/14 bg-[#070d1d]/76 p-7 shadow-[0_36px_110px_rgba(0,0,0,0.82)] backdrop-blur-2xl sm:p-9"
      >
        {/* Crisp Top Glow Hairline */}
        <div className="pointer-events-none absolute inset-x-10 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#5eb1ff] to-transparent shadow-[0_0_18px_rgba(94,177,255,0.8)]" />

        {/* Centered Floating Logo Only (zero "Play" text) */}
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="relative mb-5">
            <div className="pointer-events-none absolute -inset-4 rounded-full bg-[#0070d1]/25 blur-2xl" />
            <img
              src={PLAY_LOGO_URL}
              alt="Logo"
              referrerPolicy="no-referrer"
              style={{ animation: 'agLogoPulse 4s ease-in-out infinite' }}
              className="relative h-14 w-auto object-contain sm:h-16"
            />
          </div>

          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-[28px]">
            {needsSetup
              ? isAr
                ? 'إعداد الحساب الأول'
                : 'Initial Setup'
              : isAr
              ? 'تسجيل دخول المعلم'
              : 'Teacher Sign In'}
          </h1>
          <p className="mt-1.5 text-xs text-slate-400">
            {isAr
              ? 'أدخل بياناتك لبدء الجلسات التفاعلية'
              : 'Sign in to launch classroom games'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {needsSetup && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-300">
                {isAr ? 'الاسم' : 'Name'}
              </span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={40}
                className="w-full rounded-2xl border border-white/12 bg-black/45 px-4 py-3.5 text-sm text-white transition focus:border-[#5eb1ff] focus:bg-black/60 focus:shadow-[0_0_24px_rgba(0,112,209,0.3)] focus:outline-none"
              />
            </label>
          )}

          <label className="group block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300 transition group-focus-within:text-sky-300">
              {isAr ? 'اسم المستخدم' : 'Username'}
            </span>
            <div className="relative">
              <User
                className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 transition group-focus-within:text-[#5eb1ff] ${
                  isAr ? 'right-4' : 'left-4'
                }`}
              />
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={isAr ? 'اسم المستخدم' : 'Username'}
                className={`w-full rounded-2xl border border-white/12 bg-black/45 py-3.5 text-sm text-white placeholder:text-slate-500 transition focus:border-[#5eb1ff] focus:bg-black/60 focus:shadow-[0_0_24px_rgba(0,112,209,0.3)] focus:outline-none ${
                  isAr ? 'pr-11 pl-4' : 'pl-11 pr-4'
                }`}
              />
            </div>
          </label>

          <label className="group block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300 transition group-focus-within:text-sky-300">
              {isAr ? 'كلمة المرور' : 'Password'}
            </span>
            <div className="relative">
              <Lock
                className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 transition group-focus-within:text-[#5eb1ff] ${
                  isAr ? 'right-4' : 'left-4'
                }`}
              />
              <input
                type={showPw ? 'text' : 'password'}
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={`w-full rounded-2xl border border-white/12 bg-black/45 py-3.5 text-sm text-white placeholder:text-slate-500 transition focus:border-[#5eb1ff] focus:bg-black/60 focus:shadow-[0_0_24px_rgba(0,112,209,0.3)] focus:outline-none ${
                  isAr ? 'pr-11 pl-11' : 'pl-11 pr-11'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label="Toggle password visibility"
                className={`absolute top-1/2 -translate-y-1/2 cursor-pointer text-slate-500 transition hover:text-white ${
                  isAr ? 'left-4' : 'right-4'
                }`}
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          {needsSetup && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-300">
                {isAr ? 'تأكيد كلمة المرور' : 'Confirm Password'}
              </span>
              <input
                type={showPw ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-2xl border border-white/12 bg-black/45 px-4 py-3.5 text-sm text-white placeholder:text-slate-500 transition focus:border-[#5eb1ff] focus:bg-black/60 focus:shadow-[0_0_24px_rgba(0,112,209,0.3)] focus:outline-none"
              />
            </label>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-center text-xs font-medium text-rose-200">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || authStatus === null}
            className="group relative mt-2 flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-[#0070d1] via-[#2563eb] to-[#0ea5e9] px-6 py-3 text-sm font-bold text-white shadow-[0_14px_38px_rgba(0,112,209,0.5)] transition hover:scale-[1.015] hover:shadow-[0_18px_46px_rgba(56,189,248,0.58)] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span
              style={{ animation: 'agShimmer 3.2s ease-in-out infinite' }}
              className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/30 to-transparent"
            />
            {submitting && <Loader2 className="relative h-4 w-4 animate-spin" />}
            <span className="relative">
              {submitting
                ? isAr
                  ? 'جاري الدخول...'
                  : 'Signing in...'
                : needsSetup
                ? isAr
                  ? 'إنشاء الحساب'
                  : 'Create Account'
                : isAr
                ? 'دخول'
                : 'Sign In'}
            </span>
            {!submitting && (
              <ArrowRight className={`relative h-4 w-4 transition-transform group-hover:translate-x-0.5 ${isAr ? 'rotate-180 group-hover:-translate-x-0.5' : ''}`} />
            )}
          </button>
        </form>

        <div className="mt-7 flex items-center gap-3">
          <span className="h-px flex-1 bg-white/10" />
          <span className="text-[11px] text-slate-500">{isAr ? 'أو' : 'OR'}</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <button
          type="button"
          onClick={onGoJoinRoom}
          className="mt-4 flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-full border border-white/14 bg-white/[0.05] px-5 py-2.5 text-xs font-semibold text-slate-100 transition hover:border-white/38 hover:bg-white/[0.12]"
        >
          {isAr ? 'دخول الطلاب برمز الغرفة' : 'Join by Room Code'}
        </button>
      </div>
    </div>
  );
}
