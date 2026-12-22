import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Lock, LogOut, User } from 'lucide-react';
import type { AuthStatusResponse, AuthUser } from './shared/types.ts';
import { AdminConsole } from './components/AdminConsole.tsx';
import type { Lang } from './i18n.ts';
import { PLAY_LOGO_URL } from './constants.ts';

const LANG_KEY = 'science_stars_admin_lang';

export function AdminApp() {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem(LANG_KEY) : null;
    return saved === 'en' ? 'en' : 'ar';
  });
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  // Token lives strictly in memory
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  // Login / First-run setup form
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isAr = lang === 'ar';
  const needsSetup = authStatus !== null && !authStatus.adminConfigured;

  useEffect(() => {
    localStorage.setItem(LANG_KEY, lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
    document.documentElement.setAttribute('translate', 'no');
    document.documentElement.classList.add('notranslate');
  }, [lang, isAr]);

  useEffect(() => {
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((d: AuthStatusResponse) => setAuthStatus(d))
      .catch(() => setAuthStatus({ adminConfigured: true, envAdminActive: false }));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setErrorMsg(isAr ? 'أدخل اسم المستخدم وكلمة المرور.' : 'Enter username and password.');
      return;
    }

    if (needsSetup) {
      if (password.length < 6) {
        setErrorMsg(
          isAr ? 'كلمة المرور 6 أحرف على الأقل.' : 'Password must be at least 6 characters.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg(isAr ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.');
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
        throw new Error(data.error || (isAr ? 'بيانات الدخول غير صحيحة.' : 'Invalid credentials.'));
      }

      if (data.user.role !== 'admin') {
        throw new Error(
          isAr ? 'هذه اللوحة مخصصة للإدارة فقط.' : 'Admin account required.'
        );
      }

      setAuthToken(data.token);
      setAuthUser(data.user);
      if (needsSetup) {
        setAuthStatus({ adminConfigured: true, envAdminActive: false });
      }
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : isAr ? 'حدث خطأ.' : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = () => {
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setAuthUser(null);
  };

  return (
    <div translate="no" className="notranslate min-h-screen text-slate-100">
      {/* Standalone Admin Header */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-white/[0.08] bg-[#05080f]/85 px-4 backdrop-blur-2xl sm:px-8">
        <div className="flex items-center gap-3 whitespace-nowrap">
          <img
            src={PLAY_LOGO_URL}
            alt="Logo"
            referrerPolicy="no-referrer"
            className="h-8 w-auto object-contain"
          />
          <span className="h-5 w-px bg-white/15" aria-hidden="true" />
          <span className="font-display text-sm font-bold tracking-tight text-slate-200">
            {isAr ? 'الإدارة' : 'Admin'}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {authUser && (
            <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-200 sm:flex">
              <span className="font-medium">{authUser.displayName}</span>
              <button
                type="button"
                onClick={handleSignOut}
                className="ms-1 text-slate-400 transition hover:text-rose-300"
                title={isAr ? 'تسجيل الخروج' : 'Sign Out'}
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
            className="rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-slate-100 transition hover:bg-white/[0.14]"
          >
            {isAr ? 'EN' : 'عربي'}
          </button>
        </div>
      </header>

      <main>
        {!authToken || !authUser ? (
          <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md items-center justify-center px-4 py-12">
            <div className="ps-glass w-full rounded-[2rem] p-7 sm:p-9">
              <div className="mb-6 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0070d1]/20 text-[#5eb1ff]">
                  <KeyRound className="h-6 w-6" />
                </div>
                <h1 className="font-display text-2xl font-bold text-white">
                  {needsSetup
                    ? isAr
                      ? 'إعداد حساب الإدارة'
                      : 'Create Admin Account'
                    : isAr
                    ? 'دخول الإدارة'
                    : 'Admin Sign In'}
                </h1>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {needsSetup && (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-slate-300">
                      {isAr ? 'الاسم' : 'Display Name'}
                    </span>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      maxLength={40}
                      placeholder={isAr ? 'المشرف' : 'Admin'}
                      className="w-full rounded-xl border border-white/12 bg-black/35 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-[#3898ff] focus:outline-none"
                    />
                  </label>
                )}

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    {isAr ? 'اسم المستخدم' : 'Username'}
                  </span>
                  <div className="relative">
                    <User
                      className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 ${
                        isAr ? 'right-3.5' : 'left-3.5'
                      }`}
                    />
                    <input
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="admin"
                      className={`w-full rounded-xl border border-white/12 bg-black/35 py-3 text-sm text-white placeholder:text-slate-500 focus:border-[#3898ff] focus:outline-none ${
                        isAr ? 'pr-10 pl-4' : 'pl-10 pr-4'
                      }`}
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    {isAr ? 'كلمة المرور' : 'Password'}
                  </span>
                  <div className="relative">
                    <Lock
                      className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 ${
                        isAr ? 'right-3.5' : 'left-3.5'
                      }`}
                    />
                    <input
                      type="password"
                      autoComplete={needsSetup ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`w-full rounded-xl border border-white/12 bg-black/35 py-3 text-sm text-white placeholder:text-slate-500 focus:border-[#3898ff] focus:outline-none ${
                        isAr ? 'pr-10 pl-4' : 'pl-10 pr-4'
                      }`}
                    />
                  </div>
                </label>

                {needsSetup && (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-slate-300">
                      {isAr ? 'تأكيد كلمة المرور' : 'Confirm Password'}
                    </span>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-white/12 bg-black/35 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-[#3898ff] focus:outline-none"
                    />
                  </label>
                )}

                {errorMsg && (
                  <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-2.5 text-xs text-rose-200">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || authStatus === null}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-slate-950 transition hover:bg-slate-100 disabled:opacity-50"
                >
                  <span>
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
                  <ArrowRight className={`h-4 w-4 ${isAr ? 'rotate-180' : ''}`} />
                </button>
              </form>
            </div>
          </div>
        ) : (
          <AdminConsole lang={lang} authToken={authToken} />
        )}
      </main>
    </div>
  );
}
