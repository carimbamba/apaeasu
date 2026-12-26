import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  DAILY_GOAL_PRESETS,
  type AgeGroup,
  type AuthResponse,
  type HeartsState,
  type JandaiaVoiceMode,
  type LoginAuthRequest,
  type PatchUserRequest,
  type RegisterAuthRequest,
  type StageId,
  type TrialAuthRequest,
  type UserDataExportResponse,
  type UserProfile,
} from '@ape-acu/shared';
import { runInTransaction } from '../db/client.ts';
import { ensureUserInitialState, hashPassword, verifyPassword } from '../db/seed.ts';
import { HttpError } from './errors.ts';
import {
  buildHeartsState,
  getUserRowOrThrow,
  mapUserRow,
  syncUserHeartsAndSubscription,
  type UserRow,
} from './user-mapper.ts';

const VALID_STAGES = new Set<StageId>(['EF2_6', 'EF2_7', 'EF2_8', 'EF2_9', 'EM_1_3']);
const VALID_AGE_GROUPS = new Set<AgeGroup>(['under_12', 'teen_12_17', 'adult_18_plus']);
const VALID_VOICE_MODES = new Set<JandaiaVoiceMode>(['escolar', 'vestibular', 'historiador']);

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function issueSessionToken(db: DatabaseSync, userId: string, nowMs: number = Date.now()): {
  token: string;
  csrfToken: string;
} {
  const token = `tok_${crypto.randomUUID()}`;
  const tokenHash = hashSessionToken(token);
  const csrfToken = `csrf_${crypto.randomUUID()}`;
  const createdAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + 30 * 86_400_000).toISOString();
  db.prepare(
    `INSERT INTO auth_sessions (token, user_id, csrf_token, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(tokenHash, userId, csrfToken, expiresAt, createdAt);
  return { token, csrfToken };
}

export function createTrialUser(
  db: DatabaseSync,
  req: TrialAuthRequest,
  nowMs: number = Date.now(),
): AuthResponse {
  if (!VALID_STAGES.has(req.stagePreference)) {
    throw new HttpError(400, 'INVALID_STAGE', 'stagePreference inválido.');
  }
  if (!DAILY_GOAL_PRESETS.includes(req.xpGoal)) {
    throw new HttpError(400, 'INVALID_XP_GOAL', 'xpGoal deve ser 10, 20, 30 ou 50.');
  }
  const course = db
    .prepare(`SELECT id FROM curriculum_courses WHERE id = ?`)
    .get(req.courseId) as { id: string } | undefined;
  if (!course) {
    throw new HttpError(400, 'INVALID_COURSE', 'Curso informado não existe.');
  }

  return runInTransaction(db, () => {
    const userId = `trial_${crypto.randomUUID()}`;
    const nowIso = new Date(nowMs).toISOString();
    const tz = req.timezoneOffset?.trim() || '-300';
    const ageGroup: AgeGroup = req.ageGroup && VALID_AGE_GROUPS.has(req.ageGroup) ? req.ageGroup : 'adult_18_plus';
    const isMinor = ageGroup !== 'adult_18_plus';

    db.prepare(
      `INSERT INTO users (
         id, username, display_name, email, password_hash, is_trial_user,
         stage_preference, current_course_id, acquisition_reason, avatar_preset,
         total_xp, xp_goal, gems_smt, hearts, max_hearts, seconds_per_heart_segment,
         age_restricted, age_group, ads_personalized_opt_out, timezone_offset, created_at
       ) VALUES (?, NULL, 'Visitante Ape-Açu', NULL, NULL, 1, ?, ?, ?, 'jandaia-carnauba', 0, ?, 100, 5, 5, 18000, ?, ?, ?, ?, ?)`,
    ).run(
      userId,
      req.stagePreference,
      req.courseId,
      req.acquisitionReason ?? 'exploracao',
      req.xpGoal,
      isMinor ? 1 : 0,
      ageGroup,
      isMinor ? 1 : 0,
      tz,
      nowIso,
    );

    ensureUserInitialState(db, userId, req.courseId, nowMs);
    const { token, csrfToken } = issueSessionToken(db, userId, nowMs);
    const user = mapUserRow(getUserRowOrThrow(db, userId));
    return { user, token, csrfToken };
  });
}

export function registerUser(
  db: DatabaseSync,
  req: RegisterAuthRequest,
  nowMs: number = Date.now(),
): AuthResponse {
  const username = req.username?.trim();
  const displayName = req.displayName?.trim();
  const email = req.email?.trim().toLowerCase();
  const password = req.password ?? '';

  if (!username || username.length < 3 || !displayName || !email || !email.includes('@') || password.length < 8) {
    throw new HttpError(
      422,
      'VALIDATION_ERROR',
      'Informe username (>=3), displayName, email válido e senha (>=8 caracteres).',
    );
  }

  const ageGroup: AgeGroup = req.ageGroup && VALID_AGE_GROUPS.has(req.ageGroup) ? req.ageGroup : 'adult_18_plus';
  const isMinor = ageGroup !== 'adult_18_plus';

  const conflict = db
    .prepare(`SELECT id FROM users WHERE (username = ? OR email = ?) AND id != ?`)
    .get(username, email, req.trialUserId ?? '') as { id: string } | undefined;
  if (conflict) {
    throw new HttpError(409, 'USER_EXISTS', 'Username ou e-mail já cadastrado.');
  }

  return runInTransaction(db, () => {
    const passHash = hashPassword(password);
    let userId: string;

    if (req.trialUserId) {
      const trialRow = db
        .prepare(`SELECT * FROM users WHERE id = ? AND is_trial_user = 1`)
        .get(req.trialUserId) as UserRow | undefined;
      if (!trialRow) {
        throw new HttpError(404, 'TRIAL_USER_NOT_FOUND', 'Conta experimental não encontrada.');
      }
      userId = trialRow.id;
      db.prepare(
        `UPDATE users
         SET username = ?, display_name = ?, email = ?, password_hash = ?, is_trial_user = 0,
             age_group = ?, age_restricted = ?, ads_personalized_opt_out = CASE WHEN ? = 1 THEN 1 ELSE ads_personalized_opt_out END
         WHERE id = ?`,
      ).run(username, displayName, email, passHash, ageGroup, isMinor ? 1 : 0, isMinor ? 1 : 0, userId);
    } else {
      userId = `usr_${crypto.randomUUID()}`;
      const nowIso = new Date(nowMs).toISOString();
      db.prepare(
        `INSERT INTO users (
           id, username, display_name, email, password_hash, is_trial_user,
           stage_preference, current_course_id, avatar_preset,
           total_xp, xp_goal, gems_smt, hearts, max_hearts, seconds_per_heart_segment,
           age_restricted, age_group, ads_personalized_opt_out, timezone_offset, created_at
         ) VALUES (?, ?, ?, ?, ?, 0, 'EM_1_3', 'ceara-em-piloto', 'jandaia-carnauba', 0, 20, 100, 5, 5, 18000, ?, ?, ?, '-300', ?)`,
      ).run(userId, username, displayName, email, passHash, isMinor ? 1 : 0, ageGroup, isMinor ? 1 : 0, nowIso);
      ensureUserInitialState(db, userId, 'ceara-em-piloto', nowMs);
    }

    const { token, csrfToken } = issueSessionToken(db, userId, nowMs);
    const user = mapUserRow(getUserRowOrThrow(db, userId));
    return { user, token, csrfToken };
  });
}

export function loginUser(
  db: DatabaseSync,
  req: LoginAuthRequest,
  nowMs: number = Date.now(),
): AuthResponse {
  const identifier = req.identifier?.trim();
  if (!identifier || !req.password) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Credenciais inválidas.');
  }

  const row = db
    .prepare(`SELECT * FROM users WHERE username = ? OR email = ?`)
    .get(identifier, identifier.toLowerCase()) as UserRow | undefined;

  if (!row || !row.password_hash || !verifyPassword(req.password, row.password_hash)) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Usuário ou senha inválidos.');
  }

  const { token, csrfToken } = issueSessionToken(db, row.id, nowMs);
  const synced = syncUserHeartsAndSubscription(db, row.id, nowMs);
  return { user: mapUserRow(synced), token, csrfToken };
}

export function logoutSession(db: DatabaseSync, token: string): { ok: true } {
  db.prepare(`DELETE FROM auth_sessions WHERE token = ?`).run(hashSessionToken(token));
  return { ok: true };
}

export function authenticateBearer(
  db: DatabaseSync,
  authHeader: string | undefined,
  nowMs: number = Date.now(),
): { userId: string; token: string } | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  const tokenHash = hashSessionToken(token);

  const session = db
    .prepare(`SELECT user_id, expires_at FROM auth_sessions WHERE token = ?`)
    .get(tokenHash) as { user_id: string; expires_at: string } | undefined;

  if (!session) return null;
  if (Date.parse(session.expires_at) <= nowMs) {
    db.prepare(`DELETE FROM auth_sessions WHERE token = ?`).run(tokenHash);
    return null;
  }
  return { userId: session.user_id, token };
}

export function requireBearer(
  db: DatabaseSync,
  authHeader: string | undefined,
  nowMs: number = Date.now(),
): { userId: string; token: string } {
  const auth = authenticateBearer(db, authHeader, nowMs);
  if (!auth) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Autenticação Bearer necessária.');
  }
  return auth;
}

export function patchUserProfile(
  db: DatabaseSync,
  userId: string,
  patch: PatchUserRequest,
  nowMs: number = Date.now(),
): { user: UserProfile; heartsState: HeartsState } {
  if (patch.xpGoal !== undefined && !DAILY_GOAL_PRESETS.includes(patch.xpGoal)) {
    throw new HttpError(400, 'INVALID_XP_GOAL', 'xpGoal deve ser 10, 20, 30 ou 50.');
  }
  if (patch.stagePreference !== undefined && !VALID_STAGES.has(patch.stagePreference)) {
    throw new HttpError(400, 'INVALID_STAGE', 'stagePreference inválido.');
  }
  if (patch.jandaiaVoiceMode !== undefined && !VALID_VOICE_MODES.has(patch.jandaiaVoiceMode)) {
    throw new HttpError(400, 'INVALID_VOICE_MODE', 'jandaiaVoiceMode inválido.');
  }
  if (patch.ageGroup !== undefined && !VALID_AGE_GROUPS.has(patch.ageGroup)) {
    throw new HttpError(400, 'INVALID_AGE_GROUP', 'ageGroup inválido.');
  }

  const current = getUserRowOrThrow(db, userId);

  const nextDisplayName = patch.displayName !== undefined ? patch.displayName.trim() : current.display_name;
  if (!nextDisplayName) {
    throw new HttpError(400, 'INVALID_DISPLAY_NAME', 'displayName não pode ser vazio.');
  }

  const nextAgeGroup: AgeGroup = patch.ageGroup ?? current.age_group ?? 'adult_18_plus';
  const nextAgeRestricted = nextAgeGroup !== 'adult_18_plus' ? 1 : current.age_restricted;
  const nextAdsOptOut =
    nextAgeGroup !== 'adult_18_plus'
      ? 1
      : patch.adsPersonalizedOptOut !== undefined
        ? patch.adsPersonalizedOptOut
          ? 1
          : 0
        : current.ads_personalized_opt_out;

  // Privilege escalation guard: schools_mode is NEVER accepted from PATCH /users/me.
  db.prepare(
    `UPDATE users SET
       display_name = ?,
       xp_goal = ?,
       timezone_offset = ?,
       stage_preference = ?,
       dark_mode = ?,
       unlimited_hearts_shield_off = ?,
       ads_personalized_opt_out = ?,
       age_restricted = ?,
       age_group = ?,
       jandaia_voice_mode = ?,
       notifications_enabled = ?,
       sound_effects_enabled = ?,
       avatar_preset = ?
     WHERE id = ?`,
  ).run(
    nextDisplayName,
    patch.xpGoal ?? current.xp_goal,
    patch.timezoneOffset ?? current.timezone_offset,
    patch.stagePreference ?? current.stage_preference,
    patch.darkMode !== undefined ? (patch.darkMode ? 1 : 0) : current.dark_mode,
    patch.unlimitedHeartsShieldOff !== undefined
      ? patch.unlimitedHeartsShieldOff
        ? 1
        : 0
      : current.unlimited_hearts_shield_off,
    nextAdsOptOut,
    nextAgeRestricted,
    nextAgeGroup,
    patch.jandaiaVoiceMode ?? current.jandaia_voice_mode ?? 'escolar',
    patch.notificationsEnabled !== undefined
      ? patch.notificationsEnabled
        ? 1
        : 0
      : current.notifications_enabled,
    patch.soundEffectsEnabled !== undefined
      ? patch.soundEffectsEnabled
        ? 1
        : 0
      : current.sound_effects_enabled,
    patch.avatarPreset ?? current.avatar_preset,
    userId,
  );

  const updated = mapUserRow(syncUserHeartsAndSubscription(db, userId, nowMs));
  return {
    user: updated,
    heartsState: buildHeartsState(updated, nowMs),
  };
}

export function exportUserData(
  db: DatabaseSync,
  userId: string,
  nowMs: number = Date.now(),
): UserDataExportResponse {
  const user = mapUserRow(getUserRowOrThrow(db, userId));
  const nodeProgressCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM user_node_progress WHERE user_id = ?`).get(userId) as { cnt: number }
  ).cnt;
  const sessionsCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM lesson_sessions WHERE user_id = ?`).get(userId) as { cnt: number }
  ).cnt;
  const researchSubmissionsCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM research_dossier_submissions WHERE user_id = ?`).get(userId) as {
      cnt: number;
    }
  ).cnt;
  const foundationRows = db
    .prepare(`SELECT module_id FROM research_foundation_progress WHERE user_id = ? AND completed = 1`)
    .all(userId) as Array<{ module_id: string }>;
  const dailyArchiveAnsweredCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM daily_archive_progress WHERE user_id = ?`).get(userId) as { cnt: number }
  ).cnt;

  return {
    exportedAt: new Date(nowMs).toISOString(),
    user,
    nodeProgressCount,
    sessionsCount,
    researchSubmissionsCount,
    foundationCompletedIds: foundationRows.map((r) => r.module_id),
    dailyArchiveAnsweredCount,
  };
}

export function deleteUserAccount(db: DatabaseSync, userId: string): { deleted: true } {
  getUserRowOrThrow(db, userId);
  db.prepare(`DELETE FROM users WHERE id = ?`).run(userId);
  return { deleted: true };
}
