import type { DatabaseSync } from 'node:sqlite';
import {
  CEARA_PILOT_COURSE,
  LEVENSHTEIN_MAX_DISTANCE,
  LEVENSHTEIN_MIN_WORD_LENGTH,
  MISTAKE_TTL_DAYS,
  RECYCLE_SIMILARITY_THRESHOLD,
  type ConfigResponse,
  type ExperimentRecord,
  type GlossaryResponse,
  type NotificationItem,
  type NotificationsResponse,
  type TelemetryBatchRequest,
} from '@ape-acu/shared';
import { HttpError } from './errors.ts';
import { getUserExperimentsMap, getUserRowOrThrow } from './user-mapper.ts';

export function getPublicConfig(db: DatabaseSync, nowMs: number = Date.now()): ConfigResponse {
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

  const featureFlags: Record<string, boolean | number | string> = {};
  const clientExperiments: Record<string, ExperimentRecord> = {};

  for (const r of rows) {
    const conditions = JSON.parse(r.conditions_json) as string[];
    if (r.kind === 'feature_flag') {
      if (r.default_condition === 'enabled' || r.default_condition === 'disabled') {
        featureFlags[r.key] = r.enabled === 1 && r.default_condition === 'enabled';
      } else if (/^\d+$/.test(r.default_condition)) {
        featureFlags[r.key] = Number(r.default_condition);
      } else {
        featureFlags[r.key] = r.default_condition;
      }
    } else if (r.kind === 'client_experiment') {
      clientExperiments[r.key] = {
        key: r.key,
        kind: r.kind,
        enabled: r.enabled === 1,
        rolloutRatio: r.rollout_ratio,
        conditions,
        condition: r.default_condition,
        treated: false,
        cacheTtlPolicy: r.cache_ttl_policy,
      };
    }
  }

  return {
    featureFlags,
    clientExperiments,
    gradingRules: {
      cacheTtlMs: 10_800_000, // 3 hours
      levenshteinMaxDistance: LEVENSHTEIN_MAX_DISTANCE,
      levenshteinMinWordLength: LEVENSHTEIN_MIN_WORD_LENGTH,
      recycleSimilarityThreshold: RECYCLE_SIMILARITY_THRESHOLD,
      mistakeHistoryTtlDays: MISTAKE_TTL_DAYS,
    },
    serverTime: new Date(nowMs).toISOString(),
  };
}

export function treatExperiment(
  db: DatabaseSync,
  userId: string,
  experimentName: string,
  body: { condition?: string; context?: string },
  nowMs: number = Date.now(),
): { experiment: ExperimentRecord; treated: true } {
  getUserRowOrThrow(db, userId);

  const row = db
    .prepare(`SELECT * FROM feature_flags_and_experiments WHERE key = ?`)
    .get(experimentName) as
    | {
        key: string;
        kind: 'feature_flag' | 'logged_experiment' | 'client_experiment';
        enabled: number;
        rollout_ratio: number;
        conditions_json: string;
        default_condition: string;
        cache_ttl_policy: 'indefinitely' | 'standard' | 'minimal';
      }
    | undefined;

  if (!row) {
    throw new HttpError(404, 'EXPERIMENT_NOT_FOUND', `Experimento '${experimentName}' não encontrado.`);
  }

  const conditions = JSON.parse(row.conditions_json) as string[];
  const chosenCondition =
    body.condition && conditions.includes(body.condition)
      ? body.condition
      : row.default_condition;

  db.prepare(
    `INSERT INTO telemetry_events (user_id, client_id, event_type, attributes_json, event_timestamp)
     VALUES (?, 'ape-acu-experiments', 'experiment_treatment', ?, ?)`,
  ).run(
    userId,
    JSON.stringify({ name: experimentName, condition: chosenCondition, context: body.context ?? 'client' }),
    new Date(nowMs).toISOString(),
  );

  const map = getUserExperimentsMap(db, userId);
  return {
    experiment: map[experimentName]!,
    treated: true,
  };
}

