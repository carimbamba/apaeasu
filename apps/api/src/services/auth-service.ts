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
  authHeader?: string,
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

  // SEC-04: Converting a trial account requires proof of ownership via Bearer token.
  if (req.trialUserId) {
    const auth = authenticateBearer(db, authHeader, nowMs);
    if (!auth) {
      throw new HttpError(
        401,
        'TRIAL_AUTH_REQUIRED',
        'Autenticação Bearer da conta experimental é obrigatória para convertê-la.',
      );
    }
    if (auth.userId !== req.trialUserId) {
      throw new HttpError(
        403,
        'FORBIDDEN_TRIAL_CONVERSION',
        'Token fornecido não pertence à conta experimental informada.',
      );
    }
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
      // Rotate away previous trial session tokens on account upgrade
      db.prepare(`DELETE FROM auth_sessions WHERE user_id = ?`).run(userId);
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

/**
 * SEC-09: Revokes all active sessions for a user (useful on shared school devices).
 * Note: authentication uses Authorization: Bearer (not ambient cookies); csrf_token is
 * reserved for future HttpOnly cookie deployments.
 */
export function logoutAllSessions(db: DatabaseSync, userId: string): { ok: true; revokedCount: number } {
  const result = db.prepare(`DELETE FROM auth_sessions WHERE user_id = ?`).run(userId);
  return { ok: true, revokedCount: Number(result.changes ?? 0) };
}

/**
 * SEC-08: Periodically removes expired sessions from auth_sessions.
 */
export function purgeExpiredSessions(db: DatabaseSync, nowMs: number = Date.now()): number {
  const nowIso = new Date(nowMs).toISOString();
  const result = db.prepare(`DELETE FROM auth_sessions WHERE expires_at <= ?`).run(nowIso);
  return Number(result.changes ?? 0);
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
  const nodeProgressRows = db
    .prepare(
      `SELECT node_id, state, finished_sessions, crowns, strength, last_practiced_at
       FROM user_node_progress WHERE user_id = ?`,
    )
    .all(userId) as Array<{
    node_id: string;
    state: string;
    finished_sessions: number;
    crowns: number;
    strength: number;
    last_practiced_at: string | null;
  }>;
  const sessionsCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM lesson_sessions WHERE user_id = ?`).get(userId) as { cnt: number }
  ).cnt;
  const foundationRows = db
    .prepare(
      `SELECT module_id, completed, selected_option_id, completed_at
       FROM research_foundation_progress WHERE user_id = ?`,
    )
    .all(userId) as Array<{
    module_id: string;
    completed: number;
    selected_option_id: string | null;
    completed_at: string | null;
  }>;
  const submissionRows = db
    .prepare(
      `SELECT id, dossier_id, area_id, score, passed, voice_mode, submission_json, evaluation_json, created_at
       FROM research_dossier_submissions WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(userId) as Array<{
    id: string;
    dossier_id: string;
    area_id: string;
    score: number;
    passed: number;
    voice_mode: string;
    submission_json: string;
    evaluation_json: string;
    created_at: string;
  }>;
  const certRows = db
    .prepare(
      `SELECT verification_code, scope, target_id, title, issued_at
       FROM verifiable_certificates WHERE user_id = ? ORDER BY issued_at DESC`,
    )
    .all(userId) as Array<{
    verification_code: string;
    scope: string;
    target_id: string;
    title: string;
    issued_at: string;
  }>;
  const schoolRows = db
    .prepare(
      `SELECT school_code, role, verified, created_at
       FROM school_memberships WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(userId) as Array<{
    school_code: string;
    role: string;
    verified: number;
    created_at: string;
  }>;
  const teamRows = db
    .prepare(
      `SELECT m.team_id, t.name, m.role, m.joined_at
       FROM onhb_team_members m
       JOIN onhb_teams t ON t.id = m.team_id
       WHERE m.user_id = ? ORDER BY m.joined_at DESC`,
    )
    .all(userId) as Array<{
    team_id: string;
    name: string;
    role: string;
    joined_at: string;
  }>;
  const archiveRows = db
    .prepare(
      `SELECT card_date, card_id, correct, answered_at
       FROM daily_archive_progress WHERE user_id = ? ORDER BY card_date DESC`,
    )
    .all(userId) as Array<{
    card_date: string;
    card_id: string;
    correct: number;
    answered_at: string;
  }>;

  return {
    exportedAt: new Date(nowMs).toISOString(),
    user,
    nodeProgressCount: nodeProgressRows.length,
    sessionsCount,
    researchSubmissionsCount: submissionRows.length,
    foundationCompletedIds: foundationRows.filter((r) => r.completed === 1).map((r) => r.module_id),
    dailyArchiveAnsweredCount: archiveRows.length,
    nodeProgress: nodeProgressRows.map((r) => ({
      nodeId: r.node_id,
      state: r.state,
      finishedSessions: r.finished_sessions,
      crowns: r.crowns,
      strength: r.strength,
      lastPracticedAt: r.last_practiced_at,
    })),
    researchFoundations: foundationRows.map((r) => ({
      moduleId: r.module_id,
      completed: r.completed === 1,
      selectedOptionId: r.selected_option_id,
      completedAt: r.completed_at,
    })),
    researchSubmissions: submissionRows.map((r) => ({
      id: r.id,
      dossierId: r.dossier_id,
      areaId: r.area_id,
      score: r.score,
      passed: r.passed === 1,
      voiceMode: r.voice_mode,
      submission: JSON.parse(r.submission_json) as Record<string, unknown>,
      evaluation: JSON.parse(r.evaluation_json) as Record<string, unknown>,
      createdAt: r.created_at,
    })),
    certificates: certRows.map((r) => ({
      verificationCode: r.verification_code,
      scope: r.scope,
      targetId: r.target_id,
      title: r.title,
      issuedAt: r.issued_at,
    })),
    schoolMemberships: schoolRows.map((r) => ({
      schoolCode: r.school_code,
      role: r.role,
      verified: r.verified === 1,
      createdAt: r.created_at,
    })),
    teams: teamRows.map((r) => ({
      teamId: r.team_id,
      name: r.name,
      role: r.role,
      joinedAt: r.joined_at,
    })),
    dailyArchiveHistory: archiveRows.map((r) => ({
      cardDate: r.card_date,
      cardId: r.card_id,
      correct: r.correct === 1,
      answeredAt: r.answered_at,
    })),
  };
}

export function deleteUserAccount(db: DatabaseSync, userId: string): { deleted: true } {
  getUserRowOrThrow(db, userId);
  db.prepare(`DELETE FROM users WHERE id = ?`).run(userId);
  return { deleted: true };
}
