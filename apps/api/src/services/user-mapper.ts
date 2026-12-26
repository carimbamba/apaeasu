import type { DatabaseSync } from 'node:sqlite';
import {
  ACHIEVEMENTS_CATALOG,
  addDaysToDateKey,
  computeHeartsRegen,
  getLocalDateKey,
  getRequiredRepairSessions,
  hasPlusEntitlement,
  isStreakRepairEligible,
  resolveHeartsGroupType,
  type AgeGroup,
  type EligibilityStatus,
  type EntitlementState,
  type ExperimentRecord,
  type HeartsState,
  type InventoryItem,
  type JandaiaVoiceMode,
  type StageId,
  type StreakData,
  type SubscriptionTier,
  type UserAchievementState,
  type UserHydrationResponse,
  type UserProfile,
  type XpGoal,
  type XpSummaryDay,
} from '@ape-acu/shared';
import { HttpError } from './errors.ts';

export interface UserRow {
  id: string;
  username: string | null;
  display_name: string;
  email: string | null;
  password_hash: string | null;
  is_trial_user: number;
  stage_preference: StageId;
  current_course_id: string;
  acquisition_reason: string | null;
  avatar_preset: string;
  total_xp: number;
  xp_goal: XpGoal;
  current_streak: number;
  longest_streak: number;
  previous_streak: number;
  last_valid_streak_date: string | null;
  gems_smt: number;
  hearts: number;
  max_hearts: number;
  seconds_per_heart_segment: number;
  next_heart_refill_at: string | null;
  unlimited_hearts_shield_off: number;
  subscription_tier: SubscriptionTier;
  subscription_expires_at: string | null;
  schools_mode: number;
  age_restricted: number;
  age_group?: AgeGroup;
  jandaia_voice_mode?: JandaiaVoiceMode;
  ads_personalized_opt_out: number;
  timezone_offset: string;
  session_count: number;
  notifications_enabled: number;
  sound_effects_enabled: number;
  dark_mode: number;
  created_at: string;
}

export function mapUserRow(row: UserRow): UserProfile {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    email: row.email,
    isTrialUser: row.is_trial_user === 1,
    stagePreference: row.stage_preference,
    currentCourseId: row.current_course_id,
    acquisitionReason: row.acquisition_reason,
    avatarPreset: row.avatar_preset,
    totalXp: row.total_xp,
    xpGoal: row.xp_goal,
    currentStreak: row.current_streak,
    longestStreak: row.longest_streak,
    previousStreak: row.previous_streak,
    lastValidStreakDate: row.last_valid_streak_date,
    gemsSmt: row.gems_smt,
    hearts: row.hearts,
    maxHearts: row.max_hearts,
    secondsPerHeartSegment: row.seconds_per_heart_segment,
    nextHeartRefillAt: row.next_heart_refill_at,
    unlimitedHeartsShieldOff: row.unlimited_hearts_shield_off === 1,
    subscriptionTier: row.subscription_tier,
    subscriptionExpiresAt: row.subscription_expires_at,
    schoolsMode: row.schools_mode === 1,
    ageRestricted: row.age_restricted === 1,
    ageGroup: row.age_group ?? 'adult_18_plus',
    jandaiaVoiceMode: row.jandaia_voice_mode ?? 'escolar',
    adsPersonalizedOptOut: row.ads_personalized_opt_out === 1,
    timezoneOffset: row.timezone_offset,
    sessionCount: row.session_count,
    notificationsEnabled: row.notifications_enabled === 1,
    soundEffectsEnabled: row.sound_effects_enabled === 1,
    darkMode: row.dark_mode === 1,
    createdAt: row.created_at,
  };
}

export function getUserRowOrThrow(db: DatabaseSync, userId: string): UserRow {
  const row = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as UserRow | undefined;
  if (!row) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
  }
  return row;
}

