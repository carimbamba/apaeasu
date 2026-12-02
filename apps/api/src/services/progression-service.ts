import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  ACHIEVEMENTS_CATALOG,
  BOTS_CATALOG,
  LEAGUE_SESSIONS_TO_UNLOCK,
  computeBotScoreAt,
  getLeagueRuleset,
  getWeekKeyAndBounds,
  rankCohortMembers,
  type LeaderboardCohort,
  type LeaderboardCurrentResponse,
  type LeagueReactionCode,
  type QuestBatchProgressRequest,
  type QuestBatchProgressResponse,
  type QuestItem,
  type QuestScope,
  type QuestsResponse,
  type UserAchievementState,
} from '@ape-acu/shared';
import { ensureUserQuests } from '../db/seed.ts';
import { HttpError } from './errors.ts';
import { getUserRowOrThrow } from './user-mapper.ts';

const VALID_REACTIONS = new Set<LeagueReactionCode>(['aplauso', 'fogo', 'lupa', 'livro', 'forca']);

const QUEST_META: Record<QuestScope, { title: string; description: string }> = {
  daily_slot_1: {
    title: 'Estudo Diário (Base)',
    description: 'Ganhe XP hoje avançando em qualquer lição ou revisão da trilha.',
  },
  daily_slot_2: {
    title: 'Ritmo de Pesquisador',
    description: 'Conclua sessões completas hoje para consolidar seu aprendizado.',
  },
  daily_slot_3: {
    title: 'Desafio de Precisão',
    description: 'Acerte exercícios sem erro para conquistar Sementes e Impulso 2x.',
  },
  monthly: {
    title: 'Expedição Mensal da Memória',
    description: 'Complete sessões ao longo do mês para desbloquear o emblema temático.',
  },
  friends_weekly: {
    title: 'Missão em Dupla Semanal',
    description: 'Colabore com seu parceiro bot da comunidade Ape-Açu nesta semana.',
  },
};

export function getQuestsForUser(
  db: DatabaseSync,
  userId: string,
  nowMs: number = Date.now(),
): QuestsResponse {
  const user = getUserRowOrThrow(db, userId);
  ensureUserQuests(db, userId, user.timezone_offset, nowMs);

  const rows = db
    .prepare(
      `SELECT * FROM user_quests
       WHERE user_id = ? AND expires_at >= ?
       ORDER BY quest_scope ASC`,
    )
    .all(userId, new Date(nowMs - 60_000).toISOString()) as Array<{
    id: string;
    quest_scope: QuestScope;
    metric_key: string;
    target_value: number;
    current_value: number;
    partner_bot_id: string | null;
    partner_value: number;
    reward_smt: number;
    reward_item_id: string | null;
    reward_claimed: number;
    period_key: string;
    expires_at: string;
  }>;

  const botsById = new Map(BOTS_CATALOG.socialBots.map((b) => [b.botId, b]));

  const mapRow = (r: (typeof rows)[number]): QuestItem => {
    const meta = QUEST_META[r.quest_scope];
    let partnerValue = r.partner_value;
    let partnerBotName: string | null = null;
    if (r.partner_bot_id) {
      const bot = botsById.get(r.partner_bot_id);
      partnerBotName = bot?.displayName ?? 'Parceiro Bot';
      // Deterministic partner bot contribution based on elapsed week hours
      const { startsAt, endsAt } = getWeekKeyAndBounds(nowMs, user.timezone_offset);
      const startMs = Date.parse(startsAt);
      const endMs = Date.parse(endsAt);
      const ratio = Math.max(0.1, Math.min(1, (nowMs - startMs) / Math.max(1, endMs - startMs)));
      const deterministicBotContribution = Math.floor(
        (bot?.weeklyQuestRate ?? 10) * 6 * ratio,
      );
      partnerValue = Math.max(r.partner_value, Math.min(r.target_value, deterministicBotContribution));
    }

    return {
      id: r.id,
      questScope: r.quest_scope,
      title: meta.title,
      description: meta.description,
      metricKey: r.metric_key,
      targetValue: r.target_value,
      currentValue: r.current_value,
      partnerBotId: r.partner_bot_id,
      partnerBotName,
      partnerValue,
      rewardSmt: r.reward_smt,
      rewardItemId: r.reward_item_id,
      rewardClaimed: r.reward_claimed === 1,
      periodKey: r.period_key,
      expiresAt: r.expires_at,
    };
  };

  // Deduplicate latest per scope
  const byScope = new Map<QuestScope, QuestItem>();
  for (const r of rows) {
    byScope.set(r.quest_scope, mapRow(r));
  }

  return {
    daily: [
      byScope.get('daily_slot_1')!,
      byScope.get('daily_slot_2')!,
      byScope.get('daily_slot_3')!,
    ].filter(Boolean),
    monthly: byScope.get('monthly')!,
    friendsWeekly: byScope.get('friends_weekly')!,
  };
}

