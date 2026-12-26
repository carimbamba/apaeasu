import type { DossierSubmissionRequest, JandaiaVoiceMode } from '@ape-acu/shared';
import { requireBearer } from '../services/auth-service.ts';
import {
  answerDailyArchiveToday,
  completeFoundationModule,
  getDailyArchiveToday,
  getResearchDossier,
  getResearchOverview,
  submitResearchDossier,
} from '../services/research-service.ts';
import { sendJson, type RouteContext } from './route-utils.ts';

export function handleResearchRoutes(ctx: RouteContext): boolean {
  const { db, req, res, method, path, body, nowMs } = ctx;

  // GET /api/v1/research/overview
  if (method === 'GET' && path === '/api/v1/research/overview') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = getResearchOverview(db, auth.userId, nowMs);
    sendJson(res, 200, result, req);
    return true;
  }

  // POST /api/v1/research/foundations/:moduleId/complete
  const foundMatch = /^\/api\/v1\/research\/foundations\/([^/]+)\/complete$/.exec(path);
  if (method === 'POST' && foundMatch) {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const moduleId = decodeURIComponent(foundMatch[1]!);
    const selectedOptionId = String(body.selectedOptionId ?? '');
    const voiceRaw = String(body.voiceMode ?? 'escolar');
    const voiceMode: JandaiaVoiceMode =
      voiceRaw === 'vestibular' || voiceRaw === 'historiador' ? voiceRaw : 'escolar';
    const result = completeFoundationModule(db, auth.userId, moduleId, selectedOptionId, voiceMode, nowMs);
    sendJson(res, 200, result, req);
    return true;
  }

  // GET /api/v1/research/dossiers/:dossierId
  const dosGetMatch = /^\/api\/v1\/research\/dossiers\/([^/]+)$/.exec(path);
  if (method === 'GET' && dosGetMatch) {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const dossierId = decodeURIComponent(dosGetMatch[1]!);
    const result = getResearchDossier(db, auth.userId, dossierId, nowMs);
    sendJson(res, 200, result, req);
    return true;
  }

  // POST /api/v1/research/dossiers/:dossierId/submit
  const dosSubMatch = /^\/api\/v1\/research\/dossiers\/([^/]+)\/submit$/.exec(path);
  if (method === 'POST' && dosSubMatch) {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const dossierId = decodeURIComponent(dosSubMatch[1]!);
    const result = submitResearchDossier(
      db,
      auth.userId,
      dossierId,
      body as unknown as DossierSubmissionRequest,
      nowMs,
    );
    sendJson(res, 200, result, req);
    return true;
  }

  // GET /api/v1/archive/today
  if (method === 'GET' && path === '/api/v1/archive/today') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = getDailyArchiveToday(db, auth.userId, nowMs);
    sendJson(res, 200, result, req);
    return true;
  }

  // POST /api/v1/archive/today/answer
  if (method === 'POST' && path === '/api/v1/archive/today/answer') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const selectedOptionId = String(body.selectedOptionId ?? '');
    const result = answerDailyArchiveToday(db, auth.userId, selectedOptionId, nowMs);
    sendJson(res, 200, result, req);
    return true;
  }

  return false;
}
