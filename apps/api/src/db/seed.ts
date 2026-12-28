import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  ACHIEVEMENTS_CATALOG,
  BOTS_CATALOG,
  CEARA_PILOT_COURSE,
  TAXONOMY_MANIFEST,
  getLocalDateKey,
  getWeekKeyAndBounds,
} from '@ape-acu/shared';
import { runInTransaction } from './client.ts';

export const DEMO_USER_ID = 'user-demo-estudante';
export const DEMO_USERNAME = 'estudante_ceara';
export const DEMO_PASSWORD = 'ceara2026';

const LEGACY_LOCAL_SALT = 'ape-acu-local-salt-v1';

export function hashPassword(password: string): string {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync(password, saltHex, 32).toString('hex');
  return `scrypt$${saltHex}$${hashHex}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, saltHex, expectedHex] = parts;
    if (!saltHex || !expectedHex) return false;
    const derived = crypto.scryptSync(password, saltHex, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }
  // Legacy fallback for pre-migration local seed hashes
  const legacyDerived = crypto.scryptSync(password, LEGACY_LOCAL_SALT, 32);
  const expectedLegacy = Buffer.from(storedHash, 'hex');
  if (legacyDerived.length !== expectedLegacy.length) return false;
  return crypto.timingSafeEqual(legacyDerived, expectedLegacy);
}

export function ensureUserInitialState(
  db: DatabaseSync,
  userId: string,
  courseId: string = CEARA_PILOT_COURSE.course.id,
  nowMs: number = Date.now(),
): void {
  const nowIso = new Date(nowMs).toISOString();

  // 1. Initialize node progress (first node active, others locked)
  const nodes = db
    .prepare(
      `SELECT id, node_type FROM curriculum_nodes
       WHERE course_id = ?
       ORDER BY section_order ASC, unit_index ASC, level_index ASC`,
    )
    .all(courseId) as Array<{ id: string; node_type: string }>;

  const insertProgress = db.prepare(
    `INSERT OR IGNORE INTO user_node_progress (user_id, node_id, state, finished_sessions, crowns, strength, last_practiced_at)
     VALUES (?, ?, ?, 0, 0, 0.0, NULL)`,
  );

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]!;
    const initialState = i === 0 ? 'active' : n.node_type === 'unit_test' ? 'unit_test' : 'locked';
    insertProgress.run(userId, n.id, initialState);
  }

  // 2. Initialize all 13 achievements
  const insertAch = db.prepare(
    `INSERT OR IGNORE INTO user_achievements (user_id, achievement_id, current_tier, progress_count, tier_counts_json, updated_at)
     VALUES (?, ?, 0, 0, ?, ?)`,
  );
  for (const ach of ACHIEVEMENTS_CATALOG) {
    insertAch.run(userId, ach.id, JSON.stringify(ach.tierCounts), nowIso);
  }

  // 3. Initialize social connections & initial feed events with local bots
  const insertConn = db.prepare(
    `INSERT OR IGNORE INTO social_connections (user_id, bot_id, bot_name, bot_avatar, is_following, friends_streak_days, last_nudge_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL)`,
  );
  const insertFeed = db.prepare(
    `INSERT OR IGNORE INTO social_feed_events (id, user_id, actor_id, actor_name, event_type, summary_text, kudos_count, user_gave_kudos, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
  );

  BOTS_CATALOG.socialBots.forEach((bot, idx) => {
    const following = idx < 3 ? 1 : 0;
    insertConn.run(
      userId,
      bot.botId,
      bot.displayName,
      bot.avatarPreset,
      following,
      following ? bot.initialFriendsStreakDays : 0,
    );
    if (idx < 3) {
      insertFeed.run(
        `feed-${userId}-${bot.botId}`,
        userId,
        bot.botId,
        bot.displayName,
        'study_milestone',
        `${bot.displayName} revisou fontes de ${bot.specialty}.`,
        2 + idx,
        new Date(nowMs - (idx + 1) * 3600_000).toISOString(),
      );
    }
  });

  // 4. Ensure quests for today / month / week
  ensureUserQuests(db, userId, '-300', nowMs);

  // 5. Welcome notification
  db.prepare(
    `INSERT OR IGNORE INTO notifications (id, user_id, category, title, body, action_route, acknowledged, created_at)
     VALUES (?, ?, 'welcome', ?, ?, '/learn', 0, ?)`,
  ).run(
    `notif-welcome-${userId}`,
    userId,
    'Boas-vindas da Jandaia!',
    'Explore a trilha de História do Ceará com fontes primárias, glossário ativo e desafios da BNCC.',
    nowIso,
  );
}

