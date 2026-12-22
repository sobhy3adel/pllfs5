import { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, RefreshCw, Trash2, X } from 'lucide-react';
import {
  GRADE_LIST,
  type AuthUser,
  type BankStatusInfo,
  type ChooseQuestion,
  type GradeBankSummary,
  type GradeId,
} from '../shared/types.ts';
import { COPY, type Lang } from '../i18n.ts';

interface BankExplorerProps {
  lang: Lang;
  authToken: string;
  user: AuthUser;
  initialGrade: GradeId;
  bankStatus: BankStatusInfo | null;
  onStatusChange: (status: BankStatusInfo) => void;
  onCreateGameForGrade: () => void;
}

export function BankExplorer({
  lang,
  authToken,
  user,
  initialGrade,
  onStatusChange,
  onCreateGameForGrade,
}: BankExplorerProps) {
  const t = COPY[lang];
  const isAr = lang === 'ar';
  const availableGrades = useMemo(
    () =>
      user.role === 'admin'
        ? GRADE_LIST
        : GRADE_LIST.filter((g) => user.allowedGrades.includes(g.id)),
    [user]
  );

  const [grade, setGrade] = useState<GradeId>(() => {
    if (availableGrades.some((g) => g.id === initialGrade)) return initialGrade;
    return availableGrades[0]?.id || 'g4';
  });
  const [summary, setSummary] = useState<GradeBankSummary | null>(null);
  const [selectedLessonKey, setSelectedLessonKey] = useState<string>('');
  const [questions, setQuestions] = useState<ChooseQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Inline Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQuestion, setEditQuestion] = useState('');
  const [editOptions, setEditOptions] = useState<string[]>([]);
  const [editAnswerIndex, setEditAnswerIndex] = useState<number>(0);
  const [savingEdit, setSavingEdit] = useState(false);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    }),
    [authToken]
  );

  useEffect(() => {
    if (availableGrades.length > 0 && !availableGrades.some((g) => g.id === grade)) {
      setGrade(availableGrades[0].id);
    }
  }, [availableGrades, grade]);

  const fetchSummary = async (g: GradeId, refresh = false, preserveLessonKey?: string) => {
    setLoading(true);
    try {
      const resp = await fetch(`/api/bank/${g}${refresh ? '?refresh=1' : ''}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await resp.json()) as {
        summary?: GradeBankSummary;
        status?: BankStatusInfo;
        error?: string;
      };
      if (data.status) onStatusChange(data.status);
      if (!resp.ok) {
        setActionMsg({ ok: false, text: data.error || (isAr ? 'تعذر التحميل.' : 'Unable to load.') });
        return;
      }
      if (data.summary) {
        setSummary(data.summary);
        if (preserveLessonKey) {
          setSelectedLessonKey(preserveLessonKey);
        } else {
          const firstLesson =
            data.summary.units[0]?.concepts[0]?.lessons.find((l) => l.chooseCount > 0) || null;
          setSelectedLessonKey(firstLesson ? firstLesson.lessonKey : '');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (availableGrades.some((g) => g.id === grade)) {
      fetchSummary(grade);
      setEditingId(null);
    }
  }, [grade, authToken]);

  useEffect(() => {
    if (!selectedLessonKey) {
      setQuestions([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/bank/${grade}/questions?lessonKey=${encodeURIComponent(selectedLessonKey)}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((r) => r.json())
      .then((d: { questions?: ChooseQuestion[] }) => {
        if (!cancelled) setQuestions(d.questions || []);
      })
      .catch(() => {
        if (!cancelled) setQuestions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [grade, selectedLessonKey, authToken]);

  const startEdit = (q: ChooseQuestion) => {
    setEditingId(q.id);
    setEditQuestion(q.question);
    const opts = [...q.options];
    setEditOptions(opts);
    const idx = opts.findIndex(
      (opt) => opt.trim().toLowerCase() === q.answer.trim().toLowerCase()
    );
    setEditAnswerIndex(idx >= 0 ? idx : 0);
    setActionMsg(null);
  };

  const handleSaveEdit = async (qid: string) => {
    const cleanQ = editQuestion.trim();
    const cleanOpts = editOptions.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ || cleanOpts.length < 2) {
      setActionMsg({
        ok: false,
        text: isAr
          ? 'يجب إدخال نص السؤال وخيارين على الأقل.'
          : 'Question text and at least two options are required.',
      });
      return;
    }
    const chosenAnswer = editOptions[editAnswerIndex]?.trim() || cleanOpts[0];

    setSavingEdit(true);
    setActionMsg(null);
    try {
      const resp = await fetch(
        `/api/bank/${grade}/questions/${encodeURIComponent(qid)}`,
        {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({
            question: cleanQ,
            options: cleanOpts,
            answer: chosenAnswer,
          }),
        }
      );
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        summary?: GradeBankSummary;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || (isAr ? 'تعذر حفظ التعديل.' : 'Unable to save.'));
      }
      if (data.summary) setSummary(data.summary);
      setQuestions((prev) =>
        prev.map((item) =>
          item.id === qid
            ? {
                ...item,
                question: cleanQ,
                options: cleanOpts,
                answer: chosenAnswer,
                isEdited: true,
              }
            : item
        )
      );
      setEditingId(null);
      setActionMsg({
        ok: true,
        text: isAr ? 'تم حفظ التعديل بنجاح.' : 'Changes saved.',
      });
    } catch (err) {
      setActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : isAr ? 'تعذر الحفظ.' : 'Save failed.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteQuestion = async (q: ChooseQuestion) => {
    setActionMsg(null);
    try {
      const resp = await fetch(
        `/api/bank/${grade}/questions/${encodeURIComponent(q.id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        summary?: GradeBankSummary;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || (isAr ? 'تعذر الحذف.' : 'Unable to remove.'));
      }
      if (data.summary) setSummary(data.summary);
      setQuestions((prev) => prev.filter((item) => item.id !== q.id));
      setActionMsg({
        ok: true,
        text: isAr ? 'تم حذف السؤال.' : 'Question removed.',
      });
    } catch (err) {
      setActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : isAr ? 'تعذر الحذف.' : 'Remove failed.',
      });
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1380px] px-4 py-6 pb-16 sm:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            {t.bankTitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchSummary(grade, true, selectedLessonKey)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white hover:bg-white/[0.12] whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {t.refresh}
          </button>
          <button
            type="button"
            onClick={onCreateGameForGrade}
            className="inline-flex min-h-[40px] items-center rounded-full bg-white px-5 py-2 text-xs font-bold text-slate-950 hover:bg-slate-100 whitespace-nowrap"
          >
            {t.newMatch}
          </button>
        </div>
      </div>

      {actionMsg && (
        <div
          className={`mb-5 rounded-xl border px-4 py-3 text-sm ${
            actionMsg.ok
              ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200'
              : 'border-red-400/40 bg-red-500/12 text-red-200'
          }`}
        >
          {actionMsg.text}
        </div>
      )}

      <div className="mb-5 flex flex-wrap gap-2">
        {availableGrades.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setGrade(g.id)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
              grade === g.id
                ? 'bg-white text-slate-950 shadow-[0_0_20px_rgba(255,255,255,0.22)]'
                : 'border border-white/12 bg-white/[0.04] text-slate-300 hover:border-white/35 hover:text-white'
            }`}
          >
            {lang === 'ar'
              ? g.labelAr
              : g.shortLabel + ' · ' + g.labelEn.replace(' Science', '').replace(' Integrated Sciences', '')}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[360px_1fr] lg:items-start">
        <div className="ps-glass max-h-[600px] space-y-2.5 overflow-y-auto rounded-3xl p-4">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span>{t.totalChooseLabel(summary?.totalChoose ?? 0)}</span>
          </div>
          {summary && summary.units.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-400">{t.noUnitsHint}</div>
          )}
          {summary?.units.map((u) => (
            <div key={u.unit} className="space-y-1.5 border-b border-white/8 pb-3 last:border-b-0">
              <div dir="auto" className="text-xs font-bold text-white">
                {u.unit}
              </div>
              {u.concepts.map((c) => (
                <div key={c.concept} className="space-y-1 ps-2">
                  <div dir="auto" className="text-[11px] font-medium text-sky-300/90">
                    {c.concept}
                  </div>
                  {c.lessons.map((l) => {
                    const active = selectedLessonKey === l.lessonKey;
                    return (
                      <button
                        key={l.lessonKey}
                        type="button"
                        onClick={() => setSelectedLessonKey(l.lessonKey)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-xs transition-colors ${
                          active
                            ? 'bg-[#0070d1] font-semibold text-white'
                            : 'text-slate-300 hover:bg-white/[0.07]'
                        }`}
                      >
                        <span dir="auto" className="truncate">
                          {l.lesson}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums opacity-80">
                          {l.chooseCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="space-y-3">
          {questions.length === 0 ? (
            <div className="ps-glass rounded-3xl p-12 text-center text-sm text-slate-400">
              {t.selectLessonPreview}
            </div>
          ) : (
            questions.map((q, idx) => {
              const isEditing = editingId === q.id;
              return (
                <div key={q.id} className="ps-glass rounded-2xl p-5">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums">#{idx + 1}</span>
                      {q.isEdited && (
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          {isAr ? 'معدّل' : 'Edited'}
                        </span>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(q)}
                          className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-white/[0.12]"
                        >
                          <Pencil className="h-3 w-3" />
                          {isAr ? 'تعديل' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q)}
                          className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/12 px-3 py-1 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/25"
                        >
                          <Trash2 className="h-3 w-3" />
                          {isAr ? 'حذف' : 'Delete'}
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="space-y-3">
                      <textarea
                        dir="auto"
                        rows={2}
                        value={editQuestion}
                        onChange={(e) => setEditQuestion(e.target.value)}
                        className="w-full rounded-xl border border-white/20 bg-black/45 p-3 text-sm text-white focus:border-[#3898ff] focus:outline-none"
                      />
                      <div className="grid gap-2 sm:grid-cols-2">
                        {editOptions.map((opt, oi) => (
                          <div
                            key={oi}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${
                              editAnswerIndex === oi
                                ? 'border-emerald-400/65 bg-emerald-500/12'
                                : 'border-white/10 bg-black/30'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`ans-${q.id}`}
                              checked={editAnswerIndex === oi}
                              onChange={() => setEditAnswerIndex(oi)}
                              className="h-3.5 w-3.5 accent-emerald-400"
                            />
                            <input
                              type="text"
                              dir="auto"
                              value={opt}
                              onChange={(e) =>
                                setEditOptions((prev) =>
                                  prev.map((p, pi) => (pi === oi ? e.target.value : p))
                                )
                              }
                              className="min-w-0 flex-1 bg-transparent text-xs text-white focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs text-slate-300 hover:bg-white/10"
                        >
                          <X className="h-3.5 w-3.5" />
                          {isAr ? 'إلغاء' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => handleSaveEdit(q.id)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-slate-200 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {isAr ? 'حفظ' : 'Save'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div
                        dir="auto"
                        className="mb-3 text-sm font-semibold leading-relaxed text-white sm:text-base"
                      >
                        {q.question}
                      </div>
                      {q.image && (
                        <img
                          src={q.image}
                          alt="Question diagram"
                          referrerPolicy="no-referrer"
                          className="mb-3 max-h-40 rounded-xl border border-white/10 bg-white/95 p-2 object-contain"
                        />
                      )}
                      <div className="grid gap-2 sm:grid-cols-2">
                        {q.options.map((opt, oi) => {
                          const correct =
                            opt.trim().toLowerCase() === q.answer.trim().toLowerCase();
                          return (
                            <div
                              key={oi}
                              dir="auto"
                              className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                                correct
                                  ? 'border-emerald-400/60 bg-emerald-500/15 font-semibold text-emerald-100'
                                  : 'border-white/8 bg-black/25 text-slate-300'
                              }`}
                            >
                              <span>{opt}</span>
                              {correct && (
                                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