export function applyQuestProgressBatch(
  db: DatabaseSync,
  userId: string,
  req: QuestBatchProgressRequest,
  nowMs: number = Date.now(),
): QuestBatchProgressResponse {
  const user = getUserRowOrThrow(db, userId);
  ensureUserQuests(db, userId, user.timezone_offset, nowMs);

  let smtGranted = 0;
  const itemIdsGranted: string[] = [];
  const nowIso = new Date(nowMs).toISOString();

  const activeQuests = db
    .prepare(`SELECT * FROM user_quests WHERE user_id = ? AND expires_at >= ?`)
    .all(userId, nowIso) as Array<{
    id: string;
    quest_scope: QuestScope;
    metric_key: string;
    target_value: number;
    current_value: number;
    partner_value: number;
    reward_smt: number;
    reward_item_id: string | null;
    reward_claimed: number;
  }>;

  const updateVal = db.prepare(`UPDATE user_quests SET current_value = ? WHERE id = ?`);
  const markClaimed = db.prepare(`UPDATE user_quests SET reward_claimed = 1 WHERE id = ?`);

  for (const q of activeQuests) {
    let newValue = q.current_value;
    for (const upd of req.metricUpdates ?? []) {
      if (upd.metricKey === q.metric_key && upd.delta > 0) {
        newValue = Math.min(q.target_value, newValue + upd.delta);
      }
    }
    if (newValue !== q.current_value) {
      updateVal.run(newValue, q.id);
    }

    const totalCombined =
      q.quest_scope === 'friends_weekly' ? newValue + q.partner_value : newValue;

    const shouldClaim =
      q.reward_claimed === 0 &&
      totalCombined >= q.target_value &&
      (!req.claimQuestId || req.claimQuestId === q.id);

    // Auto-claim when completed during session OR explicit claimQuestId
    if (shouldClaim) {
      markClaimed.run(q.id);
      if (q.reward_smt > 0) {
        smtGranted += q.reward_smt;
      }
      if (q.reward_item_id) {
        itemIdsGranted.push(q.reward_item_id);
        const durationMs = q.reward_item_id === 'general_xp_boost' ? 1_800_000 : 900_000;
        const expiresAt = new Date(nowMs + durationMs).toISOString();
        db.prepare(
          `INSERT INTO user_inventory (user_id, item_id, quantity, purchased_at, expires_at, metadata_json)
           VALUES (?, ?, 1, ?, ?, ?)`,
        ).run(userId, q.reward_item_id, nowIso, expiresAt, JSON.stringify({ source: 'quest_reward', questId: q.id }));
      }
    }
  }

  if (smtGranted > 0) {
    db.prepare(`UPDATE users SET gems_smt = gems_smt + ? WHERE id = ?`).run(smtGranted, userId);
  }

  return {
    quests: getQuestsForUser(db, userId, nowMs),
    rewardsGranted: {
      smt: smtGranted,
      itemIds: itemIdsGranted,
    },
  };
}

export function updateAchievementsMetrics(
  db: DatabaseSync,
  userId: string,
  metricDeltas: Record<string, number>,
  absoluteMetrics: Record<string, number> = {},
  nowMs: number = Date.now(),
): { unlockedAchievements: UserAchievementState[]; rewardSmt: number } {
  const nowIso = new Date(nowMs).toISOString();
  const rows = db
    .prepare(`SELECT * FROM user_achievements WHERE user_id = ?`)
    .all(userId) as Array<{
    achievement_id: string;
    current_tier: number;
    progress_count: number;
    tier_counts_json: string;
  }>;

  const byId = new Map(rows.map((r) => [r.achievement_id, r]));
  const unlockedAchievements: UserAchievementState[] = [];
  let rewardSmt = 0;

  for (const def of ACHIEVEMENTS_CATALOG) {
    const existing = byId.get(def.id);
    const prevCount = existing?.progress_count ?? 0;
    const prevTier = existing?.current_tier ?? 0;

    let nextCount = prevCount;
    if (absoluteMetrics[def.metricKey] !== undefined) {
      nextCount = Math.max(prevCount, absoluteMetrics[def.metricKey]!);
    }
    if (metricDeltas[def.metricKey]) {
      nextCount += metricDeltas[def.metricKey]!;
    }

    let nextTier = 0;
    for (const threshold of def.tierCounts) {
      if (nextCount >= threshold) {
        nextTier += 1;
      }
    }

    if (nextCount !== prevCount || nextTier !== prevTier) {
      db.prepare(
        `INSERT INTO user_achievements (user_id, achievement_id, current_tier, progress_count, tier_counts_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, achievement_id) DO UPDATE SET
           current_tier = excluded.current_tier,
           progress_count = excluded.progress_count,
           updated_at = excluded.updated_at`,
      ).run(userId, def.id, nextTier, nextCount, JSON.stringify(def.tierCounts), nowIso);
    }

    if (nextTier > prevTier) {
      for (let t = prevTier; t < nextTier; t++) {
        rewardSmt += def.rewardSmtPerTier[t] ?? 0;
      }
      unlockedAchievements.push({
        achievementId: def.id,
        name: def.name,
        description: def.description,
        metricKey: def.metricKey,
        currentTier: nextTier,
        maxTier: def.tierCounts.length,
        progressCount: nextCount,
        nextTierTarget: def.tierCounts[nextTier] ?? null,
        tierCounts: def.tierCounts,
        updatedAt: nowIso,
      });
    }
  }

  if (rewardSmt > 0) {
    db.prepare(`UPDATE users SET gems_smt = gems_smt + ? WHERE id = ?`).run(rewardSmt, userId);
  }

  return { unlockedAchievements, rewardSmt };
}

