import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { RESEARCH_BUNDLE, type AuthResponse, type UserDataExportResponse } from '@ape-acu/shared';
import { openDatabase } from '../../apps/api/src/db/client.ts';
import { seedDatabase } from '../../apps/api/src/db/seed.ts';
import { createRequestHandler } from '../../apps/api/src/router.ts';
import { assertProductionSecurityConfig } from '../../apps/api/src/server.ts';
import { hashSessionToken, purgeExpiredSessions } from '../../apps/api/src/services/auth-service.ts';
import { createRateLimiter } from '../../apps/api/src/services/rate-limit.ts';
import { createTeacherInvite } from '../../apps/api/src/services/team-teacher-service.ts';

let db: DatabaseSync;
let server: http.Server;
let baseUrl: string;

async function api<T>(
  method: string,
  path: string,
  opts?: { token?: string; body?: unknown; headers?: Record<string, string> },
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = { ...(opts?.headers ?? {}) };
  if (opts?.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (opts?.token) headers.Authorization = `Bearer ${opts.token}`;
  const bodyStr =
    typeof opts?.body === 'string'
      ? opts.body
      : opts?.body !== undefined
        ? JSON.stringify(opts.body)
        : undefined;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: bodyStr,
  });
  const text = await res.text();
  return { status: res.status, data: (text ? JSON.parse(text) : {}) as T };
}