export function syncUserHeartsAndSubscription(
  db: DatabaseSync,
  userId: string,
  nowMs: number = Date.now(),
): UserRow {
  let row = getUserRowOrThrow(db, userId);

  // Check subscription expiration
  if (
    row.subscription_tier !== 'free' &&
    row.subscription_expires_at &&
    Date.parse(row.subscription_expires_at) <= nowMs
  ) {
    db.prepare(
      `UPDATE users SET subscription_tier = 'free', subscription_expires_at = NULL WHERE id = ?`,
    ).run(userId);
    db.prepare(
      `UPDATE mock_subscriptions SET status = 'expired' WHERE owner_user_id = ? AND status = 'active' AND expires_at <= ?`,
    ).run(userId, new Date(nowMs).toISOString());
    row = getUserRowOrThrow(db, userId);
  }

  // Recompute heart regeneration
  const regen = computeHeartsRegen({
    hearts: row.hearts,
    maxHearts: row.max_hearts,
    nextHeartRefillAt: row.next_heart_refill_at,
    nowMs,
    secondsPerHeartSegment: row.seconds_per_heart_segment,
  });

  if (regen.hearts !== row.hearts || regen.nextHeartRefillAt !== row.next_heart_refill_at) {
    db.prepare(`UPDATE users SET hearts = ?, next_heart_refill_at = ? WHERE id = ?`).run(
      regen.hearts,
      regen.nextHeartRefillAt,
      userId,
    );
    row = getUserRowOrThrow(db, userId);
  }

  // Derive schools_mode from verified school_memberships table if present
  const membership = db
    .prepare(`SELECT 1 AS ok FROM school_memberships WHERE user_id = ? AND verified = 1 LIMIT 1`)
    .get(userId) as { ok: number } | undefined;
  if (membership) {
    row = { ...row, schools_mode: 1 };
  }

  return row;
}

export function buildHeartsState(user: UserProfile, nowMs: number = Date.now()): HeartsState {
  const hasPlus = hasPlusEntitlement(user.subscriptionTier);
  const heartsGroupType = resolveHeartsGroupType({
    hasPlus,
    schoolsMode: user.schoolsMode,
  });
  const unlimitedHeartsAvailable = hasPlus || user.schoolsMode;
  const regen = computeHeartsRegen({
    hearts: user.hearts,
    maxHearts: user.maxHearts,
    nextHeartRefillAt: user.nextHeartRefillAt,
    nowMs,
    secondsPerHeartSegment: user.secondsPerHeartSegment,
  });

  return {
    hearts: regen.hearts,
    maxHearts: user.maxHearts,
    secondsPerHeartSegment: user.secondsPerHeartSegment,
    nextHeartRefillAt: regen.nextHeartRefillAt,
    secondsUntilNextHeartSegment: regen.secondsUntilNextHeartSegment,
    unlimitedHeartsAvailable,
    unlimitedHeartsShieldOff: user.unlimitedHeartsShieldOff,
    heartsGroupType,
    eligibleForFreeRefill: user.sessionCount < 3 && regen.hearts < user.maxHearts,
  };
}

export function buildEntitlementState(
  user: UserProfile,
  practiceHubPreviewEnabled: boolean,
): EntitlementState {
  const hasPlus = hasPlusEntitlement(user.subscriptionTier);
  const hasPesquisador = user.subscriptionTier === 'pesquisador';
  const isFamilyPlan = user.subscriptionTier === 'acervo_family';
  const unlimitedHearts = (hasPlus && !user.unlimitedHeartsShieldOff) || user.schoolsMode;

  let eligibility: EligibilityStatus;
  if (user.schoolsMode || user.subscriptionTier === 'schools') {
    eligibility = 'ineligible';
  } else if (user.subscriptionTier === 'pesquisador') {
    eligibility = 'alreadyHasPesquisador';
  } else if (user.subscriptionTier === 'acervo' || user.subscriptionTier === 'acervo_family') {
    eligibility = 'alreadyHasAcervo';
  } else if (user.isTrialUser || user.subscriptionTier === 'immersive_trial') {
    eligibility = 'eligibleFreeTrial';
  } else {
    eligibility = 'eligible';
  }

  return {
    subscriptionTier: user.subscriptionTier,
    hasPlus,
    hasPesquisador,
    isFamilyPlan,
    schoolsMode: user.schoolsMode,
    practiceHubUnlocked: hasPlus || practiceHubPreviewEnabled || user.schoolsMode,
    adFree: hasPlus || user.schoolsMode,
    unlimitedHearts,
    eligibility,
    subscriptionExpiresAt: user.subscriptionExpiresAt,
  };
}

