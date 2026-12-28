import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import zlib from 'node:zlib';
import { getStoragePersistence, openDatabase, runInTransaction } from '../../apps/api/src/db/client.ts';
import { seedDatabase } from '../../apps/api/src/db/seed.ts';
import { createRequestHandler } from '../../apps/api/src/router.ts';
import { createTrialUser, registerUser } from '../../apps/api/src/services/auth-service.ts';
import { processBillingWebhook, signBillingPayload } from '../../apps/api/src/services/billing-webhook-service.ts';
import { completeSession, createSession } from '../../apps/api/src/services/session-service.ts';
import { activateSchoolMembership, getTeacherDashboard } from '../../apps/api/src/services/team-teacher-service.ts';

function httpGetRaw(
  url: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
      res.on('end', () =>
        resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }),
      );
    });
    req.on('error', reject);
  });
}

describe('Architecture, Persistence, ACID & Performance (ARC-01..ARC-07)', () => {
  it('ARC-01: configures busy_timeout, classifies ephemeral /tmp storage, and returns 503 when DB is unavailable', async () => {
    assert.equal(getStoragePersistence(':memory:'), 'memory');
    assert.equal(getStoragePersistence('/tmp/ape-acu.sqlite'), 'ephemeral_tmp');
    assert.equal(getStoragePersistence('/var/data/ape-acu.sqlite'), 'local_disk');

    const db = openDatabase(':memory:');
    seedDatabase(db);
    const timeoutRow = db.prepare('PRAGMA busy_timeout').get() as { timeout: number };
    assert.equal(timeoutRow.timeout, 5000);

    const server = http.createServer(
      createRequestHandler(db, () => Date.now(), { staticDir: false, disableRateLimit: true }),
    );
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;

    try {
      const okRes = await fetch(`http://127.0.0.1:${addr.port}/api/v1/health`);
      assert.equal(okRes.status, 200);
      const okJson = (await okRes.json()) as { ok: boolean; storagePersistence: string };
      assert.equal(okJson.ok, true);
      assert.equal(okJson.storagePersistence, 'memory');

      db.close();
      const failRes = await fetch(`http://127.0.0.1:${addr.port}/api/v1/health`);
      assert.equal(failRes.status, 503);
      const failJson = (await failRes.json()) as { ok: boolean; error: string };
      assert.equal(failJson.ok, false);
      assert.equal(failJson.error, 'DB_UNAVAILABLE');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('ARC-02: supports nested SAVEPOINT transactions and rolls back partial writes in completeSession and processBillingWebhook', () => {
    const db = openDatabase(':memory:');
    seedDatabase(db);
    try {
      const trial = createTrialUser(db, {
        stagePreference: 'EM_1_3',
        courseId: 'ceara-em-piloto',
        xpGoal: 20,
      });

      // Nested SAVEPOINT rollback leaves outer transaction intact
      runInTransaction(db, () => {
        db.prepare(`UPDATE users SET display_name = 'Externo' WHERE id = ?`).run(trial.user.id);
        assert.throws(() => {
          runInTransaction(db, () => {
            db.prepare(`UPDATE users SET display_name = 'InternoFalho' WHERE id = ?`).run(trial.user.id);
            throw new Error('inner-boom');
          });
        }, /inner-boom/);
      });
      const afterNested = db
        .prepare(`SELECT display_name FROM users WHERE id = ?`)
        .get(trial.user.id) as { display_name: string };
      assert.equal(afterNested.display_name, 'Externo');

      // Force failure inside billing_webhook_ledger insert after users UPDATE
      db.exec(`
        CREATE TRIGGER trg_fail_ledger
        BEFORE INSERT ON billing_webhook_ledger
        BEGIN
          SELECT RAISE(ABORT, 'simulated ledger failure');
        END;
      `);
      const payload = {
        eventId: 'evt_atomic_1',
        provider: 'sandbox' as const,
        eventType: 'subscription.activated' as const,
        userId: trial.user.id,
        tier: 'acervo' as const,
      };
      const rawBody = JSON.stringify(payload);
      assert.throws(() =>
        processBillingWebhook(db, rawBody, signBillingPayload(rawBody), payload),
      );
      const userAfterFail = db
        .prepare(`SELECT subscription_tier FROM users WHERE id = ?`)
        .get(trial.user.id) as { subscription_tier: string };
      assert.equal(userAfterFail.subscription_tier, 'free');
      db.exec(`DROP TRIGGER trg_fail_ledger;`);

      // Force failure inside xp_summaries write during completeSession after lesson_sessions UPDATE
      const created = createSession(db, trial.user.id, {
        courseId: 'ceara-em-piloto',
        nodeId: 'u1-n1-povos-indigenas',
        sessionType: 'LESSON',
      });
      const ch = created.session.challenges[0]!;
      db.exec(`
        CREATE TRIGGER trg_fail_xp_summary
        BEFORE INSERT ON xp_summaries
        BEGIN
          SELECT RAISE(ABORT, 'simulated xp summary failure');
        END;
      `);
      assert.throws(() =>
        completeSession(db, trial.user.id, created.session.id, {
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
            },
          ],
        }),
      );
      const sessRow = db
        .prepare(`SELECT status, xp_gain FROM lesson_sessions WHERE id = ?`)
        .get(created.session.id) as { status: string; xp_gain: number };
      assert.equal(sessRow.status, 'started');
      assert.equal(sessRow.xp_gain, 0);
      const userXp = db
        .prepare(`SELECT total_xp FROM users WHERE id = ?`)
        .get(trial.user.id) as { total_xp: number };
      assert.equal(userXp.total_xp, 0);
    } finally {
      db.close();
    }
  });

  it('ARC-03: streams precompressed .br/.gz sidecars and serves 50 concurrent requests without errors', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ape-acu-arc03-'));
    const staticDir = path.join(tmpRoot, 'dist');
    fs.mkdirSync(path.join(staticDir, '_expo', 'static'), { recursive: true });
    fs.writeFileSync(
      path.join(staticDir, 'index.html'),
      '<!DOCTYPE html><html lang="pt-BR"><head><title>Ape-Açu</title></head><body>OK</body></html>',
    );
    const jsPath = path.join(staticDir, '_expo', 'static', 'app.js');
    const jsBuf = Buffer.from(`// ape-acu\n${'export const x = "ceara";\n'.repeat(120)}`, 'utf8');
    const brBuf = zlib.brotliCompressSync(jsBuf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } });
    const gzBuf = zlib.gzipSync(jsBuf, { level: 9 });
    fs.writeFileSync(jsPath, jsBuf);
    fs.writeFileSync(`${jsPath}.br`, brBuf);
    fs.writeFileSync(`${jsPath}.gz`, gzBuf);

    const db = openDatabase(':memory:');
    seedDatabase(db);
    const server = http.createServer(
      createRequestHandler(db, () => Date.now(), { staticDir, disableRateLimit: true }),
    );
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    try {
      const brRes = await httpGetRaw(`${baseUrl}/_expo/static/app.js`, { 'Accept-Encoding': 'br' });
      assert.equal(brRes.status, 200);
      assert.equal(brRes.headers['content-encoding'], 'br');
      assert.equal(Number(brRes.headers['content-length']), brBuf.length);
      assert.equal(zlib.brotliDecompressSync(brRes.body).toString('utf8'), jsBuf.toString('utf8'));

      const gzRes = await httpGetRaw(`${baseUrl}/_expo/static/app.js`, { 'Accept-Encoding': 'gzip' });
      assert.equal(gzRes.status, 200);
      assert.equal(gzRes.headers['content-encoding'], 'gzip');
      assert.equal(Number(gzRes.headers['content-length']), gzBuf.length);
      assert.equal(zlib.gunzipSync(gzRes.body).toString('utf8'), jsBuf.toString('utf8'));

      const burst = await Promise.all(
        Array.from({ length: 50 }, (_, idx) =>
          httpGetRaw(
            idx % 2 === 0 ? `${baseUrl}/_expo/static/app.js` : `${baseUrl}/historia-do-ceara`,
            { 'Accept-Encoding': 'br' },
          ),
        ),
      );
      assert.ok(burst.every((r) => r.status === 200 && r.headers['content-encoding'] === 'br'));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('ARC-06: aggregates getTeacherDashboard via JOIN for 1200 students (>999 SQLite variable limit)', () => {
    const db = openDatabase(':memory:');
    seedDatabase(db);
    try {
      const teacher = registerUser(db, {
        username: 'prof_escala_1200',
        displayName: 'Prof Escala',
        email: 'prof1200@escola.ce.gov.br',
        password: 'SenhaDocente!2026',
      });
      activateSchoolMembership(db, teacher.user.id, {
        schoolCode: 'DOCENTE-CEARA-2026',
        role: 'teacher',
      });

      const nowIso = new Date().toISOString();
      const insertUser = db.prepare(
        `INSERT INTO users (id, display_name, is_trial_user, stage_preference, current_course_id, timezone_offset, created_at)
         VALUES (?, ?, 1, 'EM_1_3', 'ceara-em-piloto', '-300', ?)`,
      );
      const insertMember = db.prepare(
        `INSERT INTO school_memberships (user_id, school_code, role, verified, created_at)
         VALUES (?, 'CEARA-ESCOLA-2026', 'student', 1, ?)`,
      );

      runInTransaction(db, () => {
        for (let i = 0; i < 1200; i++) {
          const id = `bulk_stu_${i}`;
          insertUser.run(id, `Aluno ${i}`, nowIso);
          insertMember.run(id, nowIso);
        }
      });

      const dashboard = getTeacherDashboard(db, teacher.user.id);
      assert.equal(dashboard.schoolCode, 'CEARA-ESCOLA-2026');
      assert.equal(dashboard.totalStudents, 1200);
      assert.equal(dashboard.activeLast7d, 0);
    } finally {
      db.close();
    }
  });

  it('ARC-07: emits X-Request-Id header and structured JSON logs without leaking Authorization secrets', async () => {
    const db = openDatabase(':memory:');
    seedDatabase(db);
    const logs: string[] = [];
    const origLog = console.log;
    const server = http.createServer(
      createRequestHandler(db, () => Date.now(), {
        staticDir: false,
        disableRateLimit: true,
        logRequests: true,
      }),
    );
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;

    try {
      console.log = (msg: unknown) => logs.push(String(msg));
      const res = await fetch(`http://127.0.0.1:${addr.port}/api/v1/health`, {
        headers: { Authorization: 'Bearer super_secret_token_never_log' },
      });
      assert.equal(res.status, 200);
      const reqId = res.headers.get('x-request-id');
      assert.ok(reqId && reqId.length >= 6);
      assert.equal(logs.length, 1);
      const parsed = JSON.parse(logs[0]!) as Record<string, unknown>;
      assert.equal(parsed.requestId, reqId);
      assert.equal(parsed.method, 'GET');
      assert.equal(parsed.path, '/api/v1/health');
      assert.equal(parsed.status, 200);
      assert.equal(typeof parsed.durationMs, 'number');
      assert.ok(!logs[0]!.includes('super_secret_token_never_log'));
    } finally {
      console.log = origLog;
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    }
  });
});