export function getNotificationsForUser(
  db: DatabaseSync,
  userId: string,
): NotificationsResponse {
  getUserRowOrThrow(db, userId);
  const rows = db
    .prepare(
      `SELECT id, category, title, body, action_route, acknowledged, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC LIMIT 50`,
    )
    .all(userId) as Array<{
    id: string;
    category: string;
    title: string;
    body: string;
    action_route: string | null;
    acknowledged: number;
    created_at: string;
  }>;

  const notifications: NotificationItem[] = rows.map((r) => ({
    id: r.id,
    category: r.category,
    title: r.title,
    body: r.body,
    actionRoute: r.action_route,
    acknowledged: r.acknowledged === 1,
    createdAt: r.created_at,
  }));

  const unreadCount = notifications.filter((n) => !n.acknowledged).length;
  return { notifications, unreadCount };
}

export function ackNotifications(
  db: DatabaseSync,
  userId: string,
  notificationIds: string[],
): { acknowledgedCount: number } {
  getUserRowOrThrow(db, userId);
  let acknowledgedCount = 0;
  const stmt = db.prepare(
    `UPDATE notifications SET acknowledged = 1 WHERE id = ? AND user_id = ? AND acknowledged = 0`,
  );
  for (const id of notificationIds) {
    const res = stmt.run(id, userId);
    acknowledgedCount += Number(res.changes ?? 0);
  }
  return { acknowledgedCount };
}

export function ingestTelemetryBatch(
  db: DatabaseSync,
  userId: string | null,
  req: TelemetryBatchRequest,
  nowMs: number = Date.now(),
): { accepted: number } {
  if (req.dnt) {
    return { accepted: 0 };
  }
  const events = Array.isArray(req.events) ? req.events : [];
  const clientId = req.clientId || 'ape-acu-client';
  const insert = db.prepare(
    `INSERT INTO telemetry_events (user_id, client_id, event_type, attributes_json, event_timestamp)
     VALUES (?, ?, ?, ?, ?)`,
  );

  for (const ev of events) {
    insert.run(
      userId,
      clientId,
      ev.eventType,
      JSON.stringify(ev.attributes ?? {}),
      ev.eventTimestamp ?? new Date(nowMs).toISOString(),
    );
  }

  return { accepted: events.length };
}

export function queryGlossary(params: {
  q?: string;
  claimId?: string;
  unit?: number;
}): GlossaryResponse {
  const q = params.q?.trim().toLowerCase() ?? '';
  const claimId = params.claimId?.trim().toUpperCase() ?? '';
  const unit = params.unit;

  let claims = CEARA_PILOT_COURSE.claims;
  if (unit !== undefined && Number.isFinite(unit)) {
    claims = claims.filter((c) => c.unitIndex === unit);
  }
  if (claimId) {
    claims = claims.filter((c) => c.id === claimId);
  }
  if (q) {
    claims = claims.filter(
      (c) =>
        c.id.toLowerCase().includes(q) ||
        c.statement.toLowerCase().includes(q) ||
        c.controversySummary.toLowerCase().includes(q),
    );
  }

  const allowedClaimIds = new Set(claims.map((c) => c.id));
  const matchesClaimFilter = (ids: string[]) =>
    (!claimId && unit === undefined) || ids.some((id) => allowedClaimIds.has(id));

  const terms = CEARA_PILOT_COURSE.glossaryTerms.filter(
    (t) =>
      matchesClaimFilter(t.claim_ids) &&
      (!q ||
        t.termo.toLowerCase().includes(q) ||
        t.definicao_concisa.toLowerCase().includes(q)),
  );

  const keyDates = CEARA_PILOT_COURSE.keyDates.filter(
    (d) =>
      matchesClaimFilter(d.claim_ids) &&
      (!q || d.data_br.toLowerCase().includes(q) || d.evento.toLowerCase().includes(q)),
  );

  const properNouns = CEARA_PILOT_COURSE.properNouns.filter(
    (p) =>
      matchesClaimFilter(p.claim_ids) &&
      (!q ||
        p.nome.toLowerCase().includes(q) ||
        p.grafia_oficial.toLowerCase().includes(q)),
  );

  const primarySources = CEARA_PILOT_COURSE.primarySources.filter(
    (ps) =>
      (unit === undefined || ps.unitIndex === unit) &&
      (!q ||
        ps.title.toLowerCase().includes(q) ||
        ps.excerpt.toLowerCase().includes(q) ||
        ps.readingFocus.toLowerCase().includes(q)),
  );

  return {
    terms,
    keyDates,
    properNouns,
    primarySources,
    claims,
  };
}