export function getUserInventory(db: DatabaseSync, userId: string): InventoryItem[] {
  const rows = db
    .prepare(
      `SELECT id, item_id, quantity, purchased_at, expires_at, metadata_json
       FROM user_inventory
       WHERE user_id = ? AND quantity > 0
       ORDER BY purchased_at ASC, id ASC`,
    )
    .all(userId) as Array<{
    id: number;
    item_id: string;
    quantity: number;
    purchased_at: string;
    expires_at: string | null;
    metadata_json: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    itemId: r.item_id,
    quantity: r.quantity,
    purchasedAt: r.purchased_at,
    expiresAt: r.expires_at,
    metadata: r.metadata_json ? (JSON.parse(r.metadata_json) as Record<string, unknown>) : undefined,
  }));
}

export function getActiveBoostExpiresAt(db: DatabaseSync, userId: string, nowMs: number): string | null {
  const rows = db
    .prepare(
      `SELECT expires_at FROM user_inventory
       WHERE user_id = ? AND item_id IN ('xp_boost_15', 'general_xp_boost') AND expires_at IS NOT NULL
       ORDER BY expires_at DESC LIMIT 1`,
    )
    .all(userId) as Array<{ expires_at: string }>;
  const top = rows[0];
  if (!top) return null;
  return Date.parse(top.expires_at) > nowMs ? top.expires_at : null;
}

export function getXpSummaries7d(
  db: DatabaseSync,
  userId: string,
  dailyGoalXp: number,
  timezoneOffset: string,
  nowMs: number,
): XpSummaryDay[] {
  const todayKey = getLocalDateKey(nowMs, timezoneOffset);
  const startKey = addDaysToDateKey(todayKey, -6);

  const rows = db
    .prepare(
      `SELECT summary_date, daily_goal_xp, gained_xp, num_sessions, frozen, repaired, streak_extended
       FROM xp_summaries
       WHERE user_id = ? AND summary_date >= ? AND summary_date <= ?
       ORDER BY summary_date ASC`,
    )
    .all(userId, startKey, todayKey) as Array<{
    summary_date: string;
    daily_goal_xp: number;
    gained_xp: number;
    num_sessions: number;
    frozen: number;
    repaired: number;
    streak_extended: number;
  }>;

  const byDate = new Map(rows.map((r) => [r.summary_date, r]));
  const result: XpSummaryDay[] = [];
  for (let i = -6; i <= 0; i++) {
    const key = addDaysToDateKey(todayKey, i);
    const existing = byDate.get(key);
    result.push({
      summaryDate: key,
      dailyGoalXp: existing?.daily_goal_xp ?? dailyGoalXp,
      gainedXp: existing?.gained_xp ?? 0,
      numSessions: existing?.num_sessions ?? 0,
      frozen: existing?.frozen === 1,
      repaired: existing?.repaired === 1,
      streakExtended: existing?.streak_extended === 1,
    });
  }
  return result;
}

