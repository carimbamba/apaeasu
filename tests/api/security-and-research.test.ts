import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { RESEARCH_BUNDLE, type AuthResponse } from '@ape-acu/shared';
import { openDatabase } from '../../apps/api/src/db/client.ts';
import { seedDatabase } from '../../apps/api/src/db/seed.ts';
import { createRequestHandler } from '../../apps/api/src/router.ts';
import { hashSessionToken } from '../../apps/api/src/services/auth-service.ts';

let db: DatabaseSync;
let server: http.Server;
let baseUrl: string;

async function api<T>(
  method: string,
  path: string,
  opts?: { token?: string; body?: unknown },
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};
  if (opts?.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts?.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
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
        auth: { max: 20, windowMs: 60_000 },
        research_submit: { max: 20, windowMs: 60_000 },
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

describe('Security Hardening, LGPD & Research Iceberg API', () => {
  it('sets security headers and exposes storageReadyFor in /health', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    const json = (await res.json()) as { db: string; storageReadyFor: string };
    assert.equal(json.db, 'sqlite');
    assert.equal(json.storageReadyFor, 'sqlite_local');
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

  it('supports blindMode sessions and overrides forged correctness during authoritative grading', async () => {
    const trial = await api<AuthResponse>('POST', '/api/v1/auth/trial', {
      body: { stagePreference: 'EM_1_3', courseId: 'ceara-em-piloto', xpGoal: 20 },
    });
    const token = trial.data.token;

    const created = await api<{
      session: { id: string; challenges: Array<{ id: string; challengeType: string; claimId: string; bnccCode: string; payload: Record<string, unknown> }> };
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

    // Attempt to forge correct: true with wrong submission on MULTIPLE_CHOICE_CONCEPT
    const completed = await api<{
      verificationMode: string;
    }>('PUT', `/api/v1/sessions/${created.data.session.id}`, {
      token,
      body: {
        maxInLessonStreak: 1,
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
    });
    assert.equal(completed.status, 200);
    assert.equal(completed.data.verificationMode, 'server_graded');

    const stored = db
      .prepare(`SELECT results_json FROM lesson_sessions WHERE id = ?`)
      .get(created.data.session.id) as { results_json: string };
    const storedResults = JSON.parse(stored.results_json) as Array<{ correct: boolean; score: number }>;
    assert.equal(storedResults[0]!.correct, false);
    assert.equal(storedResults[0]!.score, 0);

    // Ensure MISTAKES_REVIEW never consumes user hearts
    const review = await api<{ session: { heartsType: string } }>('POST', '/api/v1/sessions', {
      token,
      body: { courseId: 'ceara-em-piloto', sessionType: 'MISTAKES_REVIEW' },
    });
    assert.equal(review.status, 201);
    assert.equal(review.data.session.heartsType, 'unlimitedHearts');
  });

  it('serves Research overview, gates extended dossier, evaluates pilot dossier, daily archive and jump-unit', async () => {
    const trial = await api<AuthResponse>('POST', '/api/v1/auth/trial', {
      body: { stagePreference: 'EM_1_3', courseId: 'ceara-em-piloto', xpGoal: 20 },
    });
    const token = trial.data.token;

    const overview = await api<{
      foundationModules: unknown[];
      areas: unknown[];
      dossiers: Array<{ id: string; lockedByPlan: boolean }>;
    }>('GET', '/api/v1/research/overview', { token });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.foundationModules.length, 4);
    assert.equal(overview.data.areas.length, 6);
    assert.equal(
      overview.data.dossiers.find((d) => d.id === 'dos-onhb-caldeirao-1936')?.lockedByPlan,
      true,
    );

    const gated = await api<{ error: string }>('GET', '/api/v1/research/dossiers/dos-onhb-caldeirao-1936', {
      token,
    });
    assert.equal(gated.status, 403);
    assert.equal(gated.data.error, 'RESEARCH_TIER_REQUIRED');

    const modRes = await api<{ correct: boolean; xpAwarded: number }>(
      'POST',
      '/api/v1/research/foundations/mod-bloch-oficio/complete',
      {
        token,
        body: { selectedOptionId: 'b', voiceMode: 'historiador' },
      },
    );
    assert.equal(modRes.status, 200);
    assert.equal(modRes.data.correct, true);
    assert.equal(modRes.data.xpAwarded, 15);

    const pilot = RESEARCH_BUNDLE.dossiers.find((d) => d.id === 'dos-social-jangadeiros')!;
    const relevantIds = pilot.documents
      .flatMap((d) => d.highlightSegments)
      .filter((s) => s.isRelevantEvidence)
      .map((s) => s.id);
    const dosRes = await api<{ evaluation: { totalScore: number; passed: boolean }; xpAwarded: number }>(
      'POST',
      `/api/v1/research/dossiers/${pilot.id}/submit`,
      {
        token,
        body: {
          selectedOptionStep1: pilot.step1ExternalCritique.correctOptionId,
          selectedSegmentIds: relevantIds,
          selectedOptionStep3: pilot.step3Comparison.correctOptionId,
          opinionText:
            'No contexto do tráfico interprovincial de 1881 a 1884 em Fortaleza, o bloqueio dos jangadeiros e a ata da Sociedade Libertadora mostram intencionalidade militante, silêncios de memória e protagonismo popular múltiplo.',
          voiceMode: 'vestibular',
        },
      },
    );
    assert.equal(dosRes.status, 200);
    assert.equal(dosRes.data.evaluation.passed, true);
    assert.equal(dosRes.data.xpAwarded, 35);

    const arch = await api<{ card: { id: string; correctOptionId: string } }>(
      'GET',
      '/api/v1/archive/today',
      { token },
    );
    assert.equal(arch.status, 200);
    const archAns = await api<{ correct: boolean; xpAwarded: number }>(
      'POST',
      '/api/v1/archive/today/answer',
      { token, body: { selectedOptionId: arch.data.card.correctOptionId } },
    );
    assert.equal(archAns.status, 200);
    assert.equal(archAns.data.correct, true);
    assert.equal(archAns.data.xpAwarded, 5);

    const jump = await api<{ unitIndex: number; pendingPrerequisitesCount: number }>(
      'POST',
      '/api/v1/courses/ceara-em-piloto/jump-unit',
      { token, body: { unitIndex: 2 } },
    );
    assert.equal(jump.status, 200);
    assert.equal(jump.data.unitIndex, 2);
    assert.ok(jump.data.pendingPrerequisitesCount >= 1);

    // LGPD export & account deletion
    const exported = await api<{ researchSubmissionsCount: number; foundationCompletedIds: string[] }>(
      'GET',
      '/api/v1/users/me/export',
      { token },
    );
    assert.equal(exported.status, 200);
    assert.equal(exported.data.researchSubmissionsCount, 1);
    assert.deepEqual(exported.data.foundationCompletedIds, ['mod-bloch-oficio']);

    const del = await api<{ deleted: boolean }>('DELETE', '/api/v1/users/me', { token });
    assert.equal(del.status, 200);
    assert.equal(del.data.deleted, true);

    const afterDel = await api('GET', '/api/v1/users/me', { token });
    assert.equal(afterDel.status, 401);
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
