import type { SyncBatchRequest, TelemetryBatchRequest } from '@ape-acu/shared';
import { getStorageBackendInfo } from '../db/client.ts';
import { authenticateBearer, requireBearer } from '../services/auth-service.ts';
import {
  getPublicConfig,
  ingestTelemetryBatch,
  treatExperiment,
} from '../services/config-telemetry-service.ts';
import { executeIdempotent } from '../services/errors.ts';
import { processSyncBatch } from '../services/sync-service.ts';
import { sendJson, type RouteContext } from './route-utils.ts';

export function handleSystemRoutes(ctx: RouteContext): boolean {
  const { db, req, res, method, path, body, idempotencyKey, nowMs } = ctx;

  // 1. GET /api/v1/health
  if (method === 'GET' && path === '/api/v1/health') {
    const storageInfo = getStorageBackendInfo(db);
    try {
      db.prepare(`SELECT 1 AS ok`).get();
      const row = db.prepare(`SELECT COUNT(*) AS cnt FROM curriculum_courses`).get() as { cnt: number };
      sendJson(res, 200, {
        ok: true,
        db: storageInfo.db,
        storageReadyFor: storageInfo.storageReadyFor,
        storagePersistence: storageInfo.storagePersistence,
        version: '1.0.0',
        courseCount: row.cnt,
      });
    } catch {
      sendJson(res, 503, {
        ok: false,
        error: 'DB_UNAVAILABLE',
        db: storageInfo.db,
        storagePersistence: storageInfo.storagePersistence,
      });
    }
    return true;
  }

  // 8. GET /api/v1/config
  if (method === 'GET' && path === '/api/v1/config') {
    const result = getPublicConfig(db, nowMs);
    sendJson(res, 200, result);
    return true;
  }

  // 9. PATCH /api/v1/experiments/:name
  const expMatch = /^\/api\/v1\/experiments\/([^/]+)$/.exec(path);
  if (method === 'PATCH' && expMatch) {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const name = decodeURIComponent(expMatch[1]!);
    const idRes = executeIdempotent(
      db,
      auth.userId,
      idempotencyKey,
      'experiment-treatment',
      200,
      () =>
        treatExperiment(
          db,
          auth.userId,
          name,
          {
            condition: body.condition ? String(body.condition) : undefined,
            context: body.context ? String(body.context) : undefined,
          },
          nowMs,
        ),
    );
    sendJson(res, idRes.statusCode, idRes.body);
    return true;
  }

  // 30. POST /api/v1/telemetry/batch
  if (method === 'POST' && path === '/api/v1/telemetry/batch') {
    const auth = authenticateBearer(db, req.headers.authorization, nowMs);
    const result = ingestTelemetryBatch(
      db,
      auth?.userId ?? null,
      body as unknown as TelemetryBatchRequest,
      nowMs,
    );
    sendJson(res, 202, result);
    return true;
  }

  // 31. POST /api/v1/sync/batch
  if (method === 'POST' && path === '/api/v1/sync/batch') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = processSyncBatch(db, auth.userId, body as unknown as SyncBatchRequest, nowMs);
    sendJson(res, result.statusCode, result.body);
    return true;
  }

  return false;
}