export function ensureUserQuests(
  db: DatabaseSync,
  userId: string,
  timezoneOffset: string,
  nowMs: number = Date.now(),
): void {
  const todayKey = getLocalDateKey(nowMs, timezoneOffset);
  const monthKey = todayKey.slice(0, 7);
  const { weekKey, endsAt } = getWeekKeyAndBounds(nowMs, timezoneOffset);
  const dayExpiresAt = new Date(nowMs + 24 * 3600_000).toISOString();
  const monthExpiresAt = new Date(nowMs + 30 * 24 * 3600_000).toISOString();

  const existing = db
    .prepare(`SELECT id, quest_scope, period_key FROM user_quests WHERE user_id = ?`)
    .all(userId) as Array<{ id: string; quest_scope: string; period_key: string }>;

  const hasScopePeriod = (scope: string, periodKey: string) =>
    existing.some((q) => q.quest_scope === scope && q.period_key === periodKey);

  const insertQuest = db.prepare(
    `INSERT OR IGNORE INTO user_quests
     (id, user_id, quest_scope, metric_key, target_value, current_value, partner_bot_id, partner_value, reward_smt, reward_item_id, reward_claimed, period_key, expires_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 0, ?, ?)`,
  );

  if (!hasScopePeriod('daily_slot_1', todayKey)) {
    insertQuest.run(
      `q-${userId}-d1-${todayKey}`,
      userId,
      'daily_slot_1',
      'xp_earned',
      20,
      null,
      0,
      15,
      null,
      todayKey,
      dayExpiresAt,
    );
  }
  if (!hasScopePeriod('daily_slot_2', todayKey)) {
    insertQuest.run(
      `q-${userId}-d2-${todayKey}`,
      userId,
      'daily_slot_2',
      'sessions_completed',
      2,
      null,
      0,
      20,
      null,
      todayKey,
      dayExpiresAt,
    );
  }
  if (!hasScopePeriod('daily_slot_3', todayKey)) {
    insertQuest.run(
      `q-${userId}-d3-${todayKey}`,
      userId,
      'daily_slot_3',
      'perfect_exercises',
      8,
      null,
      0,
      30,
      'xp_boost_15',
      todayKey,
      dayExpiresAt,
    );
  }
  if (!hasScopePeriod('monthly', monthKey)) {
    insertQuest.run(
      `q-${userId}-m-${monthKey}`,
      userId,
      'monthly',
      'sessions_completed',
      20,
      null,
      0,
      100,
      null,
      monthKey,
      monthExpiresAt,
    );
  }
  if (!hasScopePeriod('friends_weekly', weekKey)) {
    const partner = BOTS_CATALOG.socialBots[0]!;
    insertQuest.run(
      `q-${userId}-fw-${weekKey}`,
      userId,
      'friends_weekly',
      'xp_earned',
      150,
      partner.botId,
      25,
      100,
      null,
      weekKey,
      endsAt,
    );
  }
}

