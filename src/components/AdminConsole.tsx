import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  ALL_GAME_TYPES,
  GRADE_LIST,
  type ChooseQuestion,
  type GameCoversConfig,
  type GameType,
  type GradeBankSummary,
  type GradeId,
  type GradeOverrideSummary,
  type TeacherPublicRecord,
} from '../shared/types.ts';
import { GAME_META } from '../shared/gameEngines.ts';
import { GameCoverArt } from './GameCoverArt.tsx';
import type { Lang } from '../i18n.ts';

interface AdminConsoleProps {
  lang: Lang;
  authToken: string;
}

type AdminTab = 'teachers' | 'content' | 'covers';

export function AdminConsole({ lang, authToken }: AdminConsoleProps) {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<AdminTab>('teachers');

  // Shared
  const [teachers, setTeachers] = useState<TeacherPublicRecord[]>([]);
  const [overrides, setOverrides] = useState<GradeOverrideSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Create teacher form
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [allowedGrades, setAllowedGrades] = useState<GradeId[]>(['g4', 'g5', 'g6']);
  const [creating, setCreating] = useState(false);

  // Inline password reset
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');

  // Stage Content Control
  const [selectedGrade, setSelectedGrade] = useState<GradeId>('g4');
  const [gradeSummary, setGradeSummary] = useState<GradeBankSummary | null>(null);
  const [loadingGrade, setLoadingGrade] = useState(false);
  const [expandedUnits, setExpandedUnits] = useState<Record<string, boolean>>({});
  const [selectedLessonKey, setSelectedLessonKey] = useState<string>('');
  const [questions, setQuestions] = useState<ChooseQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  // Admin question edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQuestion, setEditQuestion] = useState('');
  const [editOptions, setEditOptions] = useState<string[]>([]);
  const [editAnswerIndex, setEditAnswerIndex] = useState(0);
  const [savingEdit, setSavingEdit] = useState(false);

  // Game Covers (Cloudinary)
  const [coversConfig, setCoversConfig] = useState<GameCoversConfig>({
    covers: {},
    cloudinaryCloudName: '',
    cloudinaryUploadPreset: '',
  });
  const [loadingCovers, setLoadingCovers] = useState(false);
  const [savingCovers, setSavingCovers] = useState(false);
  const [uploadingGame, setUploadingGame] = useState<GameType | null>(null);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    }),
    [authToken]
  );

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const [tResp, oResp] = await Promise.all([
        fetch('/api/admin/teachers', { headers: authHeaders() }),
        fetch('/api/admin/overrides', { headers: authHeaders() }),
      ]);
      const tData = (await tResp.json().catch(() => ({}))) as {
        teachers?: TeacherPublicRecord[];
        error?: string;
      };
      const oData = (await oResp.json().catch(() => ({}))) as {
        overrides?: GradeOverrideSummary[];
      };
      if (!tResp.ok) throw new Error(tData.error || 'Failed to load data.');
      setTeachers(tData.teachers || []);
      setOverrides(oData.overrides || []);
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Error.' });
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  const loadGradeContent = useCallback(
    async (g: GradeId, refresh = false, preserveLesson?: string) => {
      setLoadingGrade(true);
      try {
        const resp = await fetch(`/api/admin/bank/${g}${refresh ? '?refresh=1' : ''}`, {
          headers: authHeaders(),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          summary?: GradeBankSummary;
          error?: string;
        };
        if (!resp.ok || !data.summary) {
          throw new Error(data.error || 'Unable to load grade.');
        }
        setGradeSummary(data.summary);
        if (data.summary.units.length > 0) {
          setExpandedUnits((prev) =>
            Object.keys(prev).length > 0 ? prev : { [data.summary!.units[0].unit]: true }
          );
          if (preserveLesson) {
            setSelectedLessonKey(preserveLesson);
          } else {
            const firstLesson = data.summary.units[0]?.concepts[0]?.lessons[0];
            setSelectedLessonKey(firstLesson ? firstLesson.lessonKey : '');
          }
        } else {
          setSelectedLessonKey('');
          setQuestions([]);
        }
      } catch (err) {
        setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Error.' });
      } finally {
        setLoadingGrade(false);
      }
    },
    [authHeaders]
  );

  const loadLessonQuestions = useCallback(
    async (g: GradeId, lessonKey: string) => {
      if (!lessonKey) {
        setQuestions([]);
        return;
      }
      setLoadingQuestions(true);
      try {
        const resp = await fetch(
          `/api/admin/bank/${g}/questions?lessonKey=${encodeURIComponent(lessonKey)}`,
          { headers: authHeaders() }
        );
        const data = (await resp.json().catch(() => ({}))) as {
          questions?: ChooseQuestion[];
        };
        setQuestions(data.questions || []);
      } finally {
        setLoadingQuestions(false);
      }
    },
    [authHeaders]
  );

  const loadCovers = useCallback(async () => {
    setLoadingCovers(true);
    try {
      const resp = await fetch('/api/admin/covers', { headers: authHeaders() });
      const data = (await resp.json().catch(() => ({}))) as Partial<GameCoversConfig> & {
        error?: string;
      };
      if (!resp.ok) throw new Error(data.error || 'Failed to load covers.');
      setCoversConfig({
        covers: data.covers || {},
        cloudinaryCloudName: data.cloudinaryCloudName || '',
        cloudinaryUploadPreset: data.cloudinaryUploadPreset || '',
      });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Error.' });
    } finally {
      setLoadingCovers(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === 'content') {
      loadGradeContent(selectedGrade);
      setEditingId(null);
    } else if (tab === 'covers') {
      loadCovers();
    }
  }, [tab, selectedGrade, loadGradeContent, loadCovers]);

  useEffect(() => {
    if (tab === 'content' && selectedLessonKey) {
      loadLessonQuestions(selectedGrade, selectedLessonKey);
      setEditingId(null);
    }
  }, [tab, selectedGrade, selectedLessonKey, loadLessonQuestions]);

  // --- Teacher Actions ---
  const toggleNewGrade = (grade: GradeId) => {
    setAllowedGrades((prev) =>
      prev.includes(grade) ? prev.filter((g) => g !== grade) : [...prev, grade]
    );
  };

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!displayName.trim() || !username.trim() || password.length < 6) {
      setFeedback({
        ok: false,
        text: isAr
          ? 'أدخل الاسم واسم المستخدم وكلمة مرور 6 أحرف على الأقل.'
          : 'Enter display name, username, and password (min 6 chars).',
      });
      return;
    }
    if (allowedGrades.length === 0) {
      setFeedback({
        ok: false,
        text: isAr ? 'اختر صفاً واحداً على الأقل.' : 'Select at least one grade.',
      });
      return;
    }

    setCreating(true);
    try {
      const resp = await fetch('/api/admin/teachers', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          displayName: displayName.trim(),
          username: username.trim(),
          password,
          allowedGrades,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        teacher?: TeacherPublicRecord;
        error?: string;
      };
      if (!resp.ok || !data.teacher) {
        throw new Error(data.error || 'Unable to create account.');
      }
      setTeachers((prev) => [data.teacher!, ...prev]);
      setDisplayName('');
      setUsername('');
      setPassword('');
      setFeedback({
        ok: true,
        text: isAr ? `تمت إضافة ${data.teacher.displayName}.` : `Added ${data.teacher.displayName}.`,
      });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Error.' });
    } finally {
      setCreating(false);
    }
  };

  const updateTeacher = async (
    id: string,
    patch: Partial<{ allowedGrades: GradeId[]; active: boolean; password: string }>,
    msg?: string
  ) => {
    setFeedback(null);
    try {
      const resp = await fetch(`/api/admin/teachers/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        teacher?: TeacherPublicRecord;
        error?: string;
      };
      if (!resp.ok || !data.teacher) throw new Error(data.error || 'Update failed.');
      setTeachers((prev) => prev.map((t) => (t.id === id ? data.teacher! : t)));
      if (msg) setFeedback({ ok: true, text: msg });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Error.' });
    }
  };

  const handleToggleTeacherGrade = (teacher: TeacherPublicRecord, grade: GradeId) => {
    const exists = teacher.allowedGrades.includes(grade);
    const next = exists
      ? teacher.allowedGrades.filter((g) => g !== grade)
      : [...teacher.allowedGrades, grade];
    if (next.length === 0) {
      setFeedback({
        ok: false,
        text: isAr ? 'يجب إبقاء صف واحد على الأقل.' : 'Keep at least one grade.',
      });
      return;
    }
    updateTeacher(teacher.id, { allowedGrades: next });
  };

  const handleDeleteTeacher = async (teacher: TeacherPublicRecord) => {
    setFeedback(null);
    const resp = await fetch(`/api/admin/teachers/${encodeURIComponent(teacher.id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (resp.ok) {
      setTeachers((prev) => prev.filter((t) => t.id !== teacher.id));
      setFeedback({
        ok: true,
        text: isAr ? `تم حذف ${teacher.displayName}.` : `Deleted ${teacher.displayName}.`,
      });
    }
  };

  const handleSaveResetPassword = async (id: string) => {
    if (resetPassword.length < 6) {
      setFeedback({
        ok: false,
        text: isAr ? 'كلمة المرور 6 أحرف على الأقل.' : 'Min 6 characters.',
      });
      return;
    }
    await updateTeacher(
      id,
      { password: resetPassword },
      isAr ? 'تم تحديث كلمة المرور.' : 'Password updated.'
    );
    setResetId(null);
    setResetPassword('');
  };

  // --- Stage Content Control Actions ---
  const handleToggleLessonsVisibility = async (lessonKeys: string[], hidden: boolean) => {
    setFeedback(null);
    try {
      const resp = await fetch(`/api/admin/bank/${selectedGrade}/lesson-visibility`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ lessonKeys, hidden }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        summary?: GradeBankSummary;
        overrides?: GradeOverrideSummary[];
        error?: string;
      };
      if (!resp.ok) throw new Error(data.error || 'Update failed.');
      if (data.summary) setGradeSummary(data.summary);
      if (data.overrides) setOverrides(data.overrides);
      if (lessonKeys.includes(selectedLessonKey)) {
        loadLessonQuestions(selectedGrade, selectedLessonKey);
      }
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Error.' });
    }
  };

  const handleToggleQuestionVisibility = async (q: ChooseQuestion, hidden: boolean) => {
    setFeedback(null);
    try {
      const resp = await fetch(`/api/admin/bank/${selectedGrade}/question-visibility`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ questionId: q.id, hidden }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        summary?: GradeBankSummary;
        overrides?: GradeOverrideSummary[];
        error?: string;
      };
      if (!resp.ok) throw new Error(data.error || 'Update failed.');
      if (data.summary) setGradeSummary(data.summary);
      if (data.overrides) setOverrides(data.overrides);
      setQuestions((prev) =>
        prev.map((item) => (item.id === q.id ? { ...item, isHidden: hidden } : item))
      );
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Error.' });
    }
  };

  const startEdit = (q: ChooseQuestion) => {
    setEditingId(q.id);
    setEditQuestion(q.question);
    const opts = [...q.options];
    setEditOptions(opts);
    const idx = opts.findIndex(
      (opt) => opt.trim().toLowerCase() === q.answer.trim().toLowerCase()
    );
    setEditAnswerIndex(idx >= 0 ? idx : 0);
  };

  const handleSaveEdit = async (qid: string) => {
    const cleanQ = editQuestion.trim();
    const cleanOpts = editOptions.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ || cleanOpts.length < 2) return;
    const chosenAnswer = editOptions[editAnswerIndex]?.trim() || cleanOpts[0];

    setSavingEdit(true);
    try {
      const resp = await fetch(
        `/api/admin/bank/${selectedGrade}/questions/${encodeURIComponent(qid)}`,
        {
          method: 'PATCH',
          headers: authHeaders(),
          body: JSON.stringify({
            question: cleanQ,
            options: cleanOpts,
            answer: chosenAnswer,
          }),
        }
      );
      const data = (await resp.json().catch(() => ({}))) as {
        summary?: GradeBankSummary;
        error?: string;
      };
      if (!resp.ok) throw new Error(data.error || 'Save failed.');
      if (data.summary) setGradeSummary(data.summary);
      setQuestions((prev) =>
        prev.map((item) =>
          item.id === qid
            ? {
                ...item,
                question: cleanQ,
                options: cleanOpts,
                answer: chosenAnswer,
                isEdited: true,
                isHidden: false,
              }
            : item
        )
      );
      setEditingId(null);
      setFeedback({ ok: true, text: isAr ? 'تم حفظ التعديل.' : 'Saved.' });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Error.' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRestoreGrade = async (grade: GradeId) => {
    setFeedback(null);
    const resp = await fetch('/api/admin/overrides/restore', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ grade }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      overrides?: GradeOverrideSummary[];
    };
    if (resp.ok) {
      setOverrides(data.overrides || []);
      if (tab === 'content' && selectedGrade === grade) {
        loadGradeContent(grade, false, selectedLessonKey);
        loadLessonQuestions(grade, selectedLessonKey);
      }
      setFeedback({
        ok: true,
        text: isAr ? `تمت استعادة ${grade.toUpperCase()}.` : `Restored ${grade.toUpperCase()}.`,
      });
    }
  };

  // --- Game Covers (Cloudinary) Actions ---
  const handleSaveCovers = async (overrideCfg?: GameCoversConfig) => {
    setSavingCovers(true);
    setFeedback(null);
    const payload = overrideCfg || coversConfig;
    try {
      const resp = await fetch('/api/admin/covers', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = (await resp.json().catch(() => ({}))) as Partial<GameCoversConfig> & {
        error?: string;
      };
      if (!resp.ok) throw new Error(data.error || 'Failed to save covers.');
      setCoversConfig({
        covers: data.covers || {},
        cloudinaryCloudName: data.cloudinaryCloudName || '',
        cloudinaryUploadPreset: data.cloudinaryUploadPreset || '',
      });
      setFeedback({
        ok: true,
        text: isAr ? 'تم حفظ أغلفة الألعاب بنجاح.' : 'Game covers saved.',
      });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Error.' });
    } finally {
      setSavingCovers(false);
    }
  };

  const handleCloudinaryUpload = async (gt: GameType, file: File) => {
    const cloudName = coversConfig.cloudinaryCloudName.trim();
    const uploadPreset = coversConfig.cloudinaryUploadPreset.trim();
    if (!cloudName || !uploadPreset) {
      setFeedback({
        ok: false,
        text: isAr
          ? 'أدخل Cloud Name و Upload Preset (unsigned) أولاً قبل الرفع المباشر.'
          : 'Enter Cloudinary Cloud Name and unsigned Upload Preset first.',
      });
      return;
    }
    setUploadingGame(gt);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('upload_preset', uploadPreset);
      const resp = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
        { method: 'POST', body: form }
      );
      const data = (await resp.json().catch(() => ({}))) as {
        secure_url?: string;
        error?: { message?: string };
      };
      if (!resp.ok || !data.secure_url) {
        throw new Error(data.error?.message || 'Cloudinary upload failed.');
      }
      const nextCfg: GameCoversConfig = {
        ...coversConfig,
        covers: { ...coversConfig.covers, [gt]: data.secure_url },
      };
      setCoversConfig(nextCfg);
      await handleSaveCovers(nextCfg);
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Upload error.' });
    } finally {
      setUploadingGame(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 pb-16 sm:px-8">
      {/* Top Tabs */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-full border border-white/12 bg-white/[0.04] p-1">
          <button
            type="button"
            onClick={() => setTab('teachers')}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-bold transition ${
              tab === 'teachers'
                ? 'bg-white text-slate-950 shadow-[0_0_20px_rgba(255,255,255,0.2)]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            {isAr ? 'المدرسون والصلاحيات' : 'Teachers'}
          </button>
          <button
            type="button"
            onClick={() => setTab('content')}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-bold transition ${
              tab === 'content'
                ? 'bg-white text-slate-950 shadow-[0_0_20px_rgba(255,255,255,0.2)]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            {isAr ? 'التحكم في أسئلة المراحل' : 'Stage Content'}
          </button>
          <button
            type="button"
            onClick={() => setTab('covers')}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-bold transition ${
              tab === 'covers'
                ? 'bg-white text-slate-950 shadow-[0_0_20px_rgba(255,255,255,0.2)]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            {isAr ? 'أغلفة الألعاب' : 'Game Covers'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            loadOverview();
            if (tab === 'content') loadGradeContent(selectedGrade, true, selectedLessonKey);
            if (tab === 'covers') loadCovers();
          }}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-white/[0.12]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading || loadingGrade || loadingCovers ? 'animate-spin' : ''}`}
          />
          {isAr ? 'تحديث' : 'Refresh'}
        </button>
      </div>

      {feedback && (
        <div
          className={`mb-5 rounded-xl border px-4 py-2.5 text-sm ${
            feedback.ok
              ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200'
              : 'border-rose-400/40 bg-rose-500/12 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: TEACHERS */}
      {tab === 'teachers' && (
        <div className="grid gap-6 lg:grid-cols-[390px_1fr] lg:items-start">
          <section className="ps-glass rounded-3xl p-5 sm:p-6">
            <h2 className="mb-4 font-display text-lg font-bold text-white">
              {isAr ? 'إضافة مدرس' : 'Add Teacher'}
            </h2>

            <form onSubmit={handleCreateTeacher} className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-300">
                  {isAr ? 'الاسم' : 'Name'}
                </span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={40}
                  placeholder={isAr ? 'أ. أحمد علي' : 'Mr. Ahmed'}
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-white/60 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-300">
                  {isAr ? 'اسم المستخدم' : 'Username'}
                </span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  maxLength={32}
                  placeholder="ahmed_g5"
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-white/60 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-300">
                  {isAr ? 'كلمة المرور' : 'Password'}
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-white/60 focus:outline-none"
                />
              </label>

              <div>
                <span className="mb-2 block text-xs font-medium text-slate-300">
                  {isAr ? 'الصفوف المسموحة' : 'Allowed Grades'}
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {GRADE_LIST.map((g) => {
                    const selected = allowedGrades.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleNewGrade(g.id)}
                        className={`flex min-h-[38px] items-center justify-center gap-1 rounded-xl border text-xs font-bold transition ${
                          selected
                            ? 'border-white bg-[#0070d1] text-white'
                            : 'border-white/10 bg-black/25 text-slate-400 hover:text-white'
                        }`}
                      >
                        {selected && <Check className="h-3 w-3 stroke-[3]" />}
                        <span>{g.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-slate-100 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {isAr ? 'إنشاء الحساب' : 'Create Account'}
              </button>
            </form>
          </section>

          <div className="space-y-6">
            <section className="ps-glass rounded-3xl p-5 sm:p-6">
              <h2 className="mb-4 font-display text-lg font-bold text-white">
                {isAr ? `المدرسون (${teachers.length})` : `Teachers (${teachers.length})`}
              </h2>

              {teachers.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-black/20 p-8 text-center text-sm text-slate-400">
                  {isAr ? 'لا يوجد مدرسون حالياً.' : 'No teacher accounts yet.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {teachers.map((teacher) => (
                    <div
                      key={teacher.id}
                      className={`rounded-2xl border p-4 transition ${
                        teacher.active
                          ? 'border-white/12 bg-white/[0.03]'
                          : 'border-white/8 bg-black/30 opacity-65'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display text-base font-bold text-white">
                              {teacher.displayName}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                teacher.active
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              {teacher.active ? (isAr ? 'مفعل' : 'Active') : isAr ? 'معطل' : 'Off'}
                            </span>
                          </div>
                          <div className="mt-0.5 font-mono text-xs text-slate-400">
                            @{teacher.username}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setResetId(resetId === teacher.id ? null : teacher.id);
                              setResetPassword('');
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.12]"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            {isAr ? 'كلمة المرور' : 'Password'}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateTeacher(teacher.id, { active: !teacher.active })}
                            className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.12]"
                          >
                            {teacher.active ? (
                              <>
                                <UserX className="h-3.5 w-3.5 text-amber-300" />
                                {isAr ? 'إيقاف' : 'Disable'}
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5 text-emerald-300" />
                                {isAr ? 'تفعيل' : 'Enable'}
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTeacher(teacher)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-rose-500/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {GRADE_LIST.map((g) => {
                          const enabled = teacher.allowedGrades.includes(g.id);
                          return (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => handleToggleTeacherGrade(teacher, g.id)}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                enabled
                                  ? 'border-[#5eb1ff]/70 bg-[#0070d1]/30 text-white'
                                  : 'border-white/10 bg-black/25 text-slate-500 hover:text-slate-200'
                              }`}
                            >
                              {g.shortLabel}
                            </button>
                          );
                        })}
                      </div>

                      {resetId === teacher.id && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                          <input
                            type="password"
                            value={resetPassword}
                            onChange={(e) => setResetPassword(e.target.value)}
                            placeholder={isAr ? 'كلمة المرور الجديدة' : 'New password'}
                            className="min-w-[180px] flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveResetPassword(teacher.id)}
                            className="rounded-full bg-white px-4 py-2 text-xs font-bold text-slate-950"
                          >
                            {isAr ? 'حفظ' : 'Save'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="ps-glass rounded-3xl p-5 sm:p-6">
              <h2 className="mb-4 font-display text-lg font-bold text-white">
                {isAr ? 'ملخص المراحل' : 'Grade Visibility Summary'}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {overrides.map((ov) => {
                  const hasChanges =
                    ov.deletedCount > 0 || ov.editedCount > 0 || ov.hiddenLessonsCount > 0;
                  return (
                    <div
                      key={ov.grade}
                      className="rounded-2xl border border-white/10 bg-black/25 p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-lg font-bold text-white">
                          {ov.grade.toUpperCase()}
                        </span>
                        {hasChanges && (
                          <button
                            type="button"
                            onClick={() => handleRestoreGrade(ov.grade)}
                            className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25"
                          >
                            <RotateCcw className="h-3 w-3" />
                            {isAr ? 'استعادة' : 'Reset'}
                          </button>
                        )}
                      </div>
                      <div className="mt-2 space-y-1 text-xs">
                        <div className="flex justify-between text-slate-400">
                          <span>{isAr ? 'دروس مخفية:' : 'Hidden lessons:'}</span>
                          <span className="font-mono font-semibold text-sky-300">
                            {ov.hiddenLessonsCount}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>{isAr ? 'أسئلة مخفية:' : 'Hidden Qs:'}</span>
                          <span className="font-mono font-semibold text-rose-300">
                            {ov.deletedCount}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>{isAr ? 'معدّل:' : 'Edited:'}</span>
                          <span className="font-mono font-semibold text-amber-300">
                            {ov.editedCount}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: STAGE CONTENT CONTROL */}
      {tab === 'content' && (
        <div className="space-y-5">
          {/* Grade Selector */}
          <div className="flex flex-wrap gap-2">
            {GRADE_LIST.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedGrade(g.id)}
                className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                  selectedGrade === g.id
                    ? 'bg-white text-slate-950 shadow-[0_0_20px_rgba(255,255,255,0.22)]'
                    : 'border border-white/12 bg-white/[0.04] text-slate-300 hover:text-white'
                }`}
              >
                {isAr ? g.labelAr : `${g.shortLabel}`}
              </button>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-[400px_1fr] lg:items-start">
            {/* Units & Lessons Visibility Tree */}
            <div className="ps-glass max-h-[680px] space-y-2.5 overflow-y-auto rounded-3xl p-4">
              {loadingGrade ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  {isAr ? 'جاري التحميل...' : 'Loading...'}
                </div>
              ) : !gradeSummary || gradeSummary.units.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  {isAr ? 'لا توجد دروس متاحة.' : 'No lessons available.'}
                </div>
              ) : (
                gradeSummary.units.map((u) => {
                  const isExp = Boolean(expandedUnits[u.unit]);
                  const unitKeys = u.concepts.flatMap((c) => c.lessons.map((l) => l.lessonKey));
                  const allHidden = u.concepts.every((c) =>
                    c.lessons.every((l) => l.hiddenFromTeachers)
                  );

                  return (
                    <div
                      key={u.unit}
                      className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]"
                    >
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedUnits((prev) => ({ ...prev, [u.unit]: !prev[u.unit] }))
                          }
                          className="flex min-w-0 flex-1 items-center gap-2 text-start"
                        >
                          {isExp ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                          ) : (
                            <ChevronRight
                              className={`h-4 w-4 shrink-0 text-slate-400 ${
                                isAr ? 'rotate-180' : ''
                              }`}
                            />
                          )}
                          <span dir="auto" className="truncate text-xs font-bold text-white">
                            {u.unit}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleLessonsVisibility(unitKeys, !allHidden)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                            allHidden
                              ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                              : 'bg-white/10 text-slate-200 hover:bg-white/20'
                          }`}
                        >
                          {allHidden ? (
                            <>
                              <Eye className="h-3 w-3" />
                              {isAr ? 'إظهار الكل' : 'Show Unit'}
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3 w-3" />
                              {isAr ? 'إخفاء الوحدة' : 'Hide Unit'}
                            </>
                          )}
                        </button>
                      </div>

                      {isExp && (
                        <div className="space-y-2.5 border-t border-white/8 px-3 py-2.5">
                          {u.concepts.map((c) => (
                            <div key={c.concept} className="space-y-1">
                              <div dir="auto" className="px-1 text-[11px] font-semibold text-sky-300/90">
                                {c.concept}
                              </div>
                              {c.lessons.map((l) => {
                                const active = selectedLessonKey === l.lessonKey;
                                const hidden = Boolean(l.hiddenFromTeachers);
                                return (
                                  <div
                                    key={l.lessonKey}
                                    className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 transition ${
                                      active
                                        ? 'bg-[#0070d1]/35 text-white'
                                        : hidden
                                        ? 'bg-rose-500/10 text-slate-400'
                                        : 'hover:bg-white/[0.06] text-slate-200'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setSelectedLessonKey(l.lessonKey)}
                                      className="flex min-w-0 flex-1 items-center justify-between gap-2 text-start text-xs"
                                    >
                                      <span
                                        dir="auto"
                                        className={`truncate ${hidden ? 'line-through opacity-70' : ''}`}
                                      >
                                        {l.lesson}
                                      </span>
                                      <span className="shrink-0 font-mono text-[10px] opacity-80">
                                        {l.chooseCount}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleLessonsVisibility([l.lessonKey], !hidden)
                                      }
                                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                                        hidden
                                          ? 'border-rose-400/40 bg-rose-500/20 text-rose-200 hover:bg-rose-500/35'
                                          : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/30'
                                      }`}
                                      title={
                                        hidden
                                          ? isAr
                                            ? 'إظهار للمدرسين'
                                            : 'Show to teachers'
                                          : isAr
                                          ? 'إخفاء عن المدرسين'
                                          : 'Hide from teachers'
                                      }
                                    >
                                      {hidden ? (
                                        <EyeOff className="h-3.5 w-3.5" />
                                      ) : (
                                        <Eye className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Questions List with Per-Question Show/Hide & Edit */}
            <div className="space-y-3">
              {loadingQuestions ? (
                <div className="ps-glass rounded-3xl p-12 text-center text-sm text-slate-400">
                  {isAr ? 'جاري التحميل...' : 'Loading...'}
                </div>
              ) : questions.length === 0 ? (
                <div className="ps-glass rounded-3xl p-12 text-center text-sm text-slate-400">
                  {isAr ? 'اختر درساً للتحكم في أسئلته.' : 'Select a lesson to manage its questions.'}
                </div>
              ) : (
                questions.map((q, idx) => {
                  const isEditing = editingId === q.id;
                  const hidden = Boolean(q.isHidden);
                  const lessonHidden = Boolean(q.hiddenByLesson);

                  return (
                    <div
                      key={q.id}
                      className={`ps-glass rounded-2xl p-5 transition ${
                        hidden || lessonHidden ? 'opacity-65 border-rose-500/30' : ''
                      }`}
                    >
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-slate-400">
                          <span className="font-mono">#{idx + 1}</span>
                          {lessonHidden && (
                            <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                              {isAr ? 'الدرس مخفي' : 'Lesson Hidden'}
                            </span>
                          )}
                          {hidden && (
                            <span className="rounded-full bg-rose-500/25 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                              {isAr ? 'مخفي عن المدرسين' : 'Hidden'}
                            </span>
                          )}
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
                              onClick={() => handleToggleQuestionVisibility(q, !hidden)}
                              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                                hidden
                                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                  : 'border-rose-400/35 bg-rose-500/12 text-rose-200 hover:bg-rose-500/25'
                              }`}
                            >
                              {hidden ? (
                                <>
                                  <Eye className="h-3 w-3" />
                                  {isAr ? 'إظهار' : 'Show'}
                                </>
                              ) : (
                                <>
                                  <EyeOff className="h-3 w-3" />
                                  {isAr ? 'إخفاء' : 'Hide'}
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEdit(q)}
                              className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.12]"
                            >
                              <Pencil className="h-3 w-3" />
                              {isAr ? 'تعديل' : 'Edit'}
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
                                  name={`adm-ans-${q.id}`}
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
                          <div className="flex justify-end gap-2">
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
                              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-slate-950"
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
                          <div className="grid gap-2 sm:grid-cols-2">
                            {q.options.map((opt, oi) => {
                              const correct =
                                opt.trim().toLowerCase() === q.answer.trim().toLowerCase();
                              return (
                                <div
                                  key={oi}
                                  dir="auto"
                                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
                                    correct
                                      ? 'border-emerald-400/55 bg-emerald-500/12 font-semibold text-emerald-100'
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
      )}
      {/* TAB 3: GAME COVERS (CLOUDINARY) */}
      {tab === 'covers' && (
        <div className="space-y-6">
          {/* Cloudinary Configuration Card */}
          <section className="ps-glass rounded-3xl p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0070d1]/20 text-[#5eb1ff]">
                  <Cloud className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    {isAr ? 'إعدادات Cloudinary' : 'Cloudinary Settings'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {isAr
                      ? 'ارفع صوراً مباشرة باستخدام Unsigned Upload Preset أو الصق رابط Cloudinary لكل لعبة بالأسفل.'
                      : 'Upload images directly with an unsigned Upload Preset, or paste any Cloudinary URL per game below.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={savingCovers}
                onClick={() => handleSaveCovers()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-white px-6 py-2 text-xs font-bold text-slate-950 shadow-[0_0_24px_rgba(255,255,255,0.2)] transition hover:bg-slate-100 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingCovers
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : isAr
                  ? 'حفظ التغييرات'
                  : 'Save Changes'}
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-300">
                  Cloud Name
                </span>
                <input
                  type="text"
                  dir="ltr"
                  value={coversConfig.cloudinaryCloudName}
                  onChange={(e) =>
                    setCoversConfig((prev) => ({
                      ...prev,
                      cloudinaryCloudName: e.target.value,
                    }))
                  }
                  placeholder="your-cloud-name"
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-white/60 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-300">
                  Upload Preset (unsigned)
                </span>
                <input
                  type="text"
                  dir="ltr"
                  value={coversConfig.cloudinaryUploadPreset}
                  onChange={(e) =>
                    setCoversConfig((prev) => ({
                      ...prev,
                      cloudinaryUploadPreset: e.target.value,
                    }))
                  }
                  placeholder="ml_default"
                  className="w-full rounded-xl border border-white/12 bg-black/35 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-white/60 focus:outline-none"
                />
              </label>
            </div>
          </section>

          {/* 8 Game Cover Cards */}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ALL_GAME_TYPES.map((gt) => {
              const meta = GAME_META[gt];
              const customUrl = coversConfig.covers[gt] || '';
              const isUploading = uploadingGame === gt;
              return (
                <div
                  key={gt}
                  className="ps-glass flex flex-col overflow-hidden rounded-2xl"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-[#070d18]">
                    <GameCoverArt
                      gameType={gt}
                      customUrl={customUrl}
                      alt={isAr ? meta.nameAr : meta.nameEn}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-3">
                      <span className="truncate font-display text-sm font-bold text-white drop-shadow">
                        {isAr ? meta.nameAr : meta.nameEn}
                      </span>
                      {customUrl && (
                        <span className="rounded-full bg-[#0070d1]/85 px-2 py-0.5 text-[10px] font-bold text-white">
                          {isAr ? 'مخصص' : 'Custom'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col gap-3 p-3.5">
                    <input
                      type="url"
                      dir="ltr"
                      value={customUrl}
                      onChange={(e) =>
                        setCoversConfig((prev) => ({
                          ...prev,
                          covers: { ...prev.covers, [gt]: e.target.value },
                        }))
                      }
                      placeholder="https://res.cloudinary.com/..."
                      className="w-full rounded-xl border border-white/12 bg-black/35 px-3 py-2 font-mono text-[11px] text-white placeholder:text-slate-500 focus:border-white/60 focus:outline-none"
                    />

                    <div className="mt-auto flex items-center gap-2">
                      <label
                        className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-2 text-[11px] font-semibold text-white transition hover:bg-white/[0.14] ${
                          isUploading ? 'pointer-events-none opacity-60' : ''
                        }`}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {isUploading
                            ? isAr
                              ? 'جاري الرفع...'
                              : 'Uploading...'
                            : isAr
                            ? 'رفع صورة'
                            : 'Upload'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              void handleCloudinaryUpload(gt, file);
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>

                      {customUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setCoversConfig((prev) => {
                              const next = { ...prev.covers };
                              delete next[gt];
                              return { ...prev, covers: next };
                            })
                          }
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-slate-300 transition hover:bg-rose-500/20 hover:text-rose-200"
                          title={isAr ? 'استعادة الافتراضي' : 'Reset to default'}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
