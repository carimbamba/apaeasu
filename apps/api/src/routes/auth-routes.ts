import type {
  LoginAuthRequest,
  PatchUserRequest,
  RegisterAuthRequest,
  TrialAuthRequest,
} from '@ape-acu/shared';
import {
  createTrialUser,
  deleteUserAccount,
  exportUserData,
  loginUser,
  logoutAllSessions,
  logoutSession,
  patchUserProfile,
  registerUser,
  requireBearer,
} from '../services/auth-service.ts';
import { hydrateUser } from '../services/user-mapper.ts';
import { sendJson, type RouteContext } from './route-utils.ts';

export function handleAuthRoutes(ctx: RouteContext): boolean {
  const { db, req, res, method, path, body, nowMs } = ctx;

  // 2. POST /api/v1/auth/trial
  if (method === 'POST' && path === '/api/v1/auth/trial') {
    const result = createTrialUser(db, body as unknown as TrialAuthRequest, nowMs);
    sendJson(res, 201, result);
    return true;
  }

  // 3. POST /api/v1/auth/register
  if (method === 'POST' && path === '/api/v1/auth/register') {
    const result = registerUser(
      db,
      body as unknown as RegisterAuthRequest,
      req.headers.authorization,
      nowMs,
    );
    sendJson(res, 201, result);
    return true;
  }

  // 4. POST /api/v1/auth/login
  if (method === 'POST' && path === '/api/v1/auth/login') {
    const result = loginUser(db, body as unknown as LoginAuthRequest, nowMs);
    sendJson(res, 200, result);
    return true;
  }

  // 5. POST /api/v1/auth/logout
  if (method === 'POST' && path === '/api/v1/auth/logout') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = logoutSession(db, auth.token);
    sendJson(res, 200, result);
    return true;
  }

  // SEC-09: POST /api/v1/auth/logout-all
  if (method === 'POST' && path === '/api/v1/auth/logout-all') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = logoutAllSessions(db, auth.userId);
    sendJson(res, 200, result);
    return true;
  }

  // 6. GET /api/v1/users/me
  if (method === 'GET' && path === '/api/v1/users/me') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = hydrateUser(db, auth.userId, nowMs);
    sendJson(res, 200, result);
    return true;
  }

  // 7. PATCH /api/v1/users/me
  if (method === 'PATCH' && path === '/api/v1/users/me') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = patchUserProfile(db, auth.userId, body as unknown as PatchUserRequest, nowMs);
    sendJson(res, 200, result);
    return true;
  }

  // LGPD: GET /api/v1/users/me/export
  if (method === 'GET' && path === '/api/v1/users/me/export') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = exportUserData(db, auth.userId, nowMs);
    sendJson(res, 200, result);
    return true;
  }

  // LGPD: DELETE /api/v1/users/me
  if (method === 'DELETE' && path === '/api/v1/users/me') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = deleteUserAccount(db, auth.userId);
    sendJson(res, 200, result);
    return true;
  }

  return false;
}
