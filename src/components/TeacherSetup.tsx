import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  Play,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import {
  ALL_GAME_TYPES,
  GRADE_LIST,
  type AuthUser,
  type BankStatusInfo,
  type GameCoversConfig,
  type GameType,
  type GradeBankSummary,
  type GradeId,
} from '../shared/types.ts';
import { GAME_META } from '../shared/gameEngines.ts';
import { COPY, type Lang } from '../i18n.ts';
import { GameCoverArt } from './GameCoverArt.tsx';

interface TeacherSetupProps {
  lang: Lang;
  authToken: string;
  user: AuthUser;
  bankStatus: BankStatusInfo | null;
  onStatusChange: (status: BankStatusInfo) => void;
  onRoomCreated: (roomCode: string, teacherToken: string) => void;
  onOpenBankExplorer: (grade: GradeId) => void;
}

interface GradeCountItem {
  grade: GradeId;
  totalChoose: number;
  source: 'supabase' | 'imported' | 'sample';
}

export function TeacherSetup({
  lang,
  authToken,
  user,
  onStatusChange,
  onRoomCreated,
  onOpenBankExplorer,
}: TeacherSetupProps) {
  const t = COPY[lang];
  const isAr = lang === 'ar';
  const setupBladeRef = useRef<HTMLDivElement | null>(null);

  const availableGrades = useMemo(
    () =>
      user.role === 'admin'
        ? GRADE_LIST
        : GRADE_LIST.filter((g) => user.allowedGrades.includes(g.id)),
    [user]
  );

  const [gameType, setGameType] = useState<GameType>('soccer');
  const [customCovers, setCustomCovers] = useState<Partial<Record<GameType, string>>>({});
  const [vsSystem, setVsSystem] = useState(false);

  const [grade, setGrade] = useState<GradeId>(() => availableGrades[0]?.id || 'g4');
  const [gradeCounts, setGradeCounts] = useState<Record<string, GradeCountItem>>({});
  const [summary, setSummary] = useState<GradeBankSummary | null>(null);
  const [loadingBank, setLoadingBank] = useState(false);
  const [bankError, setBankError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLessonKeys, setSelectedLessonKeys] = useState<string[]>([]);
  const [expandedUnits, setExpandedUnits] = useState<Record<string, boolean>>({});
  const [goalsToWin, setGoalsToWin] = useState(3);
  const [questionTimeSec, setQuestionTimeSec] = useState(25);
  const [shotTimeSec, setShotTimeSec] = useState(25);
  const [team1Name, setTeam1Name] = useState<string>(t.team1Default);
  const [team2Name, setTeam2Name] = useState<string>(t.team2Default);
  const [allowSinglePlayerStart, setAllowSinglePlayerStart] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  useEffect(() => {
    if (availableGrades.length > 0 && !availableGrades.some((g) => g.id === grade)) {
      setGrade(availableGrades[0].id);
    }
  }, [availableGrades, grade]);

  // Fetch admin-managed Cloudinary cover overrides
  useEffect(() => {
    fetch('/api/games/covers')
      .then((r) => r.json())
      .then((d: Partial<GameCoversConfig>) => {
        if (d.covers) setCustomCovers(d.covers);
      })
      .catch(() => {});
  }, []);

  // Load live choose counts across allowed grades
  useEffect(() => {
    fetch('/api/bank/overview', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((r) => r.json())
      .then((d: { counts?: GradeCountItem[]; status?: BankStatusInfo }) => {
        if (d.status) onStatusChange(d.status);
        if (Array.isArray(d.counts)) {
          const map: Record<string, GradeCountItem> = {};
          for (const item of d.counts) map[item.grade] = item;
          setGradeCounts(map);
        }
      })
      .catch(() => {});
  }, [authToken, onStatusChange]);

  const loadGradeBank = async (g: GradeId, refresh = false) => {
    setLoadingBank(true);
    setBankError('');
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
      if (!resp.ok || !data.summary) {
        throw new Error(data.error || 'Unable to load question bank.');
      }
      setSummary(data.summary);
      setGradeCounts((prev) => ({
        ...prev,
        [g]: {
          grade: g,
          totalChoose: data.summary!.totalChoose,
          source: data.summary!.source,
        },
      }));
      if (data.summary.units.length > 0) {
        const firstUnit = data.summary.units[0];
        setExpandedUnits({ [firstUnit.unit]: true });
        const keys = firstUnit.concepts.flatMap((c) =>
          c.lessons.filter((l) => l.chooseCount > 0).map((l) => l.lessonKey)
        );
        setSelectedLessonKeys(keys);
      } else {
        setSelectedLessonKeys([]);
      }
    } catch (err) {
      setBankError(err instanceof Error ? err.message : 'Unable to reach server.');
      setSummary(null);
      setSelectedLessonKeys([]);
    } finally {
      setLoadingBank(false);
    }
  };

  useEffect(() => {
    if (availableGrades.some((g) => g.id === grade)) {
      loadGradeBank(grade);
    }
  }, [grade, authToken]);

  const filteredUnits = useMemo(() => {
    if (!summary) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return summary.units;
    return summary.units
      .map((u) => {
        const unitMatches = u.unit.toLowerCase().includes(q);
        const concepts = u.concepts
          .map((c) => {
            const conceptMatches = c.concept.toLowerCase().includes(q);
            const lessons = c.lessons.filter(
              (l) => unitMatches || conceptMatches || l.lesson.toLowerCase().includes(q)
            );
            return lessons.length > 0 ? { ...c, lessons } : null;
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x));
        return concepts.length > 0 ? { ...u, concepts } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [summary, searchQuery]);

  const selectedCount = useMemo(() => {
    if (!summary) return 0;
    const set = new Set(selectedLessonKeys);
    let total = 0;
    for (const u of summary.units) {
      for (const c of u.concepts) {
        for (const l of c.lessons) {
          if (set.has(l.lessonKey)) total += l.chooseCount;
        }
      }
    }
    return total;
  }, [summary, selectedLessonKeys]);

  const toggleLesson = (key: string) => {
    setSelectedLessonKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const toggleUnitSelection = (unitName: string) => {
    if (!summary) return;
    const unit = summary.units.find((u) => u.unit === unitName);
    if (!unit) return;
    const unitKeys = unit.concepts.flatMap((c) =>
      c.lessons.filter((l) => l.chooseCount > 0).map((l) => l.lessonKey)
    );
    const allSelected = unitKeys.every((k) => selectedLessonKeys.includes(k));
    if (allSelected) {
      setSelectedLessonKeys((prev) => prev.filter((k) => !unitKeys.includes(k)));
    } else {
      setSelectedLessonKeys((prev) => Array.from(new Set([...prev, ...unitKeys])));
    }
  };

  const selectAllLessons = () => {
    if (!summary) return;
    const all = summary.units.flatMap((u) =>
      u.concepts.flatMap((c) =>
        c.lessons.filter((l) => l.chooseCount > 0).map((l) => l.lessonKey)
      )
    );
    setSelectedLessonKeys(all);
  };

  const handleSelectGame = (gt: GameType) => {
    setGameType(gt);
    if (gt === 'tug' || gt === 'millionaire') {
      setVsSystem(false);
    }
  };

  const isSoloMillionaire = gameType === 'millionaire';

  const handleCreateRoom = async () => {
    if (selectedLessonKeys.length === 0 || selectedCount === 0) {
      setCreateError(t.pickLessonErr);
      setupBladeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    setCreating(true);
    setCreateError('');
    try {
      const resp = await fetch('/api/rooms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          gameType,
          grade,
          lessonKeys: selectedLessonKeys,
          goalsToWin,
          questionTimeSec,
          shotTimeSec,
          team1Name:
            team1Name.trim() ||
            (isSoloMillionaire
              ? isAr
                ? 'المتسابق'
                : 'Contestant'
              : gameType === 'xo'
              ? 'Team X'
              : t.team1Default),
          team2Name: isSoloMillionaire
            ? ''
            : vsSystem
            ? isAr
              ? 'النظام'
              : 'System'
            : team2Name.trim() || (gameType === 'xo' ? 'Team O' : t.team2Default),
          allowSinglePlayerStart: isSoloMillionaire || vsSystem ? true : allowSinglePlayerStart,
          vsSystem: isSoloMillionaire ? false : vsSystem,
        }),
      });
      const data = (await resp.json()) as {
        roomCode?: string;
        teacherToken?: string;
        error?: string;
      };
      if (!resp.ok || !data.roomCode || !data.teacherToken) {
        throw new Error(data.error || 'Unable to create match room.');
      }
      onRoomCreated(data.roomCode, data.teacherToken);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create match room.');
    } finally {
      setCreating(false);
    }
  };

  const activeMeta = GAME_META[gameType];
  const activeGradeMeta = GRADE_LIST.find((g) => g.id === grade);

  return (
    <div className="relative min-h-[calc(100vh-4rem)] w-full overflow-x-clip">
      {/* Full-Bleed Dynamic Ambient Backdrop matching the selected game cover */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div
          key={gameType}
          className="absolute inset-0 scale-105 transition-opacity duration-700"
        >
          <GameCoverArt
            gameType={gameType}
            customUrl={customCovers[gameType]}
            alt=""
            priority
            className="opacity-55"
          />
        </div>
        {/* Deep cinematic console vignettes so foreground cards & copy always stay razor-sharp */}
        <div
          className={`absolute inset-0 ${
            isAr
              ? 'bg-gradient-to-l from-[#04070e]/95 via-[#050914]/76 to-[#04070e]/45'
              : 'bg-gradient-to-r from-[#04070e]/95 via-[#050914]/76 to-[#04070e]/45'
          }`}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#04070e]/65 via-transparent to-[#05080f]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,rgba(0,112,209,0.22),transparent_65%)]" />
      </div>

      <div className="mx-auto w-full max-w-[1440px] px-4 pb-16 pt-6 sm:px-8 sm:pt-7">
        {/* Instant 8-Game Library Grid — all games visible immediately with ZERO slow scrolling! */}
        <section className="mb-8">
          <div className="mb-3 flex items-center justify-between gap-4">
            <span className="text-xs font-semibold tracking-wide text-slate-200/90">
              {isAr ? 'اختر اللعبة' : 'Choose a Game'}
            </span>
            <span className="text-[11px] font-medium text-slate-400">
              {isAr ? `${ALL_GAME_TYPES.length} ألعاب جاهزة` : `${ALL_GAME_TYPES.length} Games Ready`}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {ALL_GAME_TYPES.map((gt) => {
              const meta = GAME_META[gt];
              const active = gameType === gt;
              return (
                <button
                  key={gt}
                  type="button"
                  onClick={() => handleSelectGame(gt)}
                  className={`group relative aspect-[16/9] w-full cursor-pointer overflow-hidden rounded-2xl bg-[#0a1222] text-start transition-all duration-200 focus:outline-none ${
                    active
                      ? 'console-cover-card-active ring-2 ring-white shadow-[0_14px_40px_rgba(0,112,209,0.48)] -translate-y-0.5'
                      : 'border border-white/12 opacity-85 hover:-translate-y-1 hover:border-white/50 hover:opacity-100 hover:shadow-[0_16px_38px_rgba(0,0,0,0.65)]'
                  }`}
                >
                  <GameCoverArt
                    gameType={gt}
                    customUrl={customCovers[gt]}
                    alt={isAr ? meta.nameAr : meta.nameEn}
                    priority={active}
                    className="transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />

                  {active && (
                    <span className="absolute top-2.5 end-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-slate-950 shadow-lg">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  )}

                  <div className="absolute inset-x-0 bottom-0 p-3 sm:p-3.5">
                    <div className="truncate font-display text-sm font-bold tracking-tight text-white drop-shadow sm:text-[15px]">
                      {isAr ? meta.nameAr : meta.nameEn}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Game Showcase Hero (clean title + mode toggle + primary Launch CTA) */}
        <section className="mb-8 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <h1 className="font-display text-4xl font-bold tracking-tight text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)] sm:text-6xl">
              {isAr ? activeMeta.nameAr : activeMeta.nameEn}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-200/90 drop-shadow sm:text-base">
              {isAr ? activeMeta.taglineAr : activeMeta.taglineEn}
            </p>

            {/* Primary Console Action Bar */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={creating || selectedCount === 0}
                onClick={handleCreateRoom}
                className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-full bg-white px-8 py-3 text-sm font-bold text-slate-950 shadow-[0_0_32px_rgba(255,255,255,0.28)] transition hover:scale-[1.02] hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:scale-100"
              >
                <Play className="h-4 w-4 fill-current" />
                {creating ? t.creating : isAr ? 'بدء المباراة' : 'Start Match'}
              </button>

              {/* Mode Selector: Solo for Millionaire, or 2 Students vs Student against System */}
              {isSoloMillionaire ? (
                <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/45 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 backdrop-blur-xl">
                  <Users className="h-3.5 w-3.5" />
                  {isAr ? 'لاعب واحد فقط — تحدي المليون الفردي' : 'Solo Mode — 1 Contestant Only'}
                </div>
              ) : (
                <>
                  <div className="inline-flex rounded-full border border-white/18 bg-black/45 p-1 backdrop-blur-xl">
                    <button
                      type="button"
                      onClick={() => setVsSystem(false)}
                      className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                        !vsSystem
                          ? 'bg-white text-slate-950 shadow'
                          : 'text-slate-200 hover:text-white'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5" />
                      {isAr ? 'طالب ضد طالب' : 'Student vs Student'}
                    </button>
                    <button
                      type="button"
                      disabled={gameType === 'tug'}
                      onClick={() => gameType !== 'tug' && setVsSystem(true)}
                      className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                        gameType === 'tug'
                          ? 'cursor-not-allowed text-slate-500 opacity-50'
                          : vsSystem
                          ? 'bg-[#0070d1] text-white shadow-[0_0_16px_rgba(0,112,209,0.55)]'
                          : 'text-slate-200 hover:text-white'
                      }`}
                    >
                      <Cpu className="h-3.5 w-3.5" />
                      {isAr ? 'طالب ضد النظام' : 'Student vs System'}
                    </button>
                  </div>
                  {gameType === 'tug' && (
                    <span className="text-[11px] font-medium text-amber-300/90">
                      {isAr
                        ? 'شد الحبل متاحة لطالبين مباشرة فقط'
                        : 'Tug of War is 2-student live duel only'}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Minimal active match preview summary */}
          <div className="ps-glass flex shrink-0 items-center gap-6 rounded-2xl px-5 py-3.5">
            <div>
              <div className="text-[11px] font-medium text-slate-400">
                {isAr ? 'الصف' : 'Grade'}
              </div>
              <div className="mt-0.5 font-display text-lg font-bold text-white">
                {activeGradeMeta
                  ? isAr
                    ? activeGradeMeta.labelAr
                    : activeGradeMeta.shortLabel
                  : grade.toUpperCase()}
              </div>
            </div>
            <span className="h-8 w-px bg-white/12" aria-hidden="true" />
            <div>
              <div className="text-[11px] font-medium text-slate-400">
                {isAr ? 'الأسئلة المختارة' : 'Questions'}
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-white">
                {selectedCount}
              </div>
            </div>
            <span className="h-8 w-px bg-white/12" aria-hidden="true" />
            <div>
              <div className="text-[11px] font-medium text-slate-400">
                {isAr ? 'النمط' : 'Mode'}
              </div>
              <div className="mt-0.5 text-sm font-bold text-sky-300">
                {isSoloMillionaire
                  ? isAr
                    ? 'لاعب واحد'
                    : 'Solo'
                  : vsSystem
                  ? isAr
                    ? 'ضد النظام'
                    : 'vs System'
                  : isAr
                  ? 'مباشر 1×1'
                  : '1v1 Live'}
              </div>
            </div>
          </div>
        </section>

        {/* Horizontal Grade Strip */}
        <section ref={setupBladeRef} className="mb-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-sm font-semibold tracking-wide text-slate-200">
              {t.selectGrade}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenBankExplorer(grade)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-black/35 px-3.5 py-1.5 text-xs font-medium text-slate-100 backdrop-blur-md transition hover:bg-white/15 whitespace-nowrap"
              >
                {t.browseQuestions}
              </button>
              <button
                type="button"
                onClick={() => loadGradeBank(grade, true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-black/35 px-3.5 py-1.5 text-xs font-medium text-slate-100 backdrop-blur-md transition hover:bg-white/15 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingBank ? 'animate-spin' : ''}`} />
                {t.refresh}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {availableGrades.map((g) => {
              const active = grade === g.id;
              const info = gradeCounts[g.id];
              const count = info?.totalChoose;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGrade(g.id)}
                  className={`flex flex-col items-start justify-between rounded-2xl p-3.5 text-start backdrop-blur-xl ${
                    active ? 'ps-tile-active' : 'ps-tile'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-display text-xl font-bold text-white">
                      {g.shortLabel}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-sky-200/90">
                      {count !== undefined ? count : '—'}
                    </span>
                  </div>
                  <div className="mt-2.5 w-full truncate text-xs font-medium text-slate-200">
                    {isAr
                      ? g.labelAr
                      : g.labelEn.replace(' Science', '').replace(' Integrated Sciences', '')}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Split Dark Translucent Blade: Lessons Picker + Match Configuration */}
        <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr] lg:items-start">
          {/* Left Blade: Units & Lessons */}
          <section className="ps-glass rounded-3xl p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  {t.selectLessons}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {t.selectedSummary(selectedLessonKeys.length, selectedCount)}
                </p>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={selectAllLessons}
                  className="font-semibold text-[#5eb1ff] transition-colors hover:text-white whitespace-nowrap"
                >
                  {t.selectAll}
                </button>
                <span className="text-white/15">|</span>
                <button
                  type="button"
                  onClick={() => setSelectedLessonKeys([])}
                  className="font-medium text-slate-400 transition-colors hover:text-white whitespace-nowrap"
                >
                  {t.clearAll}
                </button>
              </div>
            </div>

            <div className="relative mb-4">
              <Search
                className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 ${
                  isAr ? 'right-3.5' : 'left-3.5'
                }`}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchLessons}
                className={`w-full rounded-xl border border-white/10 bg-black/35 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-white/50 focus:outline-none ${
                  isAr ? 'pr-10 pl-4' : 'pl-10 pr-4'
                }`}
              />
            </div>

            {loadingBank ? (
              <div className="py-16 text-center text-sm text-slate-400">
                {isAr ? 'جاري التحميل...' : 'Loading...'}
              </div>
            ) : bankError ? (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
                {bankError}
              </div>
            ) : !summary || filteredUnits.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-10 text-center">
                <p className="text-sm text-slate-300">{t.noQuestionsGrade}</p>
              </div>
            ) : (
              <div className="max-h-[400px] space-y-2.5 overflow-y-auto pr-1">
                {filteredUnits.map((unit) => {
                  const isExpanded =
                    Boolean(expandedUnits[unit.unit]) || Boolean(searchQuery.trim());
                  const unitKeys = unit.concepts.flatMap((c) =>
                    c.lessons.filter((l) => l.chooseCount > 0).map((l) => l.lessonKey)
                  );
                  const allUnitChecked =
                    unitKeys.length > 0 &&
                    unitKeys.every((k) => selectedLessonKeys.includes(k));

                  return (
                    <div
                      key={unit.unit}
                      className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]"
                    >
                      <div className="flex items-center justify-between gap-3 px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedUnits((prev) => ({
                              ...prev,
                              [unit.unit]: !prev[unit.unit],
                            }))
                          }
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-start"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                          ) : (
                            <ChevronRight
                              className={`h-4 w-4 shrink-0 text-slate-400 ${
                                isAr ? 'rotate-180' : ''
                              }`}
                            />
                          )}
                          <span dir="auto" className="truncate text-sm font-semibold text-white">
                            {unit.unit}
                          </span>
                        </button>

                        <div className="flex shrink-0 items-center gap-3">
                          <span className="font-mono text-xs tabular-nums text-slate-400">
                            {unit.chooseCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleUnitSelection(unit.unit)}
                            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              allUnitChecked
                                ? 'bg-[#0070d1] text-white'
                                : 'bg-white/10 text-slate-200 hover:bg-white/20'
                            }`}
                          >
                            {allUnitChecked ? t.selectedUnit : t.selectUnit}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="space-y-3 border-t border-white/8 px-4 py-3">
                          {unit.concepts.map((concept) => (
                            <div key={concept.concept}>
                              <div
                                dir="auto"
                                className="mb-1.5 text-[11px] font-semibold tracking-wide text-sky-300/90"
                              >
                                {concept.concept}
                              </div>
                              <div className="space-y-1.5">
                                {concept.lessons.map((lesson) => {
                                  const checked = selectedLessonKeys.includes(lesson.lessonKey);
                                  const disabled = lesson.chooseCount === 0;
                                  return (
                                    <button
                                      key={lesson.lessonKey}
                                      type="button"
                                      disabled={disabled}
                                      onClick={() => toggleLesson(lesson.lessonKey)}
                                      className={`flex min-h-[42px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-start transition-all ${
                                        checked
                                          ? 'border-white/75 bg-[#0070d1]/25 text-white shadow-[0_0_0_1px_rgba(255,255,255,0.2)]'
                                          : disabled
                                          ? 'cursor-not-allowed border-transparent bg-white/[0.01] text-slate-500'
                                          : 'border-white/8 bg-black/20 text-slate-200 hover:border-white/25 hover:bg-white/[0.06]'
                                      }`}
                                    >
                                      <div className="flex min-w-0 flex-1 items-center gap-3">
                                        <span
                                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                            checked
                                              ? 'border-white bg-white text-slate-950'
                                              : 'border-slate-500'
                                          }`}
                                        >
                                          {checked && <Check className="h-3 w-3 stroke-[3]" />}
                                        </span>
                                        <span
                                          dir="auto"
                                          className="truncate text-xs font-medium sm:text-[13px]"
                                        >
                                          {lesson.lesson}
                                        </span>
                                      </div>
                                      <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400">
                                        {lesson.chooseCount}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right Blade: Match Configuration */}
          <section className="ps-glass rounded-3xl p-5 sm:p-6">
            <h2 className="font-display text-xl font-bold text-white">
              {t.matchSettings}
            </h2>
            <p className="mt-1 mb-5 text-xs text-slate-400">
              {isSoloMillionaire
                ? isAr
                  ? 'يدخل متسابق واحد فقط ويصعد سلّم الجوائز المكون من 15 سؤالاً حتى المليون.'
                  : 'One contestant joins and climbs the 15-question ladder to $1,000,000.'
                : vsSystem
                ? isAr
                  ? 'يدخل طالب واحد ويجيب عن الأسئلة، والنظام يرد عليه تلقائياً.'
                  : 'One student joins and answers questions while the System plays back automatically.'
                : t.matchSettingsSub}
            </p>

            <div className="space-y-4">
              <div className={`grid grid-cols-1 gap-3 ${vsSystem || isSoloMillionaire ? '' : 'sm:grid-cols-2'}`}>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-sky-300">
                    {isSoloMillionaire
                      ? isAr
                        ? 'اسم المتسابق'
                        : 'Contestant Name'
                      : vsSystem
                      ? isAr
                        ? 'اسم الطالب / الفريق'
                        : 'Player / Team'
                      : t.team1Label}
                  </span>
                  <input
                    type="text"
                    value={team1Name}
                    onChange={(e) => setTeam1Name(e.target.value)}
                    maxLength={28}
                    className="w-full rounded-xl border border-white/12 bg-black/40 px-3.5 py-2.5 text-sm text-white focus:border-white/70 focus:outline-none"
                  />
                </label>

                {!vsSystem && !isSoloMillionaire && (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-rose-300">
                      {t.team2Label}
                    </span>
                    <input
                      type="text"
                      value={team2Name}
                      onChange={(e) => setTeam2Name(e.target.value)}
                      maxLength={28}
                      className="w-full rounded-xl border border-white/12 bg-black/40 px-3.5 py-2.5 text-sm text-white focus:border-white/70 focus:outline-none"
                    />
                  </label>
                )}
              </div>

              {isSoloMillionaire ? (
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-200">
                  {isAr
                    ? '15 سؤالاً متدرجاً ($100 إلى $1,000,000) · محطات آمنة عند $1,000 و$32,000'
                    : '15 tiered questions ($100 to $1,000,000) · Safe havens at $1,000 & $32,000'}
                </div>
              ) : (
                <div>
                  <span className="mb-2 block text-xs font-medium text-slate-300">
                    {isAr ? activeMeta.shortGoalAr : activeMeta.shortGoalEn}
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {[2, 3, 5, 7].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setGoalsToWin(n)}
                        className={`min-h-[42px] rounded-xl border font-mono text-sm font-bold tabular-nums transition-all ${
                          goalsToWin === n
                            ? 'border-white bg-white text-slate-950 shadow-[0_0_20px_rgba(255,255,255,0.28)]'
                            : 'border-white/10 bg-black/30 text-slate-300 hover:border-white/35'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    {t.questionTimer}
                  </span>
                  <select
                    value={questionTimeSec}
                    onChange={(e) => setQuestionTimeSec(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/12 bg-[#0b1323] px-3 py-2.5 text-sm font-medium text-white focus:border-white/70 focus:outline-none"
                  >
                    {[15, 20, 25, 30, 45, 60].map((s) => (
                      <option key={s} value={s}>
                        {t.seconds(s)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    {isAr ? activeMeta.shortTimerAr : activeMeta.shortTimerEn}
                  </span>
                  <select
                    value={shotTimeSec}
                    onChange={(e) => setShotTimeSec(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/12 bg-[#0b1323] px-3 py-2.5 text-sm font-medium text-white focus:border-white/70 focus:outline-none"
                  >
                    {[15, 20, 25, 35, 45].map((s) => (
                      <option key={s} value={s}>
                        {t.seconds(s)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {!vsSystem && !isSoloMillionaire && (
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-black/25 px-3.5 py-3 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={allowSinglePlayerStart}
                    onChange={(e) => setAllowSinglePlayerStart(e.target.checked)}
                    className="h-4 w-4 accent-[#0070d1]"
                  />
                  <span>{t.soloDemo}</span>
                </label>
              )}

              {createError && (
                <div className="rounded-xl border border-red-500/35 bg-red-500/12 px-3.5 py-2.5 text-xs text-red-200">
                  {createError}
                </div>
              )}

              <button
                type="button"
                disabled={creating || selectedCount === 0}
                onClick={handleCreateRoom}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-slate-950 shadow-[0_0_28px_rgba(255,255,255,0.25)] transition-all hover:scale-[1.01] hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:scale-100"
              >
                <Play className="h-4 w-4 fill-current" />
                {creating ? t.creating : t.createLink}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
