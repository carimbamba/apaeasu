import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import type {
  AuthResponse,
  CreateSessionResponse,
  SyncBatchResponse,
  UserHydrationResponse,
} from '@ape-acu/shared';
import { openDatabase } from '../../apps/api/src/db/client.ts';
import { DEMO_PASSWORD, DEMO_USERNAME, seedDatabase } from '../../apps/api/src/db/seed.ts';
import { createApiServer } from '../../apps/api/src/server.ts';

describe('Offline sync batch, 29 bots progression, streak freeze/repair and achievements', () => {
  let baseUrl = '';
  let closeServer: () => Promise<void>;
  let clockMs = Date.UTC(2026, 11, 2, 15, 0, 0);
  let dbRef: ReturnType<typeof openDatabase>;

  async function api<T = Record<string, unknown>>(
    method: string,
    path: string,
    options?: { token?: string; body?: unknown; idempotencyKey?: string },
  ): Promise<{ status: number; data: T }> {
    const headers: Record<string, string> = {};
    if (options?.token) headers.Authorization = `Bearer ${options.token}`;
    if (options?.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
    if (options?.body !== undefined) headers['Content-Type'] = 'application/json';

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const data = (await res.json()) as T;
    return { status: res.status, data };
  }

  before(async () => {
    dbRef = openDatabase(':memory:');
    seedDatabase(dbRef);
    const { server } = createApiServer({
      db: dbRef,
      autoSeed: false,
      nowProvider: () => clockMs,
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    closeServer = () =>
      new Promise((resolve) => {
        server.close(() => {
          dbRef.close();
          resolve();
        });
      });
  });

  after(async () => {
    await closeServer();
  });

  it('reconciles offline operations idempotently without duplicating XP or SMT debits', async () => {
    const login = await api<AuthResponse>('POST', '/api/v1/auth/login', {
      body: { identifier: DEMO_USERNAME, password: DEMO_PASSWORD },
    });
    const token = login.data.token;
    const initialGems = login.data.user.gemsSmt; // 250

    const sess = await api<CreateSessionResponse>('POST', '/api/v1/sessions', {
      token,
      body: { courseId: 'ceara-em-piloto', nodeId: 'u1-n1-povos-indigenas', sessionType: 'LESSON' },
    });

    const batchPayload = {
      operations: [
        {
          idempotencyKey: 'offline-op-1',
          type: 'remove-heart',
          payload: { sessionId: sess.data.session.id, challengeId: 'ch-u1-01' },
        },
        {
          idempotencyKey: 'offline-op-2',
          type: 'reward',
          payload: { itemId: 'streak_freeze', quantity: 1 }, // -200 SMT
        },
        {
          idempotencyKey: 'offline-op-3',
          type: 'session',
          payload: {
            sessionId: sess.data.session.id,
            results: [
              {
                challengeId: 'ch-u1-01',
                challengeType: 'MULTIPLE_CHOICE_CONCEPT',
                claimId: 'CL-001',
                bnccCode: 'EM13CHS104',
                correct: true,
                score: 1,
                attempts: 1,
                indicatorType: 'NORMAL',
              },
            ],
            maxInLessonStreak: 1,
            endedEarly: false,
          },
        },
        {
          idempotencyKey: 'offline-op-4',
          type: 'experiment-treatment',
          payload: { name: 'ads_sim_disable_test', condition: 'control', context: 'offline' },
        },
      ],
    };

    const sync1 = await api<SyncBatchResponse>('POST', '/api/v1/sync/batch', {
      token,
      body: batchPayload,
    });
    assert.equal(sync1.status, 200);
    assert.equal(sync1.data.results.length, 4);
    assert.ok(sync1.data.reconciledUser.totalXp > 0);

    // Replay exact same offline batch -> zero duplicate XP, zero duplicate SMT charge
    const sync2 = await api<SyncBatchResponse>('POST', '/api/v1/sync/batch', {
      token,
      body: batchPayload,
    });
    assert.equal(sync2.status, 200);
    assert.equal(sync2.data.reconciledUser.totalXp, sync1.data.reconciledUser.totalXp);
    assert.equal(sync2.data.reconciledUser.gemsSmt, sync1.data.reconciledUser.gemsSmt);
    assert.ok(sync1.data.reconciledUser.gemsSmt < initialGems);

    // Partial failure returns 207 without failing valid operations
    const partial = await api<SyncBatchResponse>('POST', '/api/v1/sync/batch', {
      token,
      body: {
        operations: [
          {
            idempotencyKey: 'offline-op-bad',
            type: 'reward',
            payload: { itemId: 'non_existent_item', quantity: 1 },
          },
        ],
      },
    });
    assert.equal(partial.status, 207);
    assert.equal(partial.data.results[0]?.status, 400);
  });

  it('preserves streak across missed day using streak_freeze and handles 29-bot deterministic ranking', async () => {
    const login = await api<AuthResponse>('POST', '/api/v1/auth/login', {
      body: { identifier: DEMO_USERNAME, password: DEMO_PASSWORD },
    });
    const token = login.data.token;

    // Day +1 consecutive
    clockMs += 86_400_000;
    const s2 = await api<CreateSessionResponse>('POST', '/api/v1/sessions', {
      token,
      body: { courseId: 'ceara-em-piloto', nodeId: 'u1-n1-povos-indigenas', sessionType: 'LESSON' },
    });
    await api('PUT', `/api/v1/sessions/${s2.data.session.id}`, {
      token,
      idempotencyKey: 'streak-d2',
      body: { results: [], maxInLessonStreak: 0, endedEarly: false },
    });

    // Skip 1 full day (+2 days = gap 1 day) -> streak_freeze purchased earlier should protect streak!
    clockMs += 2 * 86_400_000;
    const s3 = await api<CreateSessionResponse>('POST', '/api/v1/sessions', {
      token,
      body: { courseId: 'ceara-em-piloto', nodeId: 'u1-n2-matias-beck', sessionType: 'LESSON' },
    });
    await api('PUT', `/api/v1/sessions/${s3.data.session.id}`, {
      token,
      idempotencyKey: 'streak-d4-frozen',
      body: { results: [], maxInLessonStreak: 0, endedEarly: false },
    });

    const me = await api<UserHydrationResponse>('GET', '/api/v1/users/me', { token });
    assert.equal(me.data.streakData.currentStreak, 3);
    assert.equal(me.data.streakData.freezeCount, 0);

    // 3 sessions completed -> leaderboard unlocked with 29 bots + 1 student
    const lb1 = await api<{ unlocked: boolean; rankings: Array<{ isBot: boolean; scoreXp: number }> }>(
      'GET',
      '/api/v1/leaderboards/current',
      { token },
    );
    assert.equal(lb1.data.unlocked, true);
    assert.equal(lb1.data.rankings.length, 30);
    assert.equal(lb1.data.rankings.filter((r) => r.isBot).length, 29);

    // Skip 3 full days (no freezes left) -> streak breaks with previousStreak = 3, eligible for 48h repair!
    clockMs += 3 * 86_400_000;
    const s4 = await api<CreateSessionResponse>('POST', '/api/v1/sessions', {
      token,
      body: { courseId: 'ceara-em-piloto', nodeId: 'u1-n2-matias-beck', sessionType: 'LESSON' },
    });
    const compLost = await api<{ streakData: { currentStreak: number; previousStreak: number; repairOffer: { eligible: boolean; requiredEarnbackSessions: number } } }>(
      'PUT',
      `/api/v1/sessions/${s4.data.session.id}`,
      {
        token,
        idempotencyKey: 'streak-lost-d7',
        body: { results: [], maxInLessonStreak: 0, endedEarly: false },
      },
    );
    assert.equal(compLost.data.streakData.currentStreak, 1);
    assert.equal(compLost.data.streakData.previousStreak, 3);
    assert.equal(compLost.data.streakData.repairOffer.eligible, true);
    assert.equal(compLost.data.streakData.repairOffer.requiredEarnbackSessions, 3);
  });
});