export function seedDatabase(db: DatabaseSync): {
  coursesSeeded: number;
  nodesSeeded: number;
  challengesSeeded: number;
  flagsSeeded: number;
} {
  return runInTransaction(db, () => {
    const nowIso = new Date().toISOString();

    // 1. Seed courses (pilot + extensible taxonomy slots)
    const upsertCourse = db.prepare(
      `INSERT INTO curriculum_courses (id, title, subtitle, stage_id, axis_id, is_pilot, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         subtitle = excluded.subtitle,
         stage_id = excluded.stage_id,
         axis_id = excluded.axis_id,
         is_pilot = excluded.is_pilot,
         metadata_json = excluded.metadata_json`,
    );

    const pilot = CEARA_PILOT_COURSE.course;
    upsertCourse.run(
      pilot.id,
      pilot.title,
      pilot.subtitle,
      pilot.stageId,
      pilot.axisId,
      1,
      JSON.stringify(pilot.metadata),
    );

    for (const slot of TAXONOMY_MANIFEST.extensibleCourseSlots) {
      if (slot.courseId === pilot.id) continue;
      upsertCourse.run(
        slot.courseId,
        slot.title,
        'Slot curricular extensível BNCC (em expansão modular)',
        slot.stageId,
        slot.axisId,
        0,
        JSON.stringify({
          locale: 'pt-BR',
          version: '1.0.0',
          status: slot.status,
          supportedStages: [slot.stageId],
        }),
      );
    }

    // 2. Seed curriculum_nodes
    const upsertNode = db.prepare(
      `INSERT INTO curriculum_nodes (
         id, course_id, section_code, section_order, unit_index, unit_title,
         level_index, node_type, title, total_sessions,
         bncc_codes_json, claim_ids_json, source_ids_json, fixed_xp_award, chest_smt_reward
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         course_id = excluded.course_id,
         section_code = excluded.section_code,
         section_order = excluded.section_order,
         unit_index = excluded.unit_index,
         unit_title = excluded.unit_title,
         level_index = excluded.level_index,
         node_type = excluded.node_type,
         title = excluded.title,
         total_sessions = excluded.total_sessions,
         bncc_codes_json = excluded.bncc_codes_json,
         claim_ids_json = excluded.claim_ids_json,
         source_ids_json = excluded.source_ids_json,
         fixed_xp_award = excluded.fixed_xp_award,
         chest_smt_reward = excluded.chest_smt_reward`,
    );

    for (const node of CEARA_PILOT_COURSE.nodes) {
      upsertNode.run(
        node.id,
        node.courseId,
        node.sectionCode,
        node.sectionOrder,
        node.unitIndex,
        node.unitTitle,
        node.levelIndex,
        node.nodeType,
        node.title,
        node.totalSessions,
        JSON.stringify(node.bnccCodes),
        JSON.stringify(node.claimIds),
        JSON.stringify(node.sourceIds),
        node.fixedXpAward ?? null,
        node.chestSmtReward ?? 0,
      );
    }

    // 3. Seed challenges_bank
    const upsertChallenge = db.prepare(
      `INSERT INTO challenges_bank (
         id, node_id, challenge_type, min_stage, controversy_depth,
         bncc_code, claim_id, source_id, abstract_only, single_source,
         prompt, payload_json, explanation_json
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         node_id = excluded.node_id,
         challenge_type = excluded.challenge_type,
         min_stage = excluded.min_stage,
         controversy_depth = excluded.controversy_depth,
         bncc_code = excluded.bncc_code,
         claim_id = excluded.claim_id,
         source_id = excluded.source_id,
         abstract_only = excluded.abstract_only,
         single_source = excluded.single_source,
         prompt = excluded.prompt,
         payload_json = excluded.payload_json,
         explanation_json = excluded.explanation_json`,
    );

    for (const ch of CEARA_PILOT_COURSE.challenges) {
      upsertChallenge.run(
        ch.id,
        ch.nodeId,
        ch.challengeType,
        ch.minStage,
        ch.controversyDepth,
        ch.bnccCode,
        ch.claimId,
        ch.sourceId ?? null,
        ch.abstractOnly ? 1 : 0,
        ch.singleSource ? 1 : 0,
        ch.prompt,
        JSON.stringify(ch.payload),
        JSON.stringify(ch.explanation),
      );
    }

    // Remove obsolete nodes/challenges from previous curriculum layouts on re-seed
    const activeNodeIds = CEARA_PILOT_COURSE.nodes.map((n) => n.id);
    const activeChallengeIds = CEARA_PILOT_COURSE.challenges.map((c) => c.id);
    if (activeChallengeIds.length > 0) {
      const chPlaceholders = activeChallengeIds.map(() => '?').join(',');
      db.prepare(
        `DELETE FROM challenges_bank
         WHERE node_id IN (SELECT id FROM curriculum_nodes WHERE course_id = ?)
           AND id NOT IN (${chPlaceholders})`,
      ).run(pilot.id, ...activeChallengeIds);
    }
    if (activeNodeIds.length > 0) {
      const nPlaceholders = activeNodeIds.map(() => '?').join(',');
      db.prepare(
        `DELETE FROM curriculum_nodes WHERE course_id = ? AND id NOT IN (${nPlaceholders})`,
      ).run(pilot.id, ...activeNodeIds);
    }

    // 4. Seed feature flags and experiments (Section 7.5)
    const flags: Array<{
      key: string;
      kind: 'feature_flag' | 'logged_experiment' | 'client_experiment';
      enabled: number;
      rolloutRatio: number;
      conditions: string[];
      defaultCondition: string;
      cacheTtlPolicy: 'indefinitely' | 'standard' | 'minimal';
    }> = [
      {
        key: 'ads_sim_disable_test',
        kind: 'logged_experiment',
        enabled: 1,
        rolloutRatio: 1.0,
        conditions: ['control', 'disable_banners'],
        defaultCondition: 'control',
        cacheTtlPolicy: 'standard',
      },
      {
        key: 'practice_hub_preview_enabled',
        kind: 'feature_flag',
        enabled: 1,
        rolloutRatio: 1.0,
        conditions: ['enabled', 'disabled'],
        defaultCondition: 'enabled',
        cacheTtlPolicy: 'standard',
      },
      {
        key: 'ef2_controversy_filter',
        kind: 'feature_flag',
        enabled: 1,
        rolloutRatio: 1.0,
        conditions: ['enabled', 'disabled'],
        defaultCondition: 'enabled',
        cacheTtlPolicy: 'standard',
      },
      {
        key: 'offline_prefetch_limit',
        kind: 'feature_flag',
        enabled: 1,
        rolloutRatio: 1.0,
        conditions: ['8'],
        defaultCondition: '8',
        cacheTtlPolicy: 'indefinitely',
      },
      {
        key: 'onboarding_skip_intro',
        kind: 'client_experiment',
        enabled: 1,
        rolloutRatio: 0.5,
        conditions: ['control', 'skip_intro'],
        defaultCondition: 'control',
        cacheTtlPolicy: 'minimal',
      },
      {
        key: 'pesquisador_ema_enabled',
        kind: 'feature_flag',
        enabled: 1,
        rolloutRatio: 1.0,
        conditions: ['enabled', 'disabled'],
        defaultCondition: 'enabled',
        cacheTtlPolicy: 'standard',
      },
    ];

    const upsertFlag = db.prepare(
      `INSERT INTO feature_flags_and_experiments (key, kind, enabled, rollout_ratio, conditions_json, default_condition, cache_ttl_policy)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         kind = excluded.kind,
         enabled = excluded.enabled,
         rollout_ratio = excluded.rollout_ratio,
         conditions_json = excluded.conditions_json,
         default_condition = excluded.default_condition,
         cache_ttl_policy = excluded.cache_ttl_policy`,
    );
    for (const f of flags) {
      upsertFlag.run(
        f.key,
        f.kind,
        f.enabled,
        f.rolloutRatio,
        JSON.stringify(f.conditions),
        f.defaultCondition,
        f.cacheTtlPolicy,
      );
    }

    // 5. Seed demo student user idempotently
    db.prepare(
      `INSERT OR IGNORE INTO users (
         id, username, display_name, email, password_hash, is_trial_user,
         stage_preference, current_course_id, acquisition_reason, avatar_preset,
         total_xp, xp_goal, current_streak, longest_streak, previous_streak,
         last_valid_streak_date, gems_smt, hearts, max_hearts,
         seconds_per_heart_segment, next_heart_refill_at, unlimited_hearts_shield_off,
         subscription_tier, subscription_expires_at, schools_mode, age_restricted,
         ads_personalized_opt_out, timezone_offset, session_count,
         notifications_enabled, sound_effects_enabled, dark_mode, created_at
       ) VALUES (?, ?, 'Estudante Cearense', 'estudante@ape-acu.local', ?, 0, 'EM_1_3', 'ceara-em-piloto', 'ensino_medio', 'jandaia-carnauba', 0, 20, 0, 0, 0, NULL, 250, 5, 5, 18000, NULL, 0, 'free', NULL, 0, 0, 0, '-300', 0, 1, 1, 0, ?)`,
    ).run(DEMO_USER_ID, DEMO_USERNAME, hashPassword(DEMO_PASSWORD), nowIso);

    ensureUserInitialState(db, DEMO_USER_ID, 'ceara-em-piloto');

    return {
      coursesSeeded: TAXONOMY_MANIFEST.extensibleCourseSlots.length,
      nodesSeeded: CEARA_PILOT_COURSE.nodes.length,
      challengesSeeded: CEARA_PILOT_COURSE.challenges.length,
      flagsSeeded: flags.length,
    };
  });
}
