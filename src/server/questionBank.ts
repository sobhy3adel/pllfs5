import {
  GRADE_LIST,
  makeLessonKey,
  type BankStatusInfo,
  type ChooseQuestion,
  type ConceptNode,
  type GradeBankSummary,
  type GradeId,
  type LessonNode,
  type RawBankQuestion,
  type RawQuestionBank,
  type UnitNode,
} from '../shared/types.ts';
import { getGradeOverrides } from './authStore.ts';
import { SAMPLE_BANKS } from './sampleBanks.ts';

function sanitizeEnvValue(val?: string): string {
  if (!val) return '';
  return val.trim().replace(/^['"]|['"]$/g, '');
}

function sanitizeSupabaseUrl(raw?: string): string {
  let clean = sanitizeEnvValue(raw);
  if (!clean) return '';
  clean = clean.replace(/\/rest\/v1.*$/i, '').replace(/\/+$/, '');
  return clean;
}

const BANK_CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedGradeBank {
  bank: RawQuestionBank;
  chooseQuestions: ChooseQuestion[];
  summary: GradeBankSummary;
  fetchedAt: number;
}

const supabaseCache = new Map<GradeId, CachedGradeBank>();
const importedBanks = new Map<GradeId, CachedGradeBank>();

let lastSupabaseReachable: boolean | null = null;
let lastSupabaseError = '';

export function isSupabaseConfigured(): boolean {
  return Boolean(
    sanitizeSupabaseUrl(process.env.SUPABASE_URL) && sanitizeEnvValue(process.env.SUPABASE_KEY)
  );
}

function getSupabaseHeaders(): Record<string, string> {
  const key = sanitizeEnvValue(process.env.SUPABASE_KEY);
  return {
    apikey: key,
    ...(key.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${key}` }),
    'Content-Type': 'application/json',
  };
}

function unwrapQuestionBankPayload(rawData: unknown): RawQuestionBank | null {
  let parsed: unknown = rawData;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;

  if ('questionBank' in obj && obj.questionBank) {
    const inner =
      typeof obj.questionBank === 'string'
        ? (() => {
            try {
              return JSON.parse(obj.questionBank as string);
            } catch {
              return null;
            }
          })()
        : obj.questionBank;
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      return inner as RawQuestionBank;
    }
  }

  for (const wrapperKey of ['data', 'bank', 'banks']) {
    const candidate = obj[wrapperKey];
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      const cObj = candidate as Record<string, unknown>;
      if ('questionBank' in cObj && cObj.questionBank && typeof cObj.questionBank === 'object') {
        return cObj.questionBank as RawQuestionBank;
      }
      return candidate as RawQuestionBank;
    }
  }

  return obj as RawQuestionBank;
}

function detectPlayableType(q: RawBankQuestion): 'choose' | 'tf' | null {
  const low = String(q.type || '').trim().toLowerCase();
  if (!low) return null;
  if (low.includes('choose all')) return null;

  if (
    low === 'tf' ||
    low === 't/f' ||
    low === 'true_false' ||
    low === 'true-false' ||
    low === 'true/false' ||
    low === 'true or false' ||
    low === 'boolean' ||
    low.includes('true') ||
    low.includes('false') ||
    low.includes('√') ||
    low.includes('صح') ||
    low.includes('خطأ') ||
    low.includes('صواب')
  ) {
    return 'tf';
  }

  if (
    low === 'choose' ||
    low.includes('mcq') ||
    low === 'multiple choice' ||
    low === 'multiple_choice' ||
    low === 'choice' ||
    low === 'اختر'
  ) {
    return 'choose';
  }
  return null;
}

function isArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

const TRUE_TOKENS = new Set(['true', 't', 'yes', 'y', '1', '√', '✓', '✔', 'صح', 'صواب', 'صحيح', 'ص']);
const FALSE_TOKENS = new Set(['false', 'f', 'no', 'n', '0', '×', '✗', '✘', 'x', 'خطأ', 'خطا', 'غلط', 'خ']);

function normalizeTrueFalseOptions(options: string[], arabicMode: boolean): string[] {
  if (options.length !== 2) return arabicMode ? ['صح', 'خطأ'] : ['True', 'False'];
  const trueOpt = options.find((o) => TRUE_TOKENS.has(o.trim().toLowerCase()));
  const falseOpt = options.find((o) => FALSE_TOKENS.has(o.trim().toLowerCase()));
  if (trueOpt && falseOpt) return [trueOpt, falseOpt];
  return options;
}

function resolveTrueFalseAnswer(q: RawBankQuestion, options: string[]): string {
  const rawAns = (q.answer ?? (Array.isArray(q.answers) && q.answers[0]) ?? '')
    .toString()
    .trim()
    .toLowerCase();
  if (!rawAns) return '';

  const trueOpt = options.find((o) => TRUE_TOKENS.has(o.trim().toLowerCase()));
  const falseOpt = options.find((o) => FALSE_TOKENS.has(o.trim().toLowerCase()));

  if (TRUE_TOKENS.has(rawAns)) return trueOpt || options[0];
  if (FALSE_TOKENS.has(rawAns)) return falseOpt || options[1];

  const exact = options.find((o) => o.trim().toLowerCase() === rawAns);
  if (exact) return exact;

  if (rawAns.includes('true') || rawAns.includes('صح') || rawAns.includes('√')) {
    return trueOpt || options[0];
  }
  if (rawAns.includes('false') || rawAns.includes('خطأ') || rawAns.includes('خطا') || rawAns.includes('×')) {
    return falseOpt || options[1];
  }
  return '';
}

function resolveAnswerText(q: RawBankQuestion, options: string[]): string {
  const rawAns = (q.answer || (Array.isArray(q.answers) && q.answers[0]) || '').toString().trim();
  if (!rawAns) return '';

  const exact = options.find((o) => o.trim() === rawAns);
  if (exact) return exact.trim();

  const ci = options.find((o) => o.trim().toLowerCase() === rawAns.toLowerCase());
  if (ci) return ci.trim();

  const letterMatch = rawAns.match(/^\(?([a-dA-D])\)?[\.\)]?$/);
  if (letterMatch) {
    const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
    if (options[idx]) return options[idx].trim();
  }

  const numMatch = rawAns.match(/^([1-4])$/);
  if (numMatch) {
    const idx = parseInt(numMatch[1], 10) - 1;
    if (options[idx]) return options[idx].trim();
  }

  const stripPrefix = (s: string) =>
    s.replace(/^\s*[\(\[]?[a-dA-Dأ-د1-4][\)\]\.\-:\s]+/, '').trim().toLowerCase();
  const ansNorm = stripPrefix(rawAns);
  if (ansNorm) {
    const strippedMatch = options.find((o) => stripPrefix(o) === ansNorm);
    if (strippedMatch) return strippedMatch.trim();
  }

  return rawAns;
}

function parseRawBank(
  grade: GradeId,
  rawBank: RawQuestionBank,
  source: 'supabase' | 'imported' | 'sample',
  lastUpdated: string,
  gradeName?: string,
  gradeNameAr?: string
): CachedGradeBank {
  const meta = GRADE_LIST.find((g) => g.id === grade) || GRADE_LIST[0];
  const chooseQuestions: ChooseQuestion[] = [];
  const units: UnitNode[] = [];

  let qIndex = 0;
  for (const unitName of Object.keys(rawBank || {})) {
    const conceptMap = rawBank[unitName];
    if (!conceptMap || typeof conceptMap !== 'object' || Array.isArray(conceptMap)) continue;

    const conceptNodes: ConceptNode[] = [];
    let unitChooseCount = 0;

    for (const conceptName of Object.keys(conceptMap)) {
      const lessonMap = conceptMap[conceptName];
      if (!lessonMap || typeof lessonMap !== 'object' || Array.isArray(lessonMap)) continue;

      const lessonNodes: LessonNode[] = [];
      let conceptChooseCount = 0;

      for (const lessonName of Object.keys(lessonMap)) {
        const arr = lessonMap[lessonName];
        if (!Array.isArray(arr)) continue;

        let lessonChooseCount = 0;
        const lessonKey = makeLessonKey(unitName, conceptName, lessonName);

        for (const item of arr) {
          if (!item || typeof item !== 'object') continue;
          const questionText = (item.question || '').toString().trim();
          if (!questionText) continue;
          const qType = detectPlayableType(item);
          if (!qType) continue;

          let finalOptions: string[] = [];
          let answer = '';

          if (qType === 'tf') {
            const rawOpts = Array.isArray(item.options)
              ? item.options.map((o) => String(o).trim()).filter(Boolean)
              : [];
            const arabicMode =
              isArabicText(questionText) || rawOpts.some((o) => isArabicText(o));
            finalOptions = normalizeTrueFalseOptions(rawOpts, arabicMode);
            answer = resolveTrueFalseAnswer(item, finalOptions);
            if (!answer) continue;
          } else {
            const options = Array.isArray(item.options)
              ? item.options.map((o) => String(o).trim()).filter(Boolean)
              : [];
            if (options.length < 2) continue;

            answer = resolveAnswerText(item, options);
            if (!answer) continue;

            finalOptions = options.some((o) => o === answer)
              ? options
              : [...options.slice(0, 3), answer];
          }

          qIndex++;
          lessonChooseCount++;
          chooseQuestions.push({
            id: item.id || `${grade}_q_${qIndex}`,
            unit: unitName,
            concept: conceptName,
            lesson: lessonName,
            lessonKey,
            questionType: qType,
            difficulty: item.difficulty,
            question: questionText,
            options: finalOptions,
            answer,
            image: typeof item.image === 'string' && item.image.trim() ? item.image.trim() : undefined,
          });
        }

        if (arr.length > 0) {
          lessonNodes.push({
            lessonKey,
            lesson: lessonName,
            unit: unitName,
            concept: conceptName,
            chooseCount: lessonChooseCount,
            totalCount: arr.length,
          });
          conceptChooseCount += lessonChooseCount;
        }
      }

      if (lessonNodes.length > 0) {
        conceptNodes.push({
          concept: conceptName,
          unit: unitName,
          lessons: lessonNodes,
          chooseCount: conceptChooseCount,
        });
        unitChooseCount += conceptChooseCount;
      }
    }

    if (conceptNodes.length > 0) {
      units.push({
        unit: unitName,
        concepts: conceptNodes,
        chooseCount: unitChooseCount,
      });
    }
  }

  return {
    bank: rawBank,
    chooseQuestions,
    fetchedAt: Date.now(),
    summary: {
      grade,
      gradeName: gradeName || meta.labelEn,
      gradeNameAr: gradeNameAr || meta.labelAr,
      source,
      lastUpdated,
      totalChoose: chooseQuestions.length,
      units,
    },
  };
}

/** Apply admin visibility controls and edits on top of the cached grade bank */
function applyOverrides(base: CachedGradeBank, includeHidden = false): CachedGradeBank {
  const grade = base.summary.grade;
  const overrides = getGradeOverrides(grade);
  const deletedSet = new Set(overrides.deletedIds);
  const hiddenLessonSet = new Set(overrides.hiddenLessonKeys);
  const editedMap = overrides.edited;

  if (
    !includeHidden &&
    deletedSet.size === 0 &&
    hiddenLessonSet.size === 0 &&
    Object.keys(editedMap).length === 0
  ) {
    return base;
  }

  const effectiveQuestions: ChooseQuestion[] = [];
  const visibleCountByLesson = new Map<string, number>();
  const hiddenCountByLesson = new Map<string, number>();

  for (const q of base.chooseQuestions) {
    const isDeleted = deletedSet.has(q.id);
    const isLessonHidden = hiddenLessonSet.has(q.lessonKey);

    if (!includeHidden && (isDeleted || isLessonHidden)) {
      continue;
    }

    const patch = editedMap[q.id];
    const effective: ChooseQuestion = {
      ...q,
      ...(patch
        ? {
            question: patch.question || q.question,
            options: patch.options && patch.options.length >= 2 ? patch.options : q.options,
            answer: patch.answer || q.answer,
            difficulty: patch.difficulty ?? q.difficulty,
            isEdited: true,
          }
        : {}),
      ...(includeHidden
        ? {
            isHidden: isDeleted,
            hiddenByLesson: isLessonHidden,
          }
        : {}),
    };

    effectiveQuestions.push(effective);
    if (isDeleted) {
      hiddenCountByLesson.set(q.lessonKey, (hiddenCountByLesson.get(q.lessonKey) || 0) + 1);
    } else if (!isLessonHidden || includeHidden) {
      visibleCountByLesson.set(q.lessonKey, (visibleCountByLesson.get(q.lessonKey) || 0) + 1);
    }
  }

  const units: UnitNode[] = [];
  let totalVisibleChoose = 0;

  for (const u of base.summary.units) {
    let unitCount = 0;
    const concepts: ConceptNode[] = [];

    for (const c of u.concepts) {
      let conceptCount = 0;
      const lessons: LessonNode[] = [];

      for (const l of c.lessons) {
        const isLessonHidden = hiddenLessonSet.has(l.lessonKey);
        if (!includeHidden && isLessonHidden) continue;

        const count = visibleCountByLesson.get(l.lessonKey) || 0;
        const hiddenQCount = hiddenCountByLesson.get(l.lessonKey) || 0;
        if (!includeHidden && count === 0) continue;

        conceptCount += count;
        lessons.push({
          ...l,
          chooseCount: count,
          ...(includeHidden
            ? {
                hiddenFromTeachers: isLessonHidden,
                hiddenQuestionsCount: hiddenQCount,
              }
            : {}),
        });
      }

      if (lessons.length > 0) {
        unitCount += conceptCount;
        concepts.push({ ...c, lessons, chooseCount: conceptCount });
      }
    }

    if (concepts.length > 0) {
      totalVisibleChoose += unitCount;
      units.push({ ...u, concepts, chooseCount: unitCount });
    }
  }

  return {
    ...base,
    chooseQuestions: effectiveQuestions,
    summary: {
      ...base.summary,
      totalChoose: totalVisibleChoose,
      deletedCount: deletedSet.size,
      editedCount: Object.keys(editedMap).length,
      hiddenLessonsCount: hiddenLessonSet.size,
      units,
    },
  };
}

async function fetchFromSupabase(grade: GradeId, forceRefresh = false): Promise<CachedGradeBank | null> {
  const url = sanitizeSupabaseUrl(process.env.SUPABASE_URL);
  const key = sanitizeEnvValue(process.env.SUPABASE_KEY);
  if (!url || !key) return null;

  const cached = supabaseCache.get(grade);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < BANK_CACHE_TTL_MS) {
    return cached;
  }

  const headers = getSupabaseHeaders();

  try {
    const resp = await fetch(
      `${url}/rest/v1/question_banks?grade=eq.${encodeURIComponent(grade)}&select=grade,grade_name,grade_name_ar,data,last_updated&limit=1`,
      { headers, signal: AbortSignal.timeout(10000) }
    );
    if (resp.ok) {
      const rows = (await resp.json()) as Array<{
        grade?: string;
        grade_name?: string;
        grade_name_ar?: string;
        data?: unknown;
        last_updated?: string;
      }>;
      lastSupabaseReachable = true;
      lastSupabaseError = '';
      if (Array.isArray(rows) && rows[0]?.data !== undefined) {
        const unwrapped = unwrapQuestionBankPayload(rows[0].data);
        if (unwrapped && Object.keys(unwrapped).length > 0) {
          const parsed = parseRawBank(
            grade,
            unwrapped,
            'supabase',
            rows[0].last_updated || new Date().toISOString(),
            rows[0].grade_name,
            rows[0].grade_name_ar
          );
          if (parsed.chooseQuestions.length > 0) {
            supabaseCache.set(grade, parsed);
            return parsed;
          }
        }
      }
    } else {
      lastSupabaseError = `HTTP ${resp.status}`;
    }
  } catch (err) {
    lastSupabaseReachable = false;
    lastSupabaseError = err instanceof Error ? err.message : 'Network error';
  }

  try {
    const resp = await fetch(
      `${url}/rest/v1/${grade}question_bank?select=${grade}data,${grade}last_updated&order=${grade}last_updated.desc&limit=1`,
      { headers, signal: AbortSignal.timeout(10000) }
    );
    if (resp.ok) {
      const rows = (await resp.json()) as Array<Record<string, unknown>>;
      const row = rows?.[0];
      const unwrapped = unwrapQuestionBankPayload(row?.[`${grade}data`]);
      const updated = (row?.[`${grade}last_updated`] as string | undefined) || new Date().toISOString();
      if (unwrapped && Object.keys(unwrapped).length > 0) {
        lastSupabaseReachable = true;
        lastSupabaseError = '';
        const parsed = parseRawBank(grade, unwrapped, 'supabase', updated);
        if (parsed.chooseQuestions.length > 0) {
          supabaseCache.set(grade, parsed);
          return parsed;
        }
      }
    }
  } catch {
    // keep cached fallback
  }

  return cached || null;
}

export async function getGradeBank(
  grade: GradeId,
  forceRefresh = false,
  options?: { includeHidden?: boolean }
): Promise<CachedGradeBank> {
  const includeHidden = Boolean(options?.includeHidden);
  const imported = importedBanks.get(grade);
  if (imported && !isSupabaseConfigured()) {
    return applyOverrides(imported, includeHidden);
  }

  const remote = await fetchFromSupabase(grade, forceRefresh);
  if (remote) return applyOverrides(remote, includeHidden);

  if (imported) return applyOverrides(imported, includeHidden);

  const sample = SAMPLE_BANKS[grade];
  if (sample) {
    return applyOverrides(
      parseRawBank(grade, sample, 'sample', new Date().toISOString()),
      includeHidden
    );
  }

  return applyOverrides(
    parseRawBank(grade, {}, 'sample', new Date().toISOString()),
    includeHidden
  );
}

export function importRawBankJson(grade: GradeId, payload: unknown): GradeBankSummary {
  let rawBank: RawQuestionBank | null = null;

  if (Array.isArray(payload)) {
    const lessonQuestions: RawBankQuestion[] = payload
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => ({
        id: typeof item.id === 'string' ? item.id : `imp_${idx + 1}`,
        type: 'choose',
        difficulty: typeof item.difficulty === 'string' ? item.difficulty : 'Medium',
        question: String(item.question || ''),
        options: Array.isArray(item.options) ? item.options.map(String) : [],
        answer: String(item.answer || ''),
        image: typeof item.image === 'string' ? item.image : undefined,
      }));
    rawBank = {
      'Imported Unit': {
        'Imported Concept': {
          'Imported JSON Questions': lessonQuestions,
        },
      },
    };
  } else {
    rawBank = unwrapQuestionBankPayload(payload);
  }

  if (!rawBank) {
    throw new Error('Invalid JSON structure. Must match Supabase question_banks format or a question array.');
  }

  const parsed = parseRawBank(grade, rawBank, 'imported', new Date().toISOString());
  if (parsed.chooseQuestions.length === 0) {
    throw new Error('No valid multiple-choice (choose) questions found in this file.');
  }

  importedBanks.set(grade, parsed);
  return applyOverrides(parsed).summary;
}

export function getQuestionsByLessonKeys(
  cached: CachedGradeBank,
  lessonKeys: string[]
): ChooseQuestion[] {
  const keySet = new Set(lessonKeys);
  if (keySet.size === 0) return cached.chooseQuestions;
  return cached.chooseQuestions.filter((q) => keySet.has(q.lessonKey));
}

export async function getAllGradeCounts(
  allowedGrades?: GradeId[]
): Promise<
  Array<{ grade: GradeId; totalChoose: number; source: 'supabase' | 'imported' | 'sample' }>
> {
  const grades = allowedGrades
    ? GRADE_LIST.filter((g) => allowedGrades.includes(g.id))
    : GRADE_LIST;
  return Promise.all(
    grades.map(async (g) => {
      try {
        const b = await getGradeBank(g.id, false);
        return {
          grade: g.id,
          totalChoose: b.summary.totalChoose,
          source: b.summary.source,
        };
      } catch {
        return { grade: g.id, totalChoose: 0, source: 'sample' as const };
      }
    })
  );
}

export function getBankStatus(): BankStatusInfo {
  const configured = isSupabaseConfigured();
  let message = 'Question bank ready.';
  if (configured && lastSupabaseReachable === false) {
    message = 'Working in offline mode.';
  }

  return {
    supabaseConfigured: configured,
    supabaseReachable: lastSupabaseReachable,
    message,
    importedGrades: Array.from(importedBanks.keys()),
  };
}
