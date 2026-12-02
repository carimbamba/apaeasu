import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  BOTS_CATALOG,
  type SocialConnection,
  type SocialFeedEvent,
  type SocialFeedResponse,
  type SocialFollowRequest,
} from '@ape-acu/shared';
import { HttpError } from './errors.ts';
import { updateAchievementsMetrics } from './progression-service.ts';
import { getUserRowOrThrow } from './user-mapper.ts';

export function getSocialFeed(db: DatabaseSync, userId: string): SocialFeedResponse {
  getUserRowOrThrow(db, userId);
  const connRows = db
    .prepare(
      `SELECT bot_id, bot_name, bot_avatar, is_following, friends_streak_days, last_nudge_at
       FROM social_connections
       WHERE user_id = ?
       ORDER BY is_following DESC, friends_streak_days DESC, bot_name ASC`,
    )
    .all(userId) as Array<{
    bot_id: string;
    bot_name: string;
    bot_avatar: string;
    is_following: number;
    friends_streak_days: number;
    last_nudge_at: string | null;
  }>;

  const botsById = new Map(BOTS_CATALOG.socialBots.map((b) => [b.botId, b]));

  const connections: SocialConnection[] = connRows.map((c) => ({
    botId: c.bot_id,
    botName: c.bot_name,
    botAvatar: c.bot_avatar,
    bio: botsById.get(c.bot_id)?.bio,
    isFollowing: c.is_following === 1,
    friendsStreakDays: c.friends_streak_days,
    lastNudgeAt: c.last_nudge_at,
  }));

  const feedRows = db
    .prepare(
      `SELECT id, actor_id, actor_name, event_type, summary_text, kudos_count, user_gave_kudos, created_at
       FROM social_feed_events
       WHERE user_id = ?
       ORDER BY created_at DESC LIMIT 30`,
    )
    .all(userId) as Array<{
    id: string;
    actor_id: string;
    actor_name: string;
    event_type: string;
    summary_text: string;
    kudos_count: number;
    user_gave_kudos: number;
    created_at: string;
  }>;

  const feed: SocialFeedEvent[] = feedRows.map((f) => ({
    id: f.id,
    actorId: f.actor_id,
    actorName: f.actor_name,
    eventType: f.event_type,
    summaryText: f.summary_text,
    kudosCount: f.kudos_count,
    userGaveKudos: f.user_gave_kudos === 1,
    createdAt: f.created_at,
  }));

  const followedSet = new Set(connections.filter((c) => c.isFollowing).map((c) => c.botId));
  const suggestions = BOTS_CATALOG.socialBots.filter((b) => !followedSet.has(b.botId));

  return { connections, feed, suggestions };
}

export function handleSocialAction(
  db: DatabaseSync,
  userId: string,
  req: SocialFollowRequest,
  nowMs: number = Date.now(),
): { ok: true; updatedItem: unknown } {
  getUserRowOrThrow(db, userId);
  const nowIso = new Date(nowMs).toISOString();

  if (req.action === 'follow' || req.action === 'unfollow') {
    const bot = BOTS_CATALOG.socialBots.find((b) => b.botId === req.targetId);
    if (!bot) {
      throw new HttpError(404, 'BOT_NOT_FOUND', 'Perfil bot não encontrado.');
    }
    const following = req.action === 'follow' ? 1 : 0;
    db.prepare(
      `INSERT INTO social_connections (user_id, bot_id, bot_name, bot_avatar, is_following, friends_streak_days, last_nudge_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL)
       ON CONFLICT(user_id, bot_id) DO UPDATE SET is_following = excluded.is_following`,
    ).run(
      userId,
      bot.botId,
      bot.displayName,
      bot.avatarPreset,
      following,
      following ? Math.max(1, bot.initialFriendsStreakDays) : 0,
    );

    if (following) {
      updateAchievementsMetrics(db, userId, { social_interactions: 1 }, {}, nowMs);
    }

    const updated = db
      .prepare(`SELECT * FROM social_connections WHERE user_id = ? AND bot_id = ?`)
      .get(userId, bot.botId);
    return { ok: true, updatedItem: updated };
  }

  if (req.action === 'kudos') {
    const eventRow = db
      .prepare(`SELECT * FROM social_feed_events WHERE id = ? AND user_id = ?`)
      .get(req.targetId, userId) as
      | { id: string; user_gave_kudos: number; kudos_count: number }
      | undefined;
    if (!eventRow) {
      throw new HttpError(404, 'FEED_EVENT_NOT_FOUND', 'Evento social não encontrado.');
    }

    if (eventRow.user_gave_kudos === 0) {
      db.prepare(
        `UPDATE social_feed_events SET user_gave_kudos = 1, kudos_count = kudos_count + 1 WHERE id = ?`,
      ).run(eventRow.id);
      updateAchievementsMetrics(db, userId, { social_interactions: 1 }, {}, nowMs);
    }
    const updated = db.prepare(`SELECT * FROM social_feed_events WHERE id = ?`).get(eventRow.id);
    return { ok: true, updatedItem: updated };
  }

  if (req.action === 'nudge') {
    const conn = db
      .prepare(`SELECT * FROM social_connections WHERE user_id = ? AND bot_id = ?`)
      .get(userId, req.targetId) as { bot_id: string; bot_name: string } | undefined;
    if (!conn) {
      throw new HttpError(404, 'CONNECTION_NOT_FOUND', 'Amigo bot não encontrado.');
    }
    db.prepare(
      `UPDATE social_connections SET last_nudge_at = ?, friends_streak_days = friends_streak_days + 1
       WHERE user_id = ? AND bot_id = ?`,
    ).run(nowIso, userId, req.targetId);

    db.prepare(
      `INSERT INTO social_feed_events (id, user_id, actor_id, actor_name, event_type, summary_text, kudos_count, user_gave_kudos, created_at)
       VALUES (?, ?, ?, ?, 'friends_nudge', ?, 1, 1, ?)`,
    ).run(
      `feed-nudge-${crypto.randomUUID()}`,
      userId,
      userId,
      'Você',
      `Você incentivou ${conn.bot_name} na Ofensiva Compartilhada!`,
      nowIso,
    );
    updateAchievementsMetrics(db, userId, { social_interactions: 1 }, {}, nowMs);
    const updated = db
      .prepare(`SELECT * FROM social_connections WHERE user_id = ? AND bot_id = ?`)
      .get(userId, req.targetId);
    return { ok: true, updatedItem: updated };
  }

  throw new HttpError(400, 'INVALID_SOCIAL_ACTION', 'Ação social inválida.');
}
