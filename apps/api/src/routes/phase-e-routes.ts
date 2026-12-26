import type {
  ActivateSchoolMembershipRequest,
  BillingWebhookPayload,
  CreateTeamRequest,
  IssueCertificateRequest,
  JoinTeamRequest,
} from '@ape-acu/shared';
import { requireBearer } from '../services/auth-service.ts';
import { processBillingWebhook } from '../services/billing-webhook-service.ts';
import {
  issueCertificate,
  listUserCertificates,
  renderCertificatePrintableHtml,
  verifyCertificatePublic,
} from '../services/certificate-service.ts';
import {
  activateSchoolMembership,
  createOnhbTeam,
  getTeacherDashboard,
  joinOnhbTeam,
  listMyTeams,
} from '../services/team-teacher-service.ts';
import { getCorsHeaders, sendJson, type RouteContext } from './route-utils.ts';

export function handlePhaseERoutes(ctx: RouteContext): boolean {
  const { db, req, res, method, path, body, rawBody, nowMs } = ctx;

  // GET /api/v1/certificates
  if (method === 'GET' && path === '/api/v1/certificates') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const certificates = listUserCertificates(db, auth.userId);
    sendJson(res, 200, { certificates }, req);
    return true;
  }

  // POST /api/v1/certificates/issue
  if (method === 'POST' && path === '/api/v1/certificates/issue') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = issueCertificate(db, auth.userId, body as unknown as IssueCertificateRequest, nowMs);
    sendJson(res, result.created ? 201 : 200, result, req);
    return true;
  }

  // GET /api/v1/certificates/verify/:code/html (public printable A4 view)
  const certHtmlMatch = /^\/api\/v1\/certificates\/verify\/([^/]+)\/html$/.exec(path);
  if (method === 'GET' && certHtmlMatch) {
    const code = decodeURIComponent(certHtmlMatch[1]!);
    const result = verifyCertificatePublic(db, code, nowMs);
    if (!result.valid || !result.certificate) {
      res.writeHead(404, {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        ...getCorsHeaders(req),
      });
      res.end('<!DOCTYPE html><html lang="pt-BR"><body><h1>Certificado não encontrado ou inválido.</h1></body></html>');
      return true;
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...getCorsHeaders(req),
    });
    res.end(renderCertificatePrintableHtml(result.certificate));
    return true;
  }

  // GET /api/v1/certificates/verify/:code (public JSON)
  const certVerifyMatch = /^\/api\/v1\/certificates\/verify\/([^/]+)$/.exec(path);
  if (method === 'GET' && certVerifyMatch) {
    const code = decodeURIComponent(certVerifyMatch[1]!);
    const result = verifyCertificatePublic(db, code, nowMs);
    sendJson(res, 200, result, req);
    return true;
  }

  // GET /api/v1/teams
  if (method === 'GET' && path === '/api/v1/teams') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const teams = listMyTeams(db, auth.userId);
    sendJson(res, 200, { teams }, req);
    return true;
  }

  // POST /api/v1/teams
  if (method === 'POST' && path === '/api/v1/teams') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const team = createOnhbTeam(db, auth.userId, body as unknown as CreateTeamRequest, nowMs);
    sendJson(res, 201, { team }, req);
    return true;
  }

  // POST /api/v1/teams/join
  if (method === 'POST' && path === '/api/v1/teams/join') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const team = joinOnhbTeam(db, auth.userId, body as unknown as JoinTeamRequest, nowMs);
    sendJson(res, 200, { team }, req);
    return true;
  }

  // POST /api/v1/schools/membership
  if (method === 'POST' && path === '/api/v1/schools/membership') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = activateSchoolMembership(
      db,
      auth.userId,
      body as unknown as ActivateSchoolMembershipRequest,
      nowMs,
    );
    sendJson(res, 200, result, req);
    return true;
  }

  // GET /api/v1/teacher/dashboard
  if (method === 'GET' && path === '/api/v1/teacher/dashboard') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = getTeacherDashboard(db, auth.userId, nowMs);
    sendJson(res, 200, result, req);
    return true;
  }

  // POST /api/v1/billing/webhook (HMAC-SHA256 authenticated)
  if (method === 'POST' && path === '/api/v1/billing/webhook') {
    const sigHeader = req.headers['x-apeacu-signature'];
    const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
    const result = processBillingWebhook(
      db,
      rawBody,
      signature,
      body as unknown as BillingWebhookPayload,
      nowMs,
    );
    sendJson(res, 200, result, req);
    return true;
  }

  return false;
}
