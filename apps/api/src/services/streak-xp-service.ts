import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  ECONOMY_CONSTANTS,
  evaluateStreakUpdate,
  getLocalDateKey,
  getRequiredRepairSessions,
  isStreakRepairEligible,
  type FreezeInventoryCandidate,
  type StreakData,
} from '@ape-acu/shared';
import { HttpError } from './errors.ts';
import {
  buildStreakData,
  getUserInventory,
  getUserRowOrThrow,
  mapUserRow,
} from './user-mapper.ts';

export interface StreakSessionResult {
  streakData: StreakData;
  dailyGoalRewardSmt: number;
  freezeConsumed: boolean;
}

export function applySessionStreakAndXp(
  db: DatabaseSync,
  userId: string,
  xpGain: number,
  nowMs: number,
): StreakSessionResult {
  const userRow = getUserRowOrThrow(db, userId);
  const timezoneOffset = userRow.timezone_offset;
  const todayKey = getLocalDateKey(nowMs, timezoneOffset);
  const nowIso = new Date(nowMs).toISOString();

  // Upsert today's xp_summaries
  const existingToday = db
    .prepare(`SELECT gained_xp, num_sessions, daily_goal_xp FROM xp_summaries WHERE user_id = ? AND summary_date = ?`)
    .get(userId, todayKey) as { gained_xp: number; num_sessions: number; daily_goal_xp: number } | undefined;

  const prevXpToday = existingToday?.gained_xp ?? 0;
  const nextXpToday = prevXpToday + xpGain;
  const nextSessionsToday = (existingToday?.num_sessions ?? 0) + 1;
  const dailyGoalXp = existingToday?.daily_goal_xp ?? userRow.xp_goal;

  // Check if daily goal was just met for the first time today -> +10 SMT bonus
  let dailyGoalRewardSmt = 0;
  if (prevXpToday < dailyGoalXp && nextXpToday >= dailyGoalXp) {
    dailyGoalRewardSmt = ECONOMY_CONSTANTS.DAILY_GOAL_REWARD_SMT;
  }

  // Gather available freezes
  const freezeRows = db
    .prepare(
      `SELECT id, item_id, quantity, purchased_at FROM user_inventory
       WHERE user_id = ? AND item_id IN ('society_streak_freeze', 'streak_freeze') AND quantity > 0`,
    )
    .all(userId) as Array<{
    id: number;
    item_id: 'society_streak_freeze' | 'streak_freeze';
    quantity: number;
    purchased_at: string;
  }>;

  const candidates: FreezeInventoryCandidate[] = freezeRows.map((f) => ({
    id: f.id,
    itemId: f.item_id,
    quantity: f.quantity,
    purchasedAtMs: Date.parse(f.purchased_at),
  }));

  const evalRes = evaluateStreakUpdate({
    currentStreak: userRow.current_streak,
    longestStreak: userRow.longest_streak,
    previousStreak: userRow.previous_streak,
    lastValidStreakDate: userRow.last_valid_streak_date,
    timezoneOffset,
    nowMs,
    gainedXpToday: nextXpToday,
    availableFreezes: candidates,
  });

  // Consume freezes if used
  for (const c of evalRes.consumedFreezeIds) {
    db.prepare(`UPDATE user_inventory SET quantity = MAX(0, quantity - ?) WHERE id = ?`).run(
      c.units,
      c.inventoryId,
    );
  }
  db.prepare(`DELETE FROM user_inventory WHERE user_id = ? AND quantity <= 0`).run(userId);

  // Record frozen gap days in xp_summaries
  for (const frozenDate of evalRes.frozenDateKeys) {
    db.prepare(
      `INSERT INTO xp_summaries (user_id, summary_date, daily_goal_xp, gained_xp, num_sessions, frozen, repaired, streak_extended)
       VALUES (?, ?, ?, 0, 0, 1, 0, 0)
       ON CONFLICT(user_id, summary_date) DO UPDATE SET frozen = 1`,
    ).run(userId, frozenDate, dailyGoalXp);
  }

  const freezeConsumed = evalRes.consumedFreezeIds.length > 0;
  if (freezeConsumed) {
    db.prepare(
      `INSERT INTO notifications (id, user_id, category, title, body, action_route, acknowledged, created_at)
       VALUES (?, ?, 'streak_freeze_used', 'Congelamento de Ofensiva Usado', ?, '/shop', 0, ?)`,
    ).run(
      `notif-freeze-${crypto.randomUUID()}`,
      userId,
      `Seu Congelamento de Ofensiva protegeu ${evalRes.frozenDateKeys.length} dia(s) sem estudo e preservou sua sequência de ${evalRes.currentStreak} dias.`,
      nowIso,
    );
  }

  if (evalRes.streakLost) {
    db.prepare(
      `INSERT INTO notifications (id, user_id, category, title, body, action_route, acknowledged, created_at)
       VALUES (?, ?, 'streak_lost', 'Ofensiva interrompida — Reparo disponível', ?, '/shop', 0, ?)`,
    ).run(
      `notif-lost-${crypto.randomUUID()}`,
      userId,
      `Você perdeu sua ofensiva de ${evalRes.previousStreak} dias. É possível repará-la em até 48 horas com 400 SMT ou concluindo ${getRequiredRepairSessions(evalRes.previousStreak)} sessões.`,
      nowIso,
    );
  }

  // Upsert today's xp_summary
  db.prepare(
    `INSERT INTO xp_summaries (user_id, summary_date, daily_goal_xp, gained_xp, num_sessions, frozen, repaired, streak_extended)
     VALUES (?, ?, ?, ?, ?, 0, 0, ?)
     ON CONFLICT(user_id, summary_date) DO UPDATE SET
       gained_xp = excluded.gained_xp,
       num_sessions = excluded.num_sessions,
       streak_extended = CASE WHEN xp_summaries.streak_extended = 1 THEN 1 ELSE excluded.streak_extended END`,
  ).run(
    userId,
    todayKey,
    dailyGoalXp,
    nextXpToday,
    nextSessionsToday,
    evalRes.streakExtended ? 1 : 0,
  );

  // Update user streak columns
  db.prepare(
    `UPDATE users SET
       current_streak = ?,
       longest_streak = ?,
       previous_streak = ?,
       last_valid_streak_date = ?,
       gems_smt = gems_smt + ?
     WHERE id = ?`,
  ).run(
    evalRes.currentStreak,
    evalRes.longestStreak,
    evalRes.previousStreak,
    evalRes.lastValidStreakDate,
    dailyGoalRewardSmt,
    userId,
  );

  const updatedUser = mapUserRow(getUserRowOrThrow(db, userId));
  const inventory = getUserInventory(db, userId);
  const streakData = buildStreakData(db, updatedUser, inventory, nowMs);

  return {
    streakData,
    dailyGoalRewardSmt,
    freezeConsumed,
  };
}

