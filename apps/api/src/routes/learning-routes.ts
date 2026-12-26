import type {
  ChallengeSubmission,
  CompleteSessionRequest,
  CreateSessionRequest,
  RemoveHeartRequest,
} from '@ape-acu/shared';
import { requireBearer } from '../services/auth-service.ts';
import { queryGlossary } from '../services/config-telemetry-service.ts';
import { removeUserHeart } from '../services/economy-service.ts';
import { executeIdempotent } from '../services/errors.ts';
import { getCoursePath, jumpToUnit, listCourses } from '../services/path-service.ts';
import {
  completeSession,
  createSession,
  getUserMistakes,
  gradeSessionItem,
  resolveUserMistakes,
} from '../services/session-service.ts';
import { sendJson, type RouteContext } from './route-utils.ts';

export function handleLearningRoutes(ctx: RouteContext): boolean {
  const { db, req, res, url, method, path, body, idempotencyKey, nowMs } = ctx;

  // 10. GET /api/v1/courses
  if (method === 'GET' && path === '/api/v1/courses') {
    const stage = url.searchParams.get('stage') ?? undefined;
    const courses = listCourses(db, stage);
    sendJson(res, 200, { courses });
    return true;
  }

  // 11. GET /api/v1/courses/:courseId/path
  const pathMatch = /^\/api\/v1\/courses\/([^/]+)\/path$/.exec(path);
  if (method === 'GET' && pathMatch) {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const courseId = decodeURIComponent(pathMatch[1]!);
    const prefetchParam = Number(url.searchParams.get('prefetchAhead') ?? 8);
    const prefetchAhead = Number.isFinite(prefetchParam) ? prefetchParam : 8;
    const result = getCoursePath(db, auth.userId, courseId, prefetchAhead);
    sendJson(res, 200, result);
    return true;
  }

  // Salto voluntário: POST /api/v1/courses/:courseId/jump-unit
  const jumpMatch = /^\/api\/v1\/courses\/([^/]+)\/jump-unit$/.exec(path);
  if (method === 'POST' && jumpMatch) {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const courseId = decodeURIComponent(jumpMatch[1]!);
    const unitIndex = Math.trunc(Number(body.unitIndex));
    const result = jumpToUnit(db, auth.userId, courseId, unitIndex);
    sendJson(res, 200, result);
    return true;
  }

  // 12. POST /api/v1/sessions
  if (method === 'POST' && path === '/api/v1/sessions') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = createSession(db, auth.userId, body as unknown as CreateSessionRequest, nowMs);
    sendJson(res, 201, result);
    return true;
  }

  // Correção server-side individual: POST /api/v1/sessions/:id/grade-item
  const gradeItemMatch = /^\/api\/v1\/sessions\/([^/]+)\/grade-item$/.exec(path);
  if (method === 'POST' && gradeItemMatch) {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const sessionId = decodeURIComponent(gradeItemMatch[1]!);
    const challengeId = String(body.challengeId ?? '');
    const submission = body.submission as unknown as ChallengeSubmission;
    const result = gradeSessionItem(db, auth.userId, sessionId, challengeId, submission);
    sendJson(res, 200, result);
    return true;
  }

  // 13. PUT /api/v1/sessions/:id
  const sessMatch = /^\/api\/v1\/sessions\/([^/]+)$/.exec(path);
  if (method === 'PUT' && sessMatch) {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const sessionId = decodeURIComponent(sessMatch[1]!);
    const idRes = executeIdempotent(db, auth.userId, idempotencyKey, 'session', 200, () =>
      completeSession(db, auth.userId, sessionId, body as unknown as CompleteSessionRequest, nowMs),
    );
    sendJson(res, idRes.statusCode, idRes.body);
    return true;
  }

  // 14. PUT /api/v1/users/me/remove-heart
  if (method === 'PUT' && path === '/api/v1/users/me/remove-heart') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const idRes = executeIdempotent(db, auth.userId, idempotencyKey, 'remove-heart', 200, () =>
      removeUserHeart(db, auth.userId, body as unknown as RemoveHeartRequest, nowMs),
    );
    sendJson(res, idRes.statusCode, idRes.body);
    return true;
  }

  // 15. GET /api/v1/users/me/mistakes
  if (method === 'GET' && path === '/api/v1/users/me/mistakes') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const limitParam = Number(url.searchParams.get('limit') ?? 10);
    const result = getUserMistakes(
      db,
      auth.userId,
      Number.isFinite(limitParam) ? limitParam : 10,
      nowMs,
    );
    sendJson(res, 200, result);
    return true;
  }

  // 16. POST /api/v1/users/me/mistakes/resolve
  if (method === 'POST' && path === '/api/v1/users/me/mistakes/resolve') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const challengeIds = Array.isArray(body.challengeIds)
      ? body.challengeIds.map((id) => String(id))
      : [];
    const result = resolveUserMistakes(db, auth.userId, challengeIds, nowMs);
    sendJson(res, 200, result);
    return true;
  }

  // 32. GET /api/v1/glossary
  if (method === 'GET' && path === '/api/v1/glossary') {
    const q = url.searchParams.get('q') ?? undefined;
    const claimId = url.searchParams.get('claimId') ?? undefined;
    const unitRaw = url.searchParams.get('unit');
    const unit = unitRaw !== null ? Number(unitRaw) : undefined;
    const result = queryGlossary({ q, claimId, unit });
    sendJson(res, 200, result);
    return true;
  }

  return false;
}