export function getUserAchievements(db: DatabaseSync, userId: string): UserAchievementState[] {
  const rows = db
    .prepare(`SELECT * FROM user_achievements WHERE user_id = ?`)
    .all(userId) as Array<{
    achievement_id: string;
    current_tier: number;
    progress_count: number;
    updated_at: string;
  }>;
  const byId = new Map(rows.map((r) => [r.achievement_id, r]));

  return ACHIEVEMENTS_CATALOG.map((def) => {
    const r = byId.get(def.id);
    const currentTier = r?.current_tier ?? 0;
    const progressCount = r?.progress_count ?? 0;
    return {
      achievementId: def.id,
      name: def.name,
      description: def.description,
      metricKey: def.metricKey,
      currentTier,
      maxTier: def.tierCounts.length,
      progressCount,
      nextTierTarget: def.tierCounts[currentTier] ?? null,
      tierCounts: def.tierCounts,
      updatedAt: r?.updated_at ?? new Date().toISOString(),
    };
  });
}

function getOrCreateUserCohort(
  db: DatabaseSync,
  userId: string,
  nowMs: number,
): LeaderboardCohort {
  const user = getUserRowOrThrow(db, userId);
  const { weekKey, startsAt, endsAt } = getWeekKeyAndBounds(nowMs, user.timezone_offset);

  // Check if user is already in a cohort for this week
  const existing = db
    .prepare(
      `SELECT lc.* FROM league_cohorts lc
       JOIN league_memberships lm ON lm.cohort_id = lc.id
       WHERE lm.member_id = ? AND lc.week_key = ?
       LIMIT 1`,
    )
    .get(userId, weekKey) as
    | {
        id: string;
        tier_index: number;
        tournament_stage: number;
        week_key: string;
        starts_at: string;
        ends_at: string;
        state: 'active' | 'ended';
      }
    | undefined;

  if (existing) {
    return {
      id: existing.id,
      tierIndex: existing.tier_index,
      tournamentStage: existing.tournament_stage,
      weekKey: existing.week_key,
      startsAt: existing.starts_at,
      endsAt: existing.ends_at,
      state: existing.state,
    };
  }

  // Determine tier based on previous week if any
  const prevMembership = db
    .prepare(
      `SELECT lc.tier_index, lc.tournament_stage, lm.promoted, lm.demoted
       FROM league_memberships lm
       JOIN league_cohorts lc ON lc.id = lm.cohort_id
       WHERE lm.member_id = ?
       ORDER BY lc.ends_at DESC LIMIT 1`,
    )
    .get(userId) as
    | { tier_index: number; tournament_stage: number; promoted: number; demoted: number }
    | undefined;

  let tierIndex = 0;
  let tournamentStage = 0;
  if (prevMembership) {
    if (prevMembership.promoted === 1) {
      if (prevMembership.tier_index < 9) {
        tierIndex = prevMembership.tier_index + 1;
      } else {
        tierIndex = 9;
        tournamentStage = Math.min(3, prevMembership.tournament_stage + 1);
      }
    } else if (prevMembership.demoted === 1) {
      tierIndex = Math.max(0, prevMembership.tier_index - 1);
    } else {
      tierIndex = prevMembership.tier_index;
    }
  }

  const cohortId = `cohort-${weekKey}-t${tierIndex}-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO league_cohorts (id, tier_index, tournament_stage, week_key, starts_at, ends_at, state)
     VALUES (?, ?, ?, ?, ?, ?, 'active')`,
  ).run(cohortId, tierIndex, tournamentStage, weekKey, startsAt, endsAt);

  const insertMember = db.prepare(
    `INSERT INTO league_memberships
     (cohort_id, member_id, is_bot, display_name, avatar_preset, score_xp, daily_target_xp, reaction_code, promoted, demoted)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, 0)`,
  );

  // 1 current user
  insertMember.run(cohortId, user.id, 0, user.display_name, user.avatar_preset, 0, user.xp_goal);

  // 29 deterministic local bots
  for (const bot of BOTS_CATALOG.leagueBots) {
    insertMember.run(
      cohortId,
      bot.botId,
      1,
      bot.displayName,
      bot.avatarPreset,
      0,
      bot.dailyTargetXp,
    );
  }

  return {
    id: cohortId,
    tierIndex,
    tournamentStage,
    weekKey,
    startsAt,
    endsAt,
    state: 'active',
  };
}

