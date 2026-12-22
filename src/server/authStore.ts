import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  ALL_GAME_TYPES,
  GRADE_LIST,
  type AuthUser,
  type GameCoversConfig,
  type GameType,
  type GradeId,
  type GradeOverrideSummary,
  type QuestionOverrideEntry,
  type TeacherPublicRecord,
  type UserRole,
} from '../shared/types.ts';

interface StoredCredential {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  allowedGrades: GradeId[];
  active: boolean;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

interface GradeOverrides {
  deletedIds: string[];
  hiddenLessonKeys: string[];
  edited: Record<string, QuestionOverrideEntry>;
}

interface PersistedStore {
  admin: StoredCredential | null;
  teachers: StoredCredential[];
  overrides: Partial<Record<GradeId, GradeOverrides>>;
  gameCovers?: GameCoversConfig;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const ALL_GRADE_IDS: GradeId[] = GRADE_LIST.map((g) => g.id);

// Session signing secret stays in memory when env var isn't supplied (zero hardcoded secret!)
const SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Supabase PostgREST Persistence Helpers (with seamless local fallback)
// ---------------------------------------------------------------------------

function sanitizeEnv(val?: string): string {
  return (val || '').trim().replace(/^['"]|['"]$/g, '');
}

function getSupabaseConfig(): { url: string; headers: Record<string, string> } | null {
  const rawUrl = sanitizeEnv(process.env.SUPABASE_URL);
  const key = sanitizeEnv(process.env.SUPABASE_KEY);
  if (!rawUrl || !key) return null;
  const url = rawUrl.replace(/\/rest\/v1.*$/i, '').replace(/\/+$/, '');
  return {
    url,
    headers: {
      apikey: key,
      ...(key.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${key}` }),
      'Content-Type': 'application/json',
    },
  };
}

let supabaseStorageReady = false;

export function getAuthStorageMode(): 'supabase' | 'local' {
  return supabaseStorageReady ? 'supabase' : 'local';
}

function rowToCredential(row: Record<string, unknown>): StoredCredential {
  return {
    id: String(row.id || ''),
    username: String(row.username || ''),
    displayName: String(row.display_name || ''),
    role: row.role === 'admin' ? 'admin' : 'teacher',
    allowedGrades: normalizeGrades(row.allowed_grades),
    active: Boolean(row.active ?? true),
    passwordHash: String(row.password_hash || ''),
    salt: String(row.salt || ''),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function credentialToRow(c: StoredCredential) {
  return {
    id: c.id,
    username: c.username,
    display_name: c.displayName,
    role: c.role,
    allowed_grades: c.allowedGrades,
    active: c.active,
    password_hash: c.passwordHash,
    salt: c.salt,
    created_at: c.createdAt,
  };
}

async function syncUserToSupabase(c: StoredCredential): Promise<void> {
  if (!supabaseStorageReady) return;
  const cfg = getSupabaseConfig();
  if (!cfg) return;
  try {
    await fetch(`${cfg.url}/rest/v1/play_users`, {
      method: 'POST',
      headers: {
        ...cfg.headers,
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(credentialToRow(c)),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // keep in-memory + local mirror intact
  }
}

async function deleteUserFromSupabase(id: string): Promise<void> {
  if (!supabaseStorageReady) return;
  const cfg = getSupabaseConfig();
  if (!cfg) return;
  try {
    await fetch(`${cfg.url}/rest/v1/play_users?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: cfg.headers,
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // ignore transient error
  }
}

async function syncOverrideToSupabase(grade: GradeId): Promise<void> {
  if (!supabaseStorageReady) return;
  const cfg = getSupabaseConfig();
  if (!cfg) return;
  const o = store.overrides[grade];
  try {
    if (!o) {
      await fetch(`${cfg.url}/rest/v1/play_overrides?grade=eq.${encodeURIComponent(grade)}`, {
        method: 'DELETE',
        headers: cfg.headers,
        signal: AbortSignal.timeout(8000),
      });
      return;
    }
    await fetch(`${cfg.url}/rest/v1/play_overrides`, {
      method: 'POST',
      headers: {
        ...cfg.headers,
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        grade,
        deleted_ids: o.deletedIds || [],
        hidden_lesson_keys: o.hiddenLessonKeys || [],
        edited: o.edited || {},
        updated_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // ignore transient error
  }
}

async function syncGameCoversToSupabase(): Promise<void> {
  if (!supabaseStorageReady) return;
  const cfg = getSupabaseConfig();
  if (!cfg) return;
  const gc = store.gameCovers || {
    covers: {},
    cloudinaryCloudName: '',
    cloudinaryUploadPreset: '',
  };
  try {
    await fetch(`${cfg.url}/rest/v1/play_game_covers`, {
      method: 'POST',
      headers: {
        ...cfg.headers,
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        id: 'default',
        covers: gc.covers || {},
        cloudinary_cloud_name: gc.cloudinaryCloudName || '',
        cloudinary_upload_preset: gc.cloudinaryUploadPreset || '',
        updated_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // ignore transient error
  }
}

/** Hydrate users and question visibility overrides from Supabase on server boot */
export async function initAuthStore(): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    supabaseStorageReady = false;
    return;
  }

  try {
    const [uResp, oResp] = await Promise.all([
      fetch(`${cfg.url}/rest/v1/play_users?select=*`, {
        headers: cfg.headers,
        signal: AbortSignal.timeout(8000),
      }),
      fetch(`${cfg.url}/rest/v1/play_overrides?select=*`, {
        headers: cfg.headers,
        signal: AbortSignal.timeout(8000),
      }),
    ]);

    if (!uResp.ok || !oResp.ok) {
      supabaseStorageReady = false;
      return;
    }

    const userRows = (await uResp.json()) as Array<Record<string, unknown>>;
    const overrideRows = (await oResp.json()) as Array<Record<string, unknown>>;

    supabaseStorageReady = true;

    if (Array.isArray(userRows) && userRows.length > 0) {
      const adminRow = userRows.find((r) => r.role === 'admin');
      const teacherRows = userRows.filter((r) => r.role !== 'admin');
      store.admin = adminRow ? rowToCredential(adminRow) : store.admin;
      store.teachers = teacherRows.map(rowToCredential);
    } else if (store.admin || store.teachers.length > 0) {
      // One-time migration: push existing local accounts into empty Supabase table
      if (store.admin) void syncUserToSupabase(store.admin);
      for (const t of store.teachers) void syncUserToSupabase(t);
    }

    if (Array.isArray(overrideRows) && overrideRows.length > 0) {
      const nextOverrides: Partial<Record<GradeId, GradeOverrides>> = {};
      for (const row of overrideRows) {
        const g = String(row.grade || '') as GradeId;
        if (!ALL_GRADE_IDS.includes(g)) continue;
        nextOverrides[g] = {
          deletedIds: Array.isArray(row.deleted_ids) ? row.deleted_ids.map(String) : [],
          hiddenLessonKeys: Array.isArray(row.hidden_lesson_keys)
            ? row.hidden_lesson_keys.map(String)
            : [],
          edited:
            row.edited && typeof row.edited === 'object'
              ? (row.edited as Record<string, QuestionOverrideEntry>)
              : {},
        };
      }
      store.overrides = nextOverrides;
    }

    saveLocalStore();

    // Hydrate optional game covers table gracefully without disabling user sync if missing
    try {
      const cResp = await fetch(`${cfg.url}/rest/v1/play_game_covers?id=eq.default&select=*`, {
        headers: cfg.headers,
        signal: AbortSignal.timeout(6000),
      });
      if (cResp.ok) {
        const cRows = (await cResp.json()) as Array<Record<string, unknown>>;
        if (Array.isArray(cRows) && cRows[0]) {
          const r = cRows[0];
          store.gameCovers = {
            covers:
              r.covers && typeof r.covers === 'object'
                ? (r.covers as Partial<Record<GameType, string>>)
                : {},
            cloudinaryCloudName: String(r.cloudinary_cloud_name || ''),
            cloudinaryUploadPreset: String(r.cloudinary_upload_preset || ''),
          };
          saveLocalStore();
        }
      }
    } catch {
      // optional table may not exist yet
    }
  } catch {
    supabaseStorageReady = false;
  }
}

// ---------------------------------------------------------------------------
// Local Store Mirror (Fallback when Supabase tables aren't created yet)
// ---------------------------------------------------------------------------

function sanitizeStorePath(): string {
  const resolved = path.resolve(STORE_PATH);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  return resolved;
}

function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function loadStore(): PersistedStore {
  try {
    const p = sanitizeStorePath();
    if (!fs.existsSync(p)) {
      return { admin: null, teachers: [], overrides: {} };
    }
    const raw = fs.readFileSync(p, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedStore>;
    return {
      admin: parsed.admin || null,
      teachers: Array.isArray(parsed.teachers) ? parsed.teachers : [],
      overrides: parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
    };
  } catch {
    return { admin: null, teachers: [], overrides: {} };
  }
}

let store: PersistedStore = loadStore();

function saveLocalStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const p = sanitizeStorePath();
    const tmp = path.resolve(DATA_DIR, `store.${process.pid}.${Date.now()}.tmp`);
    if (!tmp.startsWith(DATA_DIR + path.sep)) throw new Error('Invalid temp path');
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, p);
  } catch {
    // non-fatal if filesystem is read-only
  }
}

function normalizeGrades(input: unknown): GradeId[] {
  if (!Array.isArray(input)) return [];
  const valid = new Set<GradeId>(ALL_GRADE_IDS);
  const out: GradeId[] = [];
  for (const g of input) {
    const id = String(g).trim().toLowerCase() as GradeId;
    if (valid.has(id) && !out.includes(id)) {
      out.push(id);
    }
  }
  return out;
}

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
}

function getEnvAdminCredentials(): { username: string; password: string } | null {
  const password = (process.env.ADMIN_PASSWORD || '').trim();
  if (!password) return null;
  const username = normalizeUsername(process.env.ADMIN_USERNAME || 'admin') || 'admin';
  return { username, password };
}

export function isAdminConfigured(): { adminConfigured: boolean; envAdminActive: boolean } {
  const envAdmin = Boolean(getEnvAdminCredentials());
  return {
    adminConfigured: envAdmin || Boolean(store.admin),
    envAdminActive: envAdmin,
  };
}

export function setupInitialAdmin(usernameRaw: string, passwordRaw: string, displayNameRaw?: string): AuthUser {
  const envAdmin = getEnvAdminCredentials();
  if (envAdmin || store.admin) {
    throw new Error('Admin account is already configured.');
  }
  const username = normalizeUsername(usernameRaw);
  const password = String(passwordRaw || '');
  if (username.length < 3) throw new Error('Username must be at least 3 characters.');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');

  const { hash, salt } = hashPassword(password);
  store.admin = {
    id: 'admin_root',
    username,
    displayName: (displayNameRaw || 'Administrator').trim().slice(0, 40),
    role: 'admin',
    allowedGrades: [...ALL_GRADE_IDS],
    active: true,
    passwordHash: hash,
    salt,
    createdAt: new Date().toISOString(),
  };
  saveLocalStore();
  void syncUserToSupabase(store.admin);

  return {
    id: store.admin.id,
    username: store.admin.username,
    displayName: store.admin.displayName,
    role: 'admin',
    allowedGrades: [...ALL_GRADE_IDS],
  };
}

export function authenticateUser(usernameRaw: string, passwordRaw: string): AuthUser | null {
  const username = normalizeUsername(usernameRaw);
  const password = String(passwordRaw || '');
  if (!username || !password) return null;

  const envAdmin = getEnvAdminCredentials();
  if (envAdmin && username === envAdmin.username) {
    const a = Buffer.from(password, 'utf8');
    const b = Buffer.from(envAdmin.password, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return {
        id: 'admin_env',
        username: envAdmin.username,
        displayName: 'Administrator',
        role: 'admin',
        allowedGrades: [...ALL_GRADE_IDS],
      };
    }
    return null;
  }

  if (!envAdmin && store.admin && store.admin.username === username) {
    if (verifyPassword(password, store.admin.passwordHash, store.admin.salt)) {
      return {
        id: store.admin.id,
        username: store.admin.username,
        displayName: store.admin.displayName,
        role: 'admin',
        allowedGrades: [...ALL_GRADE_IDS],
      };
    }
    return null;
  }

  const teacher = store.teachers.find((t) => t.username === username);
  if (!teacher || !teacher.active) return null;
  if (verifyPassword(password, teacher.passwordHash, teacher.salt)) {
    return {
      id: teacher.id,
      username: teacher.username,
      displayName: teacher.displayName,
      role: 'teacher',
      allowedGrades: [...teacher.allowedGrades],
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Signed Bearer Token Helpers (HMAC-SHA256, held in JS memory only!)
// ---------------------------------------------------------------------------

interface TokenPayload {
  sub: string;
  role: UserRole;
  exp: number;
}

export function issueSessionToken(user: AuthUser): string {
  const payload: TokenPayload = {
    sub: user.id,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): AuthUser | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  let payload: TokenPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
  } catch {
    return null;
  }

  if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
    return null;
  }

  if (payload.role === 'admin') {
    const envAdmin = getEnvAdminCredentials();
    if (payload.sub === 'admin_env' && envAdmin) {
      return {
        id: 'admin_env',
        username: envAdmin.username,
        displayName: 'Administrator',
        role: 'admin',
        allowedGrades: [...ALL_GRADE_IDS],
      };
    }
    if (store.admin && payload.sub === store.admin.id) {
      return {
        id: store.admin.id,
        username: store.admin.username,
        displayName: store.admin.displayName,
        role: 'admin',
        allowedGrades: [...ALL_GRADE_IDS],
      };
    }
    return null;
  }

  const teacher = store.teachers.find((t) => t.id === payload.sub && t.active);
  if (!teacher) return null;
  return {
    id: teacher.id,
    username: teacher.username,
    displayName: teacher.displayName,
    role: 'teacher',
    allowedGrades: [...teacher.allowedGrades],
  };
}

// ---------------------------------------------------------------------------
// Teacher CRUD (Admin Only)
// ---------------------------------------------------------------------------

function toPublicTeacher(t: StoredCredential): TeacherPublicRecord {
  return {
    id: t.id,
    username: t.username,
    displayName: t.displayName,
    allowedGrades: [...t.allowedGrades],
    active: t.active,
    createdAt: t.createdAt,
  };
}

export function listTeachers(): TeacherPublicRecord[] {
  return store.teachers.map(toPublicTeacher);
}

export function createTeacherAccount(input: {
  username: string;
  displayName: string;
  password: string;
  allowedGrades: unknown;
}): TeacherPublicRecord {
  const username = normalizeUsername(input.username || '');
  const displayName = (input.displayName || username).trim().slice(0, 48);
  const password = String(input.password || '');
  const allowedGrades = normalizeGrades(input.allowedGrades);

  if (username.length < 3) throw new Error('Username must be at least 3 characters (letters/numbers).');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');
  if (allowedGrades.length === 0) throw new Error('Assign at least one grade to this teacher.');

  const envAdmin = getEnvAdminCredentials();
  if (
    (envAdmin && envAdmin.username === username) ||
    (store.admin && store.admin.username === username) ||
    store.teachers.some((t) => t.username === username)
  ) {
    throw new Error('This username is already taken.');
  }

  const { hash, salt } = hashPassword(password);
  const record: StoredCredential = {
    id: `tch_${crypto.randomBytes(6).toString('hex')}`,
    username,
    displayName,
    role: 'teacher',
    allowedGrades,
    active: true,
    passwordHash: hash,
    salt,
    createdAt: new Date().toISOString(),
  };

  store.teachers.unshift(record);
  saveLocalStore();
  void syncUserToSupabase(record);
  return toPublicTeacher(record);
}

export function updateTeacherAccount(
  id: string,
  patch: {
    displayName?: string;
    allowedGrades?: unknown;
    active?: boolean;
    password?: string;
  }
): TeacherPublicRecord {
  const teacher = store.teachers.find((t) => t.id === id);
  if (!teacher) throw new Error('Teacher account not found.');

  if (typeof patch.displayName === 'string' && patch.displayName.trim()) {
    teacher.displayName = patch.displayName.trim().slice(0, 48);
  }
  if (patch.allowedGrades !== undefined) {
    const grades = normalizeGrades(patch.allowedGrades);
    if (grades.length === 0) throw new Error('Teacher must have at least one assigned grade.');
    teacher.allowedGrades = grades;
  }
  if (typeof patch.active === 'boolean') {
    teacher.active = patch.active;
  }
  if (typeof patch.password === 'string' && patch.password.length > 0) {
    if (patch.password.length < 6) throw new Error('New password must be at least 6 characters.');
    const { hash, salt } = hashPassword(patch.password);
    teacher.passwordHash = hash;
    teacher.salt = salt;
  }

  saveLocalStore();
  void syncUserToSupabase(teacher);
  return toPublicTeacher(teacher);
}

export function deleteTeacherAccount(id: string): boolean {
  const idx = store.teachers.findIndex((t) => t.id === id);
  if (idx === -1) return false;
  store.teachers.splice(idx, 1);
  saveLocalStore();
  void deleteUserFromSupabase(id);
  return true;
}

// ---------------------------------------------------------------------------
// Question Overrides (Synced to Supabase play_overrides + local fallback)
// ---------------------------------------------------------------------------

function ensureGradeOverride(grade: GradeId): GradeOverrides {
  if (!store.overrides[grade]) {
    store.overrides[grade] = { deletedIds: [], hiddenLessonKeys: [], edited: {} };
  }
  if (!Array.isArray(store.overrides[grade]!.hiddenLessonKeys)) {
    store.overrides[grade]!.hiddenLessonKeys = [];
  }
  return store.overrides[grade]!;
}

export function getGradeOverrides(grade: GradeId): GradeOverrides {
  const o = store.overrides[grade];
  return o
    ? {
        deletedIds: [...(o.deletedIds || [])],
        hiddenLessonKeys: [...(o.hiddenLessonKeys || [])],
        edited: { ...(o.edited || {}) },
      }
    : { deletedIds: [], hiddenLessonKeys: [], edited: {} };
}

export function hideQuestion(grade: GradeId, questionId: string): void {
  const qid = String(questionId || '').trim();
  if (!qid) throw new Error('Invalid question id.');
  const o = ensureGradeOverride(grade);
  if (!o.deletedIds.includes(qid)) {
    o.deletedIds.push(qid);
    saveLocalStore();
    void syncOverrideToSupabase(grade);
  }
}

export function setQuestionVisibility(grade: GradeId, questionId: string, hidden: boolean): void {
  const qid = String(questionId || '').trim();
  if (!qid) throw new Error('Invalid question id.');
  const o = ensureGradeOverride(grade);
  const exists = o.deletedIds.includes(qid);
  if (hidden && !exists) {
    o.deletedIds.push(qid);
    saveLocalStore();
    void syncOverrideToSupabase(grade);
  } else if (!hidden && exists) {
    o.deletedIds = o.deletedIds.filter((id) => id !== qid);
    saveLocalStore();
    void syncOverrideToSupabase(grade);
  }
}

export function setLessonVisibilityBatch(
  grade: GradeId,
  lessonKeys: string[],
  hidden: boolean
): void {
  const cleanKeys = lessonKeys.map((k) => String(k || '').trim()).filter(Boolean);
  if (cleanKeys.length === 0) return;
  const o = ensureGradeOverride(grade);
  const set = new Set(o.hiddenLessonKeys);
  let changed = false;
  for (const k of cleanKeys) {
    if (hidden && !set.has(k)) {
      set.add(k);
      changed = true;
    } else if (!hidden && set.has(k)) {
      set.delete(k);
      changed = true;
    }
  }
  if (changed) {
    o.hiddenLessonKeys = Array.from(set);
    saveLocalStore();
    void syncOverrideToSupabase(grade);
  }
}

export function editQuestionOverride(
  grade: GradeId,
  questionId: string,
  patch: {
    question: string;
    options: string[];
    answer: string;
    difficulty?: string;
  },
  username: string
): QuestionOverrideEntry {
  const qid = String(questionId || '').trim();
  const question = String(patch.question || '').trim();
  const options = Array.isArray(patch.options)
    ? patch.options.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6)
    : [];
  const answer = String(patch.answer || '').trim();

  if (!qid) throw new Error('Invalid question id.');
  if (!question || question.length > 600) throw new Error('Question text is required (max 600 chars).');
  if (options.length < 2) throw new Error('Provide at least 2 options.');
  if (!answer || !options.some((o) => o === answer)) {
    throw new Error('Correct answer must match one of the options.');
  }

  const o = ensureGradeOverride(grade);
  const entry: QuestionOverrideEntry = {
    question,
    options,
    answer,
    updatedBy: username,
    updatedAt: new Date().toISOString(),
  };
  o.edited[qid] = entry;
  o.deletedIds = o.deletedIds.filter((id) => id !== qid);
  saveLocalStore();
  void syncOverrideToSupabase(grade);
  return entry;
}

export function restoreQuestionOverride(grade: GradeId, questionId: string): void {
  const o = store.overrides[grade];
  if (!o) return;
  const qid = String(questionId || '').trim();
  o.deletedIds = o.deletedIds.filter((id) => id !== qid);
  delete o.edited[qid];
  saveLocalStore();
  void syncOverrideToSupabase(grade);
}

export function restoreAllOverridesForGrade(grade: GradeId): void {
  delete store.overrides[grade];
  saveLocalStore();
  void syncOverrideToSupabase(grade);
}

export function getAllOverrideSummaries(): GradeOverrideSummary[] {
  return ALL_GRADE_IDS.map((grade) => {
    const o = store.overrides[grade];
    return {
      grade,
      deletedCount: o?.deletedIds?.length || 0,
      editedCount: o?.edited ? Object.keys(o.edited).length : 0,
      hiddenLessonsCount: o?.hiddenLessonKeys?.length || 0,
      deletedIds: o?.deletedIds ? [...o.deletedIds] : [],
      hiddenLessonKeys: o?.hiddenLessonKeys ? [...o.hiddenLessonKeys] : [],
    };
  });
}

// ---------------------------------------------------------------------------
// Game Cover Screenshots & Cloudinary Upload Settings
// ---------------------------------------------------------------------------

function sanitizeCoverUrl(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('/src/assets/')) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {
    return '';
  }
  return '';
}

export function getGameCoversConfig(): GameCoversConfig {
  const gc = store.gameCovers;
  return {
    covers: gc?.covers ? { ...gc.covers } : {},
    cloudinaryCloudName: gc?.cloudinaryCloudName || '',
    cloudinaryUploadPreset: gc?.cloudinaryUploadPreset || '',
  };
}

export function updateGameCoversConfig(patch: {
  covers?: Partial<Record<GameType, string>>;
  cloudinaryCloudName?: string;
  cloudinaryUploadPreset?: string;
}): GameCoversConfig {
  const current = getGameCoversConfig();
  const nextCovers: Partial<Record<GameType, string>> = { ...current.covers };

  if (patch.covers && typeof patch.covers === 'object') {
    for (const gt of ALL_GAME_TYPES) {
      if (Object.prototype.hasOwnProperty.call(patch.covers, gt)) {
        const cleaned = sanitizeCoverUrl(patch.covers[gt]);
        if (cleaned) nextCovers[gt] = cleaned;
        else delete nextCovers[gt];
      }
    }
  }

  store.gameCovers = {
    covers: nextCovers,
    cloudinaryCloudName:
      patch.cloudinaryCloudName !== undefined
        ? String(patch.cloudinaryCloudName || '').trim().slice(0, 80)
        : current.cloudinaryCloudName,
    cloudinaryUploadPreset:
      patch.cloudinaryUploadPreset !== undefined
        ? String(patch.cloudinaryUploadPreset || '').trim().slice(0, 80)
        : current.cloudinaryUploadPreset,
  };
  saveLocalStore();
  void syncGameCoversToSupabase();
  return getGameCoversConfig();
}
