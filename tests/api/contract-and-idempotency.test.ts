import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import type {
  AuthResponse,
  CoursePathResponse,
  CreateSessionResponse,
  UserHydrationResponse,
} from '@ape-acu/shared';
import { openDatabase } from '../../apps/api/src/db/client.ts';
import { seedDatabase } from '../../apps/api/src/db/seed.ts';
import { createApiServer } from '../../apps/api/src/server.ts';

describe('API Contract (32 endpoints), SQLite 22 tables and Idempotency-Key', () => {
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

  it('has all 31 SQLite tables (22 core + 4 Iceberg/Security + 4 Fase E + 1 teacher_invites) and responds to all core HTTP endpoints', async () => {
    const tables = dbRef
      .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`)
      .all();
    assert.equal(tables.length, 31);

    // 1. GET /api/v1/health
    const health = await api<{ ok: boolean; db: string; courseCount: number }>('GET', '/api/v1/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);
    assert.equal(health.data.db, 'sqlite');
    assert.ok(health.data.courseCount >= 1);

    // 8. GET /api/v1/config
    const cfg = await api<{ featureFlags: Record<string, unknown> }>('GET', '/api/v1/config');
    assert.equal(cfg.status, 200);
    assert.equal(cfg.data.featureFlags.offline_prefetch_limit, 8);

    // 10. GET /api/v1/courses
    const courses = await api<{ courses: Array<{ id: string }> }>('GET', '/api/v1/courses?stage=EM_1_3');
    assert.equal(courses.status, 200);
    assert.ok(courses.data.courses.some((c) => c.id === 'ceara-em-piloto'));

    // 32. GET /api/v1/glossary
    const glossary = await api<{ claims: unknown[]; primarySources: unknown[] }>(
      'GET',
      '/api/v1/glossary?claimId=CL-002',
    );
    assert.equal(glossary.status, 200);
    assert.equal(glossary.data.claims.length, 1);

    // 2. POST /api/v1/auth/trial
    const trial = await api<AuthResponse>('POST', '/api/v1/auth/trial', {
      body: { stagePreference: 'EM_1_3', courseId: 'ceara-em-piloto', xpGoal: 20 },
    });
    assert.equal(trial.status, 201);
    assert.equal(trial.data.user.isTrialUser, true);

    // 3. POST /api/v1/auth/register (upgrade trial user — requires Bearer of trial account per SEC-04)
    const reg = await api<AuthResponse>('POST', '/api/v1/auth/register', {
      token: trial.data.token,
      body: {
        username: 'maria_cariri',
        displayName: 'Maria do Cariri',
        email: 'maria@ape-acu.local',
        password: 'senha_segura',
        trialUserId: trial.data.user.id,
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.isTrialUser, false);
    const token = reg.data.token;

    // 5. POST /api/v1/auth/logout & 4. POST /api/v1/auth/login
    const logout = await api('POST', '/api/v1/auth/logout', { token });
    assert.equal(logout.status, 200);
    const meAfterLogout = await api('GET', '/api/v1/users/me', { token });
    assert.equal(meAfterLogout.status, 401);

    const login = await api<AuthResponse>('POST', '/api/v1/auth/login', {
      body: { identifier: 'maria_cariri', password: 'senha_segura' },
    });
    assert.equal(login.status, 200);
    const activeToken = login.data.token;

    // 6. GET /api/v1/users/me & 7. PATCH /api/v1/users/me
    const me = await api<UserHydrationResponse>('GET', '/api/v1/users/me', { token: activeToken });
    assert.equal(me.status, 200);
    assert.equal(me.data.achievements?.length, 13);

    const patched = await api('PATCH', '/api/v1/users/me', {
      token: activeToken,
      body: { xpGoal: 30, darkMode: true },
    });
    assert.equal(patched.status, 200);

    // 9. PATCH /api/v1/experiments/:name
    const exp = await api<{ treated: boolean }>('PATCH', '/api/v1/experiments/ads_sim_disable_test', {
      token: activeToken,
      idempotencyKey: 'exp-1',
      body: { condition: 'control', context: 'test' },
    });
    assert.equal(exp.status, 200);
    assert.equal(exp.data.treated, true);

    // 11. GET /api/v1/courses/:courseId/path
    const pathRes = await api<CoursePathResponse>(
      'GET',
      '/api/v1/courses/ceara-em-piloto/path?prefetchAhead=8',
      { token: activeToken },
    );
    assert.equal(pathRes.status, 200);
    assert.equal(pathRes.data.nodes.length, 38);
    assert.ok(pathRes.data.prefetchedSessions.length >= 3);

    // Guard check: locked node returns 403 LOCKED
    const lockedTry = await api('POST', '/api/v1/sessions', {
      token: activeToken,
      body: { courseId: 'ceara-em-piloto', nodeId: 'u2-n1-confederacao-equador', sessionType: 'LESSON' },
    });
    assert.equal(lockedTry.status, 403);

    // 12. POST /api/v1/sessions
    const sess = await api<CreateSessionResponse>('POST', '/api/v1/sessions', {
      token: activeToken,
      body: { courseId: 'ceara-em-piloto', nodeId: 'u1-n1-povos-indigenas', sessionType: 'LESSON' },
    });
    assert.equal(sess.status, 201);
    const ch = sess.data.session.challenges[0]!;

    // 14. PUT /api/v1/users/me/remove-heart (idempotent)
    const rmHeart1 = await api<{ hearts: number }>('PUT', '/api/v1/users/me/remove-heart', {
      token: activeToken,
      idempotencyKey: 'heart-1',
      body: { sessionId: sess.data.session.id, challengeId: ch.id },
    });
    const rmHeart2 = await api<{ hearts: number }>('PUT', '/api/v1/users/me/remove-heart', {
      token: activeToken,
      idempotencyKey: 'heart-1',
      body: { sessionId: sess.data.session.id, challengeId: ch.id },
    });
    assert.equal(rmHeart1.data.hearts, 4);
    assert.equal(rmHeart2.data.hearts, 4);

    // Advance clock 18000s (5h) -> GET /users/me regenerates heart back to 5
    clockMs += 18_000_000;
    const regenMe = await api<UserHydrationResponse>('GET', '/api/v1/users/me', { token: activeToken });
    assert.equal(regenMe.data.heartsState.hearts, 5);

    // 13. PUT /api/v1/sessions/:id (with 1 wrong answer + Idempotency-Key replay)
    const completePayload = {
      results: [
        {
          challengeId: ch.id,
          challengeType: ch.challengeType,
          claimId: ch.claimId,
          bnccCode: ch.bnccCode,
          correct: false,
          score: 0,
          attempts: 1,
          indicatorType: 'NORMAL',
        },
      ],
      maxInLessonStreak: 0,
      endedEarly: false,
    };
    const comp1 = await api<{ xpGain: number }>('PUT', `/api/v1/sessions/${sess.data.session.id}`, {
      token: activeToken,
      idempotencyKey: 'sess-done-1',
      body: completePayload,
    });
    const comp2 = await api<{ xpGain: number }>('PUT', `/api/v1/sessions/${sess.data.session.id}`, {
      token: activeToken,
      idempotencyKey: 'sess-done-1',
      body: completePayload,
    });
    assert.equal(comp1.status, 200);
    assert.equal(comp1.data.xpGain, 10);
    assert.equal(comp2.status, 200);
    assert.equal(comp2.data.xpGain, 10);

    // 15. GET /api/v1/users/me/mistakes & 16. POST /api/v1/users/me/mistakes/resolve
    const mistakes = await api<{ totalOpen: number }>('GET', '/api/v1/users/me/mistakes?limit=10', {
      token: activeToken,
    });
    assert.equal(mistakes.status, 200);
    assert.equal(mistakes.data.totalOpen, 1);

    const resolved = await api<{ resolvedCount: number }>('POST', '/api/v1/users/me/mistakes/resolve', {
      token: activeToken,
      body: { challengeIds: [ch.id] },
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.data.resolvedCount, 1);

    // 17. GET /api/v1/shop/items & 18. POST /api/v1/shop/purchase
    const shop = await api<{ gemsSmt: number; items: Array<{ itemId: string; effectivePriceSmt: number }> }>(
      'GET',
      '/api/v1/shop/items',
      { token: activeToken },
    );
    assert.equal(shop.status, 200);
    const buyXpBoost = await api<{ gemsSmt: number }>('POST', '/api/v1/shop/purchase', {
      token: activeToken,
      idempotencyKey: 'buy-1',
      body: { itemId: 'xp_boost_15_gift', quantity: 1, recipientBotId: 'bot-friend-luzia' },
    });
    assert.equal(buyXpBoost.status, 200);

    // Insufficient SMT -> 402
    const buyTooMuch = await api('POST', '/api/v1/shop/purchase', {
      token: activeToken,
      idempotencyKey: 'buy-fail-1',
      body: { itemId: 'general_xp_boost', quantity: 5 },
    });
    assert.equal(buyTooMuch.status, 402);

    // 19. POST /subscriptions/preview, 20. mock-checkout, 21. family/invite
    const prev = await api<{ discountLabel: string }>('POST', '/api/v1/subscriptions/preview', {
      token: activeToken,
      body: { tier: 'acervo_family', billingCycle: 'annual', couponCode: 'CEARA2026' },
    });
    assert.equal(prev.status, 200);
    assert.ok(prev.data.discountLabel?.includes('Ceará 2026'));

    // Drain hearts to 0 and verify EMPTY_HEARTS blocks LESSON (403) while EARNBACK succeeds and restores +1 heart
    for (let h = 0; h < 5; h++) {
      await api('PUT', '/api/v1/users/me/remove-heart', {
        token: activeToken,
        idempotencyKey: `drain-${h}`,
        body: { sessionId: sess.data.session.id, challengeId: ch.id },
      });
    }
    const blockedEmpty = await api<{ error: string }>('POST', '/api/v1/sessions', {
      token: activeToken,
      body: { courseId: 'ceara-em-piloto', nodeId: 'u1-n1-povos-indigenas', sessionType: 'LESSON' },
    });
    assert.equal(blockedEmpty.status, 403);
    assert.equal(blockedEmpty.data.error, 'EMPTY_HEARTS');

    const earnbackCreate = await api<CreateSessionResponse>('POST', '/api/v1/sessions', {
      token: activeToken,
      body: { courseId: 'ceara-em-piloto', sessionType: 'EARNBACK' },
    });
    assert.equal(earnbackCreate.status, 201);
    const earnbackComplete = await api<{ heartsState: { hearts: number } }>(
      'PUT',
      `/api/v1/sessions/${earnbackCreate.data.session.id}`,
      {
        token: activeToken,
        idempotencyKey: 'earnback-done-1',
        body: { results: [], maxInLessonStreak: 0, endedEarly: false },
      },
    );
    assert.equal(earnbackComplete.status, 200);
    assert.equal(earnbackComplete.data.heartsState.hearts, 1);

    const checkout = await api<{ subscription: { familyInviteToken: string }; entitlements: { unlimitedHearts: boolean } }>(
      'POST',
      '/api/v1/subscriptions/mock-checkout',
      {
        token: activeToken,
        idempotencyKey: 'checkout-1',
        body: { tier: 'acervo_family', billingCycle: 'annual', couponCode: 'CEARA2026' },
      },
    );
    assert.equal(checkout.status, 201);
    assert.equal(checkout.data.entitlements.unlimitedHearts, true);

    const famInvite = await api<{ members: unknown[] }>('POST', '/api/v1/subscriptions/family/invite', {
      token: activeToken,
      body: { action: 'create', tokenOrBotId: 'bot-friend-luzia' },
    });
    assert.equal(famInvite.status, 200);
    assert.equal(famInvite.data.members.length, 2);

    // 22. GET /api/v1/quests & 23. POST /api/v1/quests/progress/batch
    const quests = await api<{ daily: unknown[]; friendsWeekly: { id: string } }>('GET', '/api/v1/quests', {
      token: activeToken,
    });
    assert.equal(quests.status, 200);
    assert.equal(quests.data.daily.length, 3);

    const questUpd = await api('POST', '/api/v1/quests/progress/batch', {
      token: activeToken,
      idempotencyKey: 'quest-batch-1',
      body: { metricUpdates: [{ metricKey: 'xp_earned', delta: 20 }] },
    });
    assert.equal(questUpd.status, 200);

    // 24. GET /api/v1/leaderboards/current (locked before 3 sessions, then unlocked after 2 more)
    const lbLocked = await api<{ unlocked: boolean; sessionsRemainingToUnlock: number }>(
      'GET',
      '/api/v1/leaderboards/current',
      { token: activeToken },
    );
    assert.equal(lbLocked.data.unlocked, false);
    assert.equal(lbLocked.data.sessionsRemainingToUnlock, 1);

    for (let s = 0; s < 2; s++) {
      const sCreate = await api<CreateSessionResponse>('POST', '/api/v1/sessions', {
        token: activeToken,
        body: { courseId: 'ceara-em-piloto', nodeId: 'u1-n1-povos-indigenas', sessionType: 'LESSON' },
      });
      await api('PUT', `/api/v1/sessions/${sCreate.data.session.id}`, {
        token: activeToken,
        idempotencyKey: `unlock-lb-${s}`,
        body: { results: [], maxInLessonStreak: 0, endedEarly: false },
      });
    }

    const lbUnlocked = await api<{ unlocked: boolean; rankings: unknown[] }>(
      'GET',
      '/api/v1/leaderboards/current',
      { token: activeToken },
    );
    assert.equal(lbUnlocked.data.unlocked, true);
    assert.equal(lbUnlocked.data.rankings.length, 30); // 1 user + 29 bots

    // 25. PATCH /api/v1/leaderboards/current/reaction
    const react = await api<{ ok: boolean; reactionCode: string }>(
      'PATCH',
      '/api/v1/leaderboards/current/reaction',
      { token: activeToken, body: { reactionCode: 'fogo' } },
    );
    assert.equal(react.status, 200);
    assert.equal(react.data.reactionCode, 'fogo');

    // 26. GET /api/v1/social/feed & 27. POST /api/v1/social/follow
    const feed = await api<{ connections: unknown[]; feed: Array<{ id: string }> }>('GET', '/api/v1/social/feed', {
      token: activeToken,
    });
    assert.equal(feed.status, 200);
    const firstEventId = feed.data.feed[0]!.id;
    const kudos = await api('POST', '/api/v1/social/follow', {
      token: activeToken,
      body: { action: 'kudos', targetId: firstEventId },
    });
    assert.equal(kudos.status, 200);

    // 28. GET /api/v1/notifications & 29. POST /api/v1/notifications/ack
    const notifs = await api<{ notifications: Array<{ id: string }>; unreadCount: number }>(
      'GET',
      '/api/v1/notifications',
      { token: activeToken },
    );
    assert.equal(notifs.status, 200);
    assert.ok(notifs.data.unreadCount >= 1);

    const ack = await api<{ acknowledgedCount: number }>('POST', '/api/v1/notifications/ack', {
      token: activeToken,
      body: { notificationIds: [notifs.data.notifications[0]!.id] },
    });
    assert.equal(ack.status, 200);
    assert.equal(ack.data.acknowledgedCount, 1);

    // 30. POST /api/v1/telemetry/batch (respects dnt)
    const dntOn = await api<{ accepted: number }>('POST', '/api/v1/telemetry/batch', {
      token: activeToken,
      body: { clientId: 'test', dnt: true, events: [{ eventType: 'session_end' }] },
    });
    assert.equal(dntOn.status, 202);
    assert.equal(dntOn.data.accepted, 0);

    const dntOff = await api<{ accepted: number }>('POST', '/api/v1/telemetry/batch', {
      token: activeToken,
      body: { clientId: 'test', dnt: false, events: [{ eventType: 'session_end' }] },
    });
    assert.equal(dntOff.status, 202);
    assert.equal(dntOff.data.accepted, 1);

    // 31. POST /api/v1/sync/batch
    const syncEmpty = await api<{ results: unknown[] }>('POST', '/api/v1/sync/batch', {
      token: activeToken,
      body: { operations: [] },
    });
    assert.equal(syncEmpty.status, 200);
  });
});
