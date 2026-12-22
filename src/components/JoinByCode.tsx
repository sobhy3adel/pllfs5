import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { COPY, type Lang } from '../i18n.ts';

interface JoinByCodeProps {
  lang: Lang;
  onLookupRoom: (code: string) => void;
  errorMsg: string;
}

export function JoinByCode({ lang, onLookupRoom, errorMsg }: JoinByCodeProps) {
  const t = COPY[lang];
  const [code, setCode] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.toUpperCase().trim();
    if (cleaned.length >= 4) onLookupRoom(cleaned);
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-4 py-16 sm:px-6">
      <form onSubmit={handleSubmit} className="ps-glass rounded-3xl p-7 sm:p-9">
        <h1 className="font-display text-3xl font-bold tracking-tight text-white">
          {t.joinByCodeTitle}
        </h1>
        <p className="mt-2 text-sm text-slate-400">{t.joinByCodeSub}</p>

        <input
          type="text"
          dir="ltr"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          placeholder="ABC123"
          className="mt-6 w-full rounded-2xl border border-white/15 bg-black/40 px-4 py-4 text-center font-mono text-2xl font-bold tracking-[0.28em] text-white placeholder:text-slate-600 focus:border-white focus:outline-none"
        />

        {errorMsg && (
          <div className="mt-3 rounded-xl border border-red-500/35 bg-red-500/12 px-3.5 py-2.5 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={code.trim().length < 4}
          className="mt-6 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(255,255,255,0.22)] hover:bg-slate-100 disabled:opacity-45"
        >
          {t.continueBtn}
          <ArrowRight className={`h-4 w-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
        </button>
      </form>
    </div>
  );
}