export function addUserLeagueXp(
  db: DatabaseSync,
  userId: string,
  xpGain: number,
  nowMs: number = Date.now(),
): void {
  const user = getUserRowOrThrow(db, userId);
  if (user.session_count < LEAGUE_SESSIONS_TO_UNLOCK || xpGain <= 0) {
    return;
  }
  const cohort = getOrCreateUserCohort(db, userId, nowMs);
  db.prepare(
    `UPDATE league_memberships SET score_xp = score_xp + ? WHERE cohort_id = ? AND member_id = ?`,
  ).run(xpGain, cohort.id, userId);
}

export function getCurrentLeaderboard(
  db: DatabaseSync,
  userId: string,
  nowMs: number = Date.now(),
): LeaderboardCurrentResponse {
  const user = getUserRowOrThrow(db, userId);
  const remaining = Math.max(0, LEAGUE_SESSIONS_TO_UNLOCK - user.session_count);
  if (remaining > 0) {
    return {
      unlocked: false,
      sessionsRemainingToUnlock: remaining,
      cohort: null,
      ruleset: getLeagueRuleset(0),
      rankings: [],
    };
  }

  const cohort = getOrCreateUserCohort(db, userId, nowMs);
  const ruleset = getLeagueRuleset(cohort.tierIndex);
  const startsAtMs = Date.parse(cohort.startsAt);
  const endsAtMs = Date.parse(cohort.endsAt);

  const memberRows = db
    .prepare(`SELECT * FROM league_memberships WHERE cohort_id = ?`)
    .all(cohort.id) as Array<{
    member_id: string;
    is_bot: number;
    display_name: string;
    avatar_preset: string;
    score_xp: number;
    daily_target_xp: number;
    reaction_code: LeagueReactionCode | null;
  }>;

  const botsById = new Map(BOTS_CATALOG.leagueBots.map((b) => [b.botId, b]));
  const rawMembers = memberRows.map((m) => {
    let scoreXp = m.score_xp;
    if (m.is_bot === 1) {
      const botDef = botsById.get(m.member_id);
      if (botDef) {
        scoreXp = computeBotScoreAt(
          botDef.weeklyPotential,
          nowMs,
          startsAtMs,
          endsAtMs,
          cohort.tierIndex,
        );
      }
    }
    return {
      memberId: m.member_id,
      isBot: m.is_bot === 1,
      isCurrentUser: m.member_id === userId,
      displayName: m.display_name,
      avatarPreset: m.avatar_preset,
      scoreXp,
      dailyTargetXp: m.daily_target_xp,
      reactionCode: m.reaction_code,
    };
  });

  const ranked = rankCohortMembers(rawMembers, ruleset);
  return {
    unlocked: true,
    sessionsRemainingToUnlock: 0,
    cohort,
    ruleset,
    rankings: ranked.map(({ rewardSmt: _r, ...member }) => member),
  };
}

export function setLeaderboardReaction(
  db: DatabaseSync,
  userId: string,
  reactionCode: LeagueReactionCode,
  nowMs: number = Date.now(),
): { ok: true; reactionCode: LeagueReactionCode } {
  if (!VALID_REACTIONS.has(reactionCode)) {
    throw new HttpError(
      400,
      'INVALID_REACTION',
      'reactionCode inválido. Use aplauso, fogo, lupa, livro ou forca.',
    );
  }
  const user = getUserRowOrThrow(db, userId);
  if (user.session_count < LEAGUE_SESSIONS_TO_UNLOCK) {
    throw new HttpError(400, 'LEAGUE_LOCKED', 'Conclua 3 sessões para desbloquear as ligas.');
  }
  const cohort = getOrCreateUserCohort(db, userId, nowMs);
  db.prepare(
    `UPDATE league_memberships SET reaction_code = ? WHERE cohort_id = ? AND member_id = ?`,
  ).run(reactionCode, cohort.id, userId);
  return { ok: true, reactionCode };
}