export function repairUserStreak(
  db: DatabaseSync,
  userId: string,
  nowMs: number = Date.now(),
): StreakData {
  const userRow = getUserRowOrThrow(db, userId);
  const user = mapUserRow(userRow);
  const inventory = getUserInventory(db, userId);
  const streakData = buildStreakData(db, user, inventory, nowMs);

  const lostNotif = db
    .prepare(
      `SELECT created_at FROM notifications
       WHERE user_id = ? AND category = 'streak_lost'
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(userId) as { created_at: string } | undefined;

  const lostAtMs = lostNotif ? Date.parse(lostNotif.created_at) : null;
  if (!streakData.repairOffer.eligible || !isStreakRepairEligible(user.previousStreak, lostAtMs, nowMs)) {
    throw new HttpError(
      400,
      'STREAK_REPAIR_INELIGIBLE',
      'Reparo de ofensiva indisponível (exige perda há <= 48h com ofensiva anterior >= 3).',
    );
  }

  const todayKey = getLocalDateKey(nowMs, user.timezoneOffset);
  const restoredStreak = user.previousStreak + 1;
  const nowIso = new Date(nowMs).toISOString();

  db.prepare(
    `UPDATE users SET
       current_streak = ?,
       longest_streak = MAX(longest_streak, ?),
       previous_streak = 0,
       last_valid_streak_date = ?
     WHERE id = ?`,
  ).run(restoredStreak, restoredStreak, todayKey, userId);

  db.prepare(
    `INSERT INTO xp_summaries (user_id, summary_date, daily_goal_xp, gained_xp, num_sessions, frozen, repaired, streak_extended)
     VALUES (?, ?, ?, 0, 0, 0, 1, 1)
     ON CONFLICT(user_id, summary_date) DO UPDATE SET repaired = 1, streak_extended = 1`,
  ).run(userId, todayKey, user.xpGoal);

  db.prepare(
    `INSERT INTO notifications (id, user_id, category, title, body, action_route, acknowledged, created_at)
     VALUES (?, ?, 'streak_repaired', 'Ofensiva Restaurada!', ?, '/profile', 0, ?)`,
  ).run(
    `notif-repaired-${crypto.randomUUID()}`,
    userId,
    `Sua ofensiva de ${restoredStreak} dias foi restaurada com sucesso.`,
    nowIso,
  );

  const refreshed = mapUserRow(getUserRowOrThrow(db, userId));
  return buildStreakData(db, refreshed, getUserInventory(db, userId), nowMs);
}
