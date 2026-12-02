import type {
  LeagueReactionCode,
  QuestBatchProgressRequest,
  SocialFollowRequest,
} from '@ape-acu/shared';
import { requireBearer } from '../services/auth-service.ts';
import {
  ackNotifications,
  getNotificationsForUser,
} from '../services/config-telemetry-service.ts';
import { executeIdempotent } from '../services/errors.ts';
import {
  applyQuestProgressBatch,
  getCurrentLeaderboard,
  getQuestsForUser,
  setLeaderboardReaction,
} from '../services/progression-service.ts';
import { getSocialFeed, handleSocialAction } from '../services/social-service.ts';
import { sendJson, type RouteContext } from './route-utils.ts';

export function handleEngagementRoutes(ctx: RouteContext): boolean {
  const { db, req, res, method, path, body, idempotencyKey, nowMs } = ctx;

  // 22. GET /api/v1/quests
  if (method === 'GET' && path === '/api/v1/quests') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = getQuestsForUser(db, auth.userId, nowMs);
    sendJson(res, 200, result);
    return true;
  }

  // 23. POST /api/v1/quests/progress/batch
  if (method === 'POST' && path === '/api/v1/quests/progress/batch') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const idRes = executeIdempotent(db, auth.userId, idempotencyKey, 'goals-progress', 200, () =>
      applyQuestProgressBatch(db, auth.userId, body as unknown as QuestBatchProgressRequest, nowMs),
    );
    sendJson(res, idRes.statusCode, idRes.body);
    return true;
  }

  // 24. GET /api/v1/leaderboards/current
  if (method === 'GET' && path === '/api/v1/leaderboards/current') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = getCurrentLeaderboard(db, auth.userId, nowMs);
    sendJson(res, 200, result);
    return true;
  }

  // 25. PATCH /api/v1/leaderboards/current/reaction
  if (method === 'PATCH' && path === '/api/v1/leaderboards/current/reaction') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = setLeaderboardReaction(
      db,
      auth.userId,
      body.reactionCode as LeagueReactionCode,
      nowMs,
    );
    sendJson(res, 200, result);
    return true;
  }

  // 26. GET /api/v1/social/feed
  if (method === 'GET' && path === '/api/v1/social/feed') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = getSocialFeed(db, auth.userId);
    sendJson(res, 200, result);
    return true;
  }

  // 27. POST /api/v1/social/follow
  if (method === 'POST' && path === '/api/v1/social/follow') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = handleSocialAction(db, auth.userId, body as unknown as SocialFollowRequest, nowMs);
    sendJson(res, 200, result);
    return true;
  }

  // 28. GET /api/v1/notifications
  if (method === 'GET' && path === '/api/v1/notifications') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = getNotificationsForUser(db, auth.userId);
    sendJson(res, 200, result);
    return true;
  }

  // 29. POST /api/v1/notifications/ack
  if (method === 'POST' && path === '/api/v1/notifications/ack') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const notificationIds = Array.isArray(body.notificationIds)
      ? body.notificationIds.map((id) => String(id))
      : [];
    const result = ackNotifications(db, auth.userId, notificationIds);
    sendJson(res, 200, result);
    return true;
  }

  return false;
}