before(async () => {
  db = openDatabase(':memory:');
  seedDatabase(db);
  server = http.createServer(
    createRequestHandler(db, () => Date.now(), {
      staticDir: false,
      rateLimits: {
        auth: { max: 50, windowMs: 60_000 },
        research_submit: { max: 50, windowMs: 60_000 },
        default: { max: 200, windowMs: 60_000 },
      },
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  db.close();
});

describe('Security Hardening, LGPD & Research Iceberg API (SEC-01..SEC-09)', () => {
  it('sets security headers and exposes storageReadyFor in /health', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    const json = (await res.json()) as { db: string; storageReadyFor: string };
    assert.equal(json.db, 'sqlite');
    assert.equal(json.storageReadyFor, 'sqlite_local');
  });

  it('SEC-01: enforces fail-fast for missing or weak secrets in NODE_ENV=production', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevWh = process.env.APE_ACU_WEBHOOK_SECRET;
    const prevCert = process.env.APE_ACU_CERT_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.APE_ACU_WEBHOOK_SECRET;
      delete process.env.APE_ACU_CERT_SECRET;
      assert.throws(() => assertProductionSecurityConfig(), /APE_ACU_WEBHOOK_SECRET/);

      process.env.APE_ACU_WEBHOOK_SECRET = 'w'.repeat(40);
      assert.throws(() => assertProductionSecurityConfig(), /APE_ACU_CERT_SECRET/);

      process.env.APE_ACU_CERT_SECRET = 'c'.repeat(40);
      assert.doesNotThrow(() => assertProductionSecurityConfig());
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
      if (prevWh === undefined) delete process.env.APE_ACU_WEBHOOK_SECRET;
      else process.env.APE_ACU_WEBHOOK_SECRET = prevWh;
      if (prevCert === undefined) delete process.env.APE_ACU_CERT_SECRET;
      else process.env.APE_ACU_CERT_SECRET = prevCert;
    }
  });

  it('SEC-02: blocks student/trial self-escalation to teacher or admin and honors single-use teacher_invites', async () => {
    const trial = await api<AuthResponse>('POST', '/api/v1/auth/trial', {
      body: { stagePreference: 'EM_1_3', courseId: 'ceara-em-piloto', xpGoal: 20 },
    });
    const adminAttempt = await api<{ error: string }>('POST', '/api/v1/schools/membership', {
      token: trial.data.token,
      body: { schoolCode: 'CEARA-ESCOLA-2026', role: 'admin' },
    });
    assert.equal(adminAttempt.status, 403);
    assert.equal(adminAttempt.data.error, 'ADMIN_ROLE_FORBIDDEN');

    const trialTeacherAttempt = await api<{ error: string }>('POST', '/api/v1/schools/membership', {
      token: trial.data.token,
      body: { schoolCode: 'DOCENTE-CEARA-2026', role: 'teacher' },
    });
    assert.equal(trialTeacherAttempt.status, 403);
    assert.equal(trialTeacherAttempt.data.error, 'REGISTERED_ACCOUNT_REQUIRED');

    const prof1 = await api<AuthResponse>('POST', '/api/v1/auth/register', {
      body: {
        username: 'prof_convite_1',
        displayName: 'Prof Convite',
        email: 'convite@escola.ce.gov.br',
        password: 'SenhaDocente!2026',
      },
    });
    // Student code cannot grant teacher role
    const studentCodeAsTeacher = await api<{ error: string }>('POST', '/api/v1/schools/membership', {
      token: prof1.data.token,
      body: { schoolCode: 'CEARA-ESCOLA-2026', role: 'teacher' },
    });
    assert.equal(studentCodeAsTeacher.status, 403);
    assert.equal(studentCodeAsTeacher.data.error, 'TEACHER_INVITE_REQUIRED');

    // Nominal single-use invite succeeds once and rejects replay
    const invite = createTeacherInvite(db, {
      schoolCode: 'ESCOLA-NOMINAL-01',
      email: 'convite@escola.ce.gov.br',
      createdBy: 'system-test',
    });
    const okInvite = await api<{ role: string; schoolCode: string }>('POST', '/api/v1/schools/membership', {
      token: prof1.data.token,
      body: { schoolCode: invite.inviteToken, role: 'teacher' },
    });
    assert.equal(okInvite.status, 200);
    assert.equal(okInvite.data.role, 'teacher');
    assert.equal(okInvite.data.schoolCode, 'ESCOLA-NOMINAL-01');

    const replayInvite = await api<{ error: string }>('POST', '/api/v1/schools/membership', {
      token: prof1.data.token,
      body: { schoolCode: invite.inviteToken, role: 'teacher' },
    });
    assert.equal(replayInvite.status, 403);
    assert.equal(replayInvite.data.error, 'TEACHER_INVITE_USED');
  });

  it('SEC-03: rejects oversized JSON payloads with HTTP 413 PAYLOAD_TOO_LARGE', async () => {
    const big = JSON.stringify({ identifier: 'a'.repeat(80 * 1024), password: 'x' });
    const res = await api<{ error: string }>('POST', '/api/v1/auth/login', { body: big });
    assert.equal(res.status, 413);
    assert.equal(res.data.error, 'PAYLOAD_TOO_LARGE');
  });

  it('SEC-04: prevents BOLA takeover of trialUserId without matching Bearer token and rotates trial token', async () => {
    const victimTrial = await api<AuthResponse>('POST', '/api/v1/auth/trial', {
      body: { stagePreference: 'EM_1_3', courseId: 'ceara-em-piloto', xpGoal: 20 },
    });
    const attackerTrial = await api<AuthResponse>('POST', '/api/v1/auth/trial', {
      body: { stagePreference: 'EM_1_3', courseId: 'ceara-em-piloto', xpGoal: 20 },
    });

    const noToken = await api<{ error: string }>('POST', '/api/v1/auth/register', {
      body: {
        username: 'hijack_1',
        displayName: 'Hijack',
        email: 'hijack1@example.com',
        password: 'SenhaForte!2026',
        trialUserId: victimTrial.data.user.id,
      },
    });
    assert.equal(noToken.status, 401);
    assert.equal(noToken.data.error, 'TRIAL_AUTH_REQUIRED');

    const wrongToken = await api<{ error: string }>('POST', '/api/v1/auth/register', {
      token: attackerTrial.data.token,
      body: {
        username: 'hijack_2',
        displayName: 'Hijack',
        email: 'hijack2@example.com',
        password: 'SenhaForte!2026',
        trialUserId: victimTrial.data.user.id,
      },
    });
    assert.equal(wrongToken.status, 403);
    assert.equal(wrongToken.data.error, 'FORBIDDEN_TRIAL_CONVERSION');

    const validUpgrade = await api<AuthResponse>('POST', '/api/v1/auth/register', {
      token: victimTrial.data.token,
      body: {
        username: 'victim_upgraded',
        displayName: 'Upgraded User',
        email: 'upgraded@example.com',
        password: 'SenhaForte!2026',
        trialUserId: victimTrial.data.user.id,
      },
    });
    assert.equal(validUpgrade.status, 201);

    // Old trial token revoked after upgrade
    const oldTokenCheck = await api('GET', '/api/v1/users/me', { token: victimTrial.data.token });
    assert.equal(oldTokenCheck.status, 401);
  });

  it('rejects short passwords (<8), hashes passwords with per-user scrypt salt, and stores SHA-256 session tokens', async () => {
    const weak = await api<{ error: string }>('POST', '/api/v1/auth/register', {
      body: {
        username: 'weak_user',
        displayName: 'Weak User',
        email: 'weak@example.com',
        password: '1234',
      },
    });
    assert.equal(weak.status, 422);

    const reg = await api<AuthResponse>('POST', '/api/v1/auth/register', {
      body: {
        username: 'ana_pesquisadora',
        displayName: 'Ana Cariri',
        email: 'ana@example.com',
        password: 'SenhaForte!2026',
        ageGroup: 'teen_12_17',
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.ageGroup, 'teen_12_17');
    assert.equal(reg.data.user.ageRestricted, true);
    assert.equal(reg.data.user.adsPersonalizedOptOut, true);

    const userRow = db
      .prepare(`SELECT password_hash FROM users WHERE id = ?`)
      .get(reg.data.user.id) as { password_hash: string };
    assert.ok(userRow.password_hash.startsWith('scrypt$'));

    const rawTokenInDb = db
      .prepare(`SELECT token FROM auth_sessions WHERE token = ?`)
      .get(reg.data.token);
    assert.equal(rawTokenInDb, undefined);

    const hashedTokenInDb = db
      .prepare(`SELECT token FROM auth_sessions WHERE token = ?`)
      .get(hashSessionToken(reg.data.token)) as { token: string } | undefined;
    assert.ok(hashedTokenInDb);
  });

  it('prevents schoolsMode privilege escalation via PATCH /users/me', async () => {
    const trial = await api<AuthResponse>('POST', '/api/v1/auth/trial', {
      body: { stagePreference: 'EM_1_3', courseId: 'ceara-em-piloto', xpGoal: 20 },
    });
    assert.equal(trial.status, 201);

    const patched = await api<{ user: { schoolsMode: boolean; jandaiaVoiceMode: string } }>(
      'PATCH',
      '/api/v1/users/me',
      {
        token: trial.data.token,
        body: { schoolsMode: true, jandaiaVoiceMode: 'historiador' },
      },
    );
    assert.equal(patched.status, 200);
    assert.equal(patched.data.user.schoolsMode, false);
    assert.equal(patched.data.user.jandaiaVoiceMode, 'historiador');
  });

  it('SEC-06: supports blindMode, overrides forged correctness & maxInLessonStreak, and strips dossier answer key', async () => {
    const trial = await api<AuthResponse>('POST', '/api/v1/auth/trial', {
      body: { stagePreference: 'EM_1_3', courseId: 'ceara-em-piloto', xpGoal: 20 },
    });
    const token = trial.data.token;

    // Dossier GET must not expose answer key, rubric keywords or modelSynthesis
    const dosGet = await api<{ dossier: Record<string, unknown> }>(
      'GET',
      '/api/v1/research/dossiers/dos-social-jangadeiros',
      { token },
    );
    assert.equal(dosGet.status, 200);
    const dos = dosGet.data.dossier as {
      modelSynthesis?: unknown;
      step1ExternalCritique: { correctOptionId?: unknown; explanation?: unknown };
      step3Comparison: { correctOptionId?: unknown };
      rubric: Array<{ keywords?: unknown }>;
      documents: Array<{ highlightSegments: Array<{ isRelevantEvidence?: unknown }> }>;
    };
    assert.equal(dos.modelSynthesis, undefined);
    assert.equal(dos.step1ExternalCritique.correctOptionId, undefined);
    assert.equal(dos.step1ExternalCritique.explanation, undefined);
    assert.equal(dos.step3Comparison.correctOptionId, undefined);
    assert.equal(dos.rubric[0]!.keywords, undefined);
    assert.equal(dos.documents[0]!.highlightSegments[0]!.isRelevantEvidence, undefined);

    const created = await api<{
      session: {
        id: string;
        challenges: Array<{
          id: string;
          challengeType: string;
          claimId: string;
          bnccCode: string;
          payload: Record<string, unknown>;
        }>;
      };
    }>('POST', '/api/v1/sessions', {
      token,
      body: {
        courseId: 'ceara-em-piloto',
        nodeId: 'u1-n1-povos-indigenas',
        sessionType: 'LESSON',
        blindMode: true,
      },
    });
    assert.equal(created.status, 201);
    const ch = created.data.session.challenges[0]!;
    assert.equal(ch.payload.correctOptionId, undefined);

    // Forge correct: true AND maxInLessonStreak: 999
    const completed = await api<{ verificationMode: string; bonusXp: number }>(
      'PUT',
      `/api/v1/sessions/${created.data.session.id}`,
      {
        token,
        body: {
          maxInLessonStreak: 999,
          endedEarly: false,
          results: [
            {
              challengeId: ch.id,
              challengeType: ch.challengeType,
              claimId: ch.claimId,
              bnccCode: ch.bnccCode,
              correct: true,
              score: 1,
              attempts: 1,
              indicatorType: 'NORMAL',
              submission: {
                challengeType: ch.challengeType,
                selectedOptionId: '__opcao_errada_forjada__',
              },
            },
          ],
        },
      },
    );
    assert.equal(completed.status, 200);
    assert.equal(completed.data.verificationMode, 'server_graded');
    assert.equal(completed.data.bonusXp, 0);

    const stored = db
      .prepare(`SELECT results_json, max_in_lesson_streak FROM lesson_sessions WHERE id = ?`)
      .get(created.data.session.id) as { results_json: string; max_in_lesson_streak: number };
    const storedResults = JSON.parse(stored.results_json) as Array<{ correct: boolean; score: number }>;
    assert.equal(storedResults[0]!.correct, false);
    assert.equal(storedResults[0]!.score, 0);
    assert.equal(stored.max_in_lesson_streak, 0);

    // Ensure MISTAKES_REVIEW never consumes user hearts
    const review = await api<{ session: { heartsType: string } }>('POST', '/api/v1/sessions', {
      token,
      body: { courseId: 'ceara-em-piloto', sessionType: 'MISTAKES_REVIEW' },
    });
    assert.equal(review.status, 201);
    assert.equal(review.data.session.heartsType, 'unlimitedHearts');
  });

  it('SEC-08 & SEC-09: exports full LGPD Art. 18 records, purges expired sessions, and supports logout-all', async () => {
    const reg = await api<AuthResponse>('POST', '/api/v1/auth/register', {
      body: {
        username: 'lgpd_full_user',
        displayName: 'Titular LGPD',
        email: 'lgpd@example.com',
        password: 'SenhaForte!2026',
      },
    });
    const login2 = await api<AuthResponse>('POST', '/api/v1/auth/login', {
      body: { identifier: 'lgpd_full_user', password: 'SenhaForte!2026' },
    });
    const token = reg.data.token;

    await api('POST', '/api/v1/research/foundations/mod-bloch-oficio/complete', {
      token,
      body: { selectedOptionId: 'b', voiceMode: 'escolar' },
    });

    const pilot = RESEARCH_BUNDLE.dossiers.find((d) => d.id === 'dos-social-jangadeiros')!;
    const relevantIds = pilot.documents
      .flatMap((d) => d.highlightSegments)
      .filter((s) => s.isRelevantEvidence)
      .map((s) => s.id);
    await api('POST', `/api/v1/research/dossiers/${pilot.id}/submit`, {
      token,
      body: {
        selectedOptionStep1: pilot.step1ExternalCritique.correctOptionId,
        selectedSegmentIds: relevantIds,
        selectedOptionStep3: pilot.step3Comparison.correctOptionId,
        opinionText:
          'No contexto do tráfico interprovincial de 1881 a 1884 em Fortaleza, o bloqueio dos jangadeiros e a ata da Sociedade Libertadora mostram intencionalidade militante, silêncios de memória e protagonismo popular múltiplo.',
        voiceMode: 'vestibular',
      },
    });
    await api('POST', '/api/v1/certificates/issue', {
      token,
      body: { scope: 'research_dossier', targetId: pilot.id },
    });

    const exported = await api<UserDataExportResponse>('GET', '/api/v1/users/me/export', { token });
    assert.equal(exported.status, 200);
    assert.equal(exported.data.researchSubmissions.length, 1);
    assert.equal(exported.data.certificates.length, 1);
    assert.equal(exported.data.researchFoundations.length, 1);
    assert.ok(typeof exported.data.researchSubmissions[0]!.submission.opinionText === 'string');

    // Expired session purge
    db.prepare(
      `INSERT INTO auth_sessions (token, user_id, csrf_token, expires_at, created_at)
       VALUES (?, ?, 'csrf_old', '2020-01-01T00:00:00.000Z', '2019-12-01T00:00:00.000Z')`,
    ).run(hashSessionToken('expired_tok'), reg.data.user.id);
    const purged = purgeExpiredSessions(db, Date.now());
    assert.ok(purged >= 1);

    // logout-all revokes both active tokens
    const revAll = await api<{ ok: boolean; revokedCount: number }>('POST', '/api/v1/auth/logout-all', {
      token,
    });
    assert.equal(revAll.status, 200);
    assert.ok(revAll.data.revokedCount >= 2);

    assert.equal((await api('GET', '/api/v1/users/me', { token })).status, 401);
    assert.equal((await api('GET', '/api/v1/users/me', { token: login2.data.token })).status, 401);
  });

  it('SEC-05: ignores spoofed X-Forwarded-For without TRUST_PROXY and bounds rate-limit bucket memory', () => {
    const limiter = createRateLimiter(
      { auth: { max: 2, windowMs: 60_000 } },
      { trustProxy: false, maxBuckets: 3 },
    );
    const makeReq = (xff: string) =>
      ({
        headers: { 'x-forwarded-for': xff },
        socket: { remoteAddress: '10.0.0.9' },
      }) as unknown as http.IncomingMessage;

    const now = Date.now();
    assert.equal(limiter(makeReq('1.1.1.1'), 'POST', '/api/v1/auth/login', now).allowed, true);
    assert.equal(limiter(makeReq('2.2.2.2'), 'POST', '/api/v1/auth/login', now).allowed, true);
    assert.equal(limiter(makeReq('3.3.3.3'), 'POST', '/api/v1/auth/login', now).allowed, false);

    // Cap enforcement on login identifiers
    for (let i = 0; i < 10; i++) {
      limiter.checkIdentifier(`user_${i}`, now);
    }
    assert.ok(limiter.bucketCount() <= 3);
  });

  it('SEC-07: masks unexpected HTTP 500 error details in NODE_ENV=production', async () => {
    const closedDb = openDatabase(':memory:');
    closedDb.close();
    const faultyServer = http.createServer(
      createRequestHandler(closedDb, () => Date.now(), {
        staticDir: false,
        disableRateLimit: true,
      }),
    );
    await new Promise<void>((resolve) => faultyServer.listen(0, '127.0.0.1', resolve));
    const addr = faultyServer.address() as AddressInfo;
    const prevEnv = process.env.NODE_ENV;
    const prevError = console.error;
    try {
      process.env.NODE_ENV = 'production';
      console.error = () => {};
      const res = await fetch(`http://127.0.0.1:${addr.port}/api/v1/auth/trial`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stagePreference: 'EM_1_3', courseId: 'ceara-em-piloto', xpGoal: 20 }),
      });
      assert.equal(res.status, 500);
      const body = (await res.json()) as { error: string; message: string; requestId?: string };
      assert.equal(body.error, 'INTERNAL_SERVER_ERROR');
      assert.equal(body.message, 'Erro interno do servidor.');
      assert.ok(typeof body.requestId === 'string' && body.requestId.length > 0);
    } finally {
      console.error = prevError;
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
      await new Promise<void>((resolve) => faultyServer.close(() => resolve()));
    }
  });

  it('enforces HTTP 429 rate limiting on auth routes', async () => {
    const limitedServer = http.createServer(
      createRequestHandler(db, () => Date.now(), {
        staticDir: false,
        rateLimits: { auth: { max: 2, windowMs: 60_000 } },
      }),
    );
    await new Promise<void>((resolve) => limitedServer.listen(0, '127.0.0.1', resolve));
    const addr = limitedServer.address() as AddressInfo;
    const url = `http://127.0.0.1:${addr.port}/api/v1/auth/login`;
    try {
      const r1 = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const r2 = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const r3 = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      assert.equal(r1.status, 401);
      assert.equal(r2.status, 401);
      assert.equal(r3.status, 429);
    } finally {
      await new Promise<void>((resolve) => limitedServer.close(() => resolve()));
    }
  });
});