export function buildStreakData(
  db: DatabaseSync,
  user: UserProfile,
  inventory: InventoryItem[],
  nowMs: number,
): StreakData {
  const todayKey = getLocalDateKey(nowMs, user.timezoneOffset);
  const todaySummary = db
    .prepare(`SELECT streak_extended FROM xp_summaries WHERE user_id = ? AND summary_date = ?`)
    .get(user.id, todayKey) as { streak_extended: number } | undefined;

  const freezeCount = inventory
    .filter((i) => i.itemId === 'streak_freeze')
    .reduce((acc, i) => acc + i.quantity, 0);
  const societyFreezeCount = inventory
    .filter((i) => i.itemId === 'society_streak_freeze')
    .reduce((acc, i) => acc + i.quantity, 0);

  // Check streak_lost notification timestamp for exact 48h repair window
  const lostNotif = db
    .prepare(
      `SELECT created_at FROM notifications
       WHERE user_id = ? AND category = 'streak_lost'
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(user.id) as { created_at: string } | undefined;

  const repairNotif = db
    .prepare(
      `SELECT created_at FROM notifications
       WHERE user_id = ? AND category = 'streak_repaired'
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(user.id) as { created_at: string } | undefined;

  const lostAtMs = lostNotif ? Date.parse(lostNotif.created_at) : null;
  const repairedAfterLoss =
    lostNotif && repairNotif && Date.parse(repairNotif.created_at) >= Date.parse(lostNotif.created_at);

  const eligible =
    !repairedAfterLoss && isStreakRepairEligible(user.previousStreak, lostAtMs, nowMs);

  const expiresInHours =
    eligible && lostAtMs !== null
      ? Math.max(0, Number(((48 * 3600 * 1000 - (nowMs - lostAtMs)) / 3600_000).toFixed(1)))
      : null;

  return {
    currentStreak: user.currentStreak,
    longestStreak: user.longestStreak,
    previousStreak: user.previousStreak,
    lastValidStreakDate: user.lastValidStreakDate,
    timezoneOffset: user.timezoneOffset,
    freezeCount,
    societyFreezeCount,
    streakExtendedToday: todaySummary?.streak_extended === 1 || user.lastValidStreakDate === todayKey,
    repairOffer: {
      eligible,
      requiredEarnbackSessions: eligible ? getRequiredRepairSessions(user.previousStreak) : 0,
      gemsCostSmt: 400,
      expiresInHours,
    },
  };
}

export function getUserExperimentsMap(
  db: DatabaseSync,
  userId: string,
): Record<string, ExperimentRecord> {
  const rows = db
    .prepare(`SELECT * FROM feature_flags_and_experiments`)
    .all() as Array<{
    key: string;
    kind: 'feature_flag' | 'logged_experiment' | 'client_experiment';
    enabled: number;
    rollout_ratio: number;
    conditions_json: string;
    default_condition: string;
    cache_ttl_policy: 'indefinitely' | 'standard' | 'minimal';
  }>;

  const treatmentRows = db
    .prepare(
      `SELECT event_type, attributes_json FROM telemetry_events
       WHERE user_id = ? AND event_type = 'experiment_treatment'
       ORDER BY id DESC`,
    )
    .all(userId) as Array<{ event_type: string; attributes_json: string }>;

  const treatedByExp = new Map<string, string>();
  for (const t of treatmentRows) {
    try {
      const attrs = JSON.parse(t.attributes_json) as { name?: string; condition?: string };
      if (attrs.name && attrs.condition && !treatedByExp.has(attrs.name)) {
        treatedByExp.set(attrs.name, attrs.condition);
      }
    } catch {
      // ignore malformed telemetry
    }
  }

  const map: Record<string, ExperimentRecord> = {};
  for (const r of rows) {
    const conditions = JSON.parse(r.conditions_json) as string[];
    const treatedCondition = treatedByExp.get(r.key);
    map[r.key] = {
      key: r.key,
      kind: r.kind,
      enabled: r.enabled === 1,
      rolloutRatio: r.rollout_ratio,
      conditions,
      condition: treatedCondition ?? r.default_condition,
      treated: Boolean(treatedCondition),
      cacheTtlPolicy: r.cache_ttl_policy,
    };
  }
  return map;
}

export function hydrateUser(
  db: DatabaseSync,
  userId: string,
  nowMs: number = Date.now(),
): UserHydrationResponse {
  const row = syncUserHeartsAndSubscription(db, userId, nowMs);
  const user = mapUserRow(row);
  const experiments = getUserExperimentsMap(db, userId);
  const practiceHubPreviewEnabled =
    experiments.practice_hub_preview_enabled?.enabled !== false &&
    experiments.practice_hub_preview_enabled?.condition !== 'disabled';

  const heartsState = buildHeartsState(user, nowMs);
  const entitlements = buildEntitlementState(user, practiceHubPreviewEnabled);
  const inventory = getUserInventory(db, userId);
  const streakData = buildStreakData(db, user, inventory, nowMs);
  const xpSummaries7d = getXpSummaries7d(db, userId, user.xpGoal, user.timezoneOffset, nowMs);
  const activeBoostExpiresAt = getActiveBoostExpiresAt(db, userId, nowMs);

  const achRows = db
    .prepare(`SELECT * FROM user_achievements WHERE user_id = ?`)
    .all(userId) as Array<{
    achievement_id: string;
    current_tier: number;
    progress_count: number;
    updated_at: string;
  }>;
  const achById = new Map(achRows.map((r) => [r.achievement_id, r]));
  const achievements: UserAchievementState[] = ACHIEVEMENTS_CATALOG.map((def) => {
    const r = achById.get(def.id);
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
      updatedAt: r?.updated_at ?? new Date(nowMs).toISOString(),
    };
  });

  return {
    user,
    heartsState,
    entitlements,
    inventory,
    streakData,
    xpSummaries7d,
    experiments,
    achievements,
    activeBoostExpiresAt,
  };
}
