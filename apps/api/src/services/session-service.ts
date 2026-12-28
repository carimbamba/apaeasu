import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  MISTAKE_REVIEW_LIMIT_DEFAULT,
  MISTAKE_REVIEW_LIMIT_MAX,
  calculateSessionXp,
  calculateSm2NextReview,
  computeMistakeExpiresAt,
  getBaseXpForSession,
  getLocalDateKey,
  gradeChallenge,
  hasPlusEntitlement,
  resolveSessionHeartsConfig,
  type ChallengeAttemptResult,
  type ChallengeDefinition,
  type ChallengeSubmission,
  type CompleteSessionRequest,
  type CompleteSessionResponse,
  type CreateSessionRequest,
  type CreateSessionResponse,
  type GradingResult,
  type NodeState,
  type NodeType,
  type SessionType,
  type UserMistakeRecord,
} from '@ape-acu/shared';
import { HttpError } from './errors.ts';
import {
  advancePathOnSessionComplete,
  mapChallengeRow,
  selectChallengesForNode,
  type ChallengeBankRow,
} from './path-service.ts';
import {
  addUserLeagueXp,
  applyQuestProgressBatch,
  updateAchievementsMetrics,
} from './progression-service.ts';
import { applySessionStreakAndXp } from './streak-xp-service.ts';
import {
  buildHeartsState,
  getActiveBoostExpiresAt,
  getUserRowOrThrow,
  mapUserRow,
  syncUserHeartsAndSubscription,
} from './user-mapper.ts';

function stripAnswerKeyForClient(challenge: ChallengeDefinition): ChallengeDefinition {
  const cloned = structuredClone(challenge) as unknown as Record<string, unknown>;
  const payload = cloned.payload as Record<string, unknown> | undefined;
  if (payload) {
    delete payload.correctOptionId;
    delete payload.expectedOrderIds;
    delete payload.correctSegmentId;
    delete payload.correctRefutationId;
    delete payload.modelAnswer;
    if (Array.isArray(payload.gaps)) {
      payload.gaps = payload.gaps.map((g: Record<string, unknown>) => {
        const copy = { ...g };
        delete copy.acceptedAnswers;
        return copy;
      });
    }
    if (Array.isArray(payload.statements)) {
      payload.statements = payload.statements.map((st: Record<string, unknown>) => {
        const copy = { ...st };
        delete copy.perspectiveId;
        return copy;
      });
    }
  }
  return cloned as unknown as ChallengeDefinition;
}

export function gradeSessionItem(
  db: DatabaseSync,
  userId: string,
  sessionId: string,
  challengeId: string,
  submission: ChallengeSubmission,
): GradingResult {
  const sessRow = db
    .prepare(`SELECT user_id, challenges_snapshot_json FROM lesson_sessions WHERE id = ?`)
    .get(sessionId) as { user_id: string; challenges_snapshot_json: string } | undefined;

  if (!sessRow) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Sessão não encontrada.');
  }
  if (sessRow.user_id !== userId) {
    throw new HttpError(403, 'FORBIDDEN', 'Sessão pertence a outro usuário.');
  }
  const snapshot = JSON.parse(sessRow.challenges_snapshot_json) as ChallengeDefinition[];
  const challenge = snapshot.find((c) => c.id === challengeId);
  if (!challenge) {
    throw new HttpError(404, 'CHALLENGE_NOT_FOUND', 'Exercício não pertence a esta sessão.');
  }
  return gradeChallenge(challenge, submission);
}

function isGlossaryRepeatToday(
  db: DatabaseSync,
  userId: string,
  timezoneOffset: string,
  nowMs: number,
): boolean {
  const todayKey = getLocalDateKey(nowMs, timezoneOffset);
  const rows = db
    .prepare(
      `SELECT completed_at FROM lesson_sessions
       WHERE user_id = ? AND session_type = 'GLOSSARY_MATCH' AND status = 'completed' AND completed_at IS NOT NULL`,
    )
    .all(userId) as Array<{ completed_at: string }>;

  return rows.some((r) => getLocalDateKey(Date.parse(r.completed_at), timezoneOffset) === todayKey);
}

export function createSession(
  db: DatabaseSync,
  userId: string,
  req: CreateSessionRequest,
  nowMs: number = Date.now(),
): CreateSessionResponse {
  const course = db
    .prepare(`SELECT id FROM curriculum_courses WHERE id = ?`)
    .get(req.courseId) as { id: string } | undefined;
  if (!course) {
    throw new HttpError(404, 'COURSE_NOT_FOUND', 'Curso não encontrado.');
  }

  const userRow = syncUserHeartsAndSubscription(db, userId, nowMs);
  const user = mapUserRow(userRow);
  const hasPlus = hasPlusEntitlement(user.subscriptionTier);
  const stageMode = req.stageMode ?? user.stagePreference;

  const ef2Flag = db
    .prepare(`SELECT enabled, default_condition FROM feature_flags_and_experiments WHERE key = 'ef2_controversy_filter'`)
    .get() as { enabled: number; default_condition: string } | undefined;
  const ef2FilterEnabled = ef2Flag ? ef2Flag.enabled === 1 && ef2Flag.default_condition !== 'disabled' : true;

  let nodeRow:
    | { id: string; unit_index: number; node_type: NodeType; state: NodeState | null }
    | undefined;

  if (req.nodeId) {
    nodeRow = db
      .prepare(
        `SELECT cn.id, cn.unit_index, cn.node_type, unp.state
         FROM curriculum_nodes cn
         LEFT JOIN user_node_progress unp ON unp.node_id = cn.id AND unp.user_id = ?
         WHERE cn.id = ? AND cn.course_id = ?`,
      )
      .get(userId, req.nodeId, req.courseId) as
      | { id: string; unit_index: number; node_type: NodeType; state: NodeState | null }
      | undefined;

    if (!nodeRow) {
      throw new HttpError(404, 'NODE_NOT_FOUND', 'Nó da trilha não encontrado.');
    }

    const nodeState = nodeRow.state ?? 'locked';
    if (nodeState === 'locked' && req.sessionType !== 'UNIT_TEST') {
      throw new HttpError(403, 'LOCKED', 'Este nível ainda está bloqueado na trilha.');
    }
    if (req.sessionType === 'LEGENDARY' && nodeState !== 'passed' && nodeState !== 'legendary') {
      throw new HttpError(403, 'LOCKED', 'Conclua o nível antes de iniciar o desafio Lendário.');
    }
  }

  const heartsCfg = resolveSessionHeartsConfig({
    sessionType: req.sessionType,
    userHearts: user.hearts,
    maxHearts: user.maxHearts,
    hasPlus,
    unlimitedHeartsShieldOff: user.unlimitedHeartsShieldOff,
    schoolsMode: user.schoolsMode,
    isBeginner: user.sessionCount < 3,
    isFinalLevel: nodeRow?.unit_index === 3 && nodeRow.node_type === 'unit_test',
  });

  if (
    heartsCfg.heartsType === 'userHearts' &&
    heartsCfg.heartsLeft <= 0 &&
    req.sessionType !== 'EARNBACK'
  ) {
    throw new HttpError(
      403,
      'EMPTY_HEARTS',
      'Você está sem corações. Recupere com prática Earnback, Sementes (SMT) ou plano fictício Acervo.',
    );
  }

  let challenges: ChallengeDefinition[] = [];

  if (nodeRow && (req.sessionType === 'LESSON' || req.sessionType === 'LEGENDARY' || req.sessionType === 'UNIT_REVIEW' || req.sessionType === 'UNIT_TEST')) {
    challenges = selectChallengesForNode(
      db,
      nodeRow.id,
      nodeRow.unit_index,
      nodeRow.node_type,
      stageMode,
      ef2FilterEnabled,
    );
  } else if (req.sessionType === 'PLACEMENT') {
    const allRows = db
      .prepare(
        `SELECT cb.* FROM challenges_bank cb
         JOIN curriculum_nodes cn ON cn.id = cb.node_id
         WHERE cn.course_id = ?
         ORDER BY cn.unit_index ASC, cb.id ASC`,
      )
      .all(req.courseId) as unknown as ChallengeBankRow[];
    // Pick up to 10 distributed across units 1-3
    const picked: ChallengeBankRow[] = [];
    for (const u of [1, 2, 3]) {
      const unitSlice = allRows.filter((r) => r.id.includes(`-u${u}-`)).slice(0, u === 2 ? 4 : 3);
      picked.push(...unitSlice);
    }
    challenges = (picked.length > 0 ? picked : allRows.slice(0, 10)).map(mapChallengeRow);
  } else if (req.sessionType === 'MISTAKES_REVIEW') {
    const nowIso = new Date(nowMs).toISOString();
    const mistakeRows = db
      .prepare(
        `SELECT cb.* FROM user_mistakes um
         JOIN challenges_bank cb ON cb.id = um.challenge_id
         WHERE um.user_id = ? AND um.resolved = 0 AND um.expires_at > ?
         ORDER BY um.next_review_at ASC, um.wrong_count DESC LIMIT 10`,
      )
      .all(userId, nowIso) as unknown as ChallengeBankRow[];

    if (mistakeRows.length > 0) {
      challenges = mistakeRows.map(mapChallengeRow);
    } else {
      const fallbackRows = db
        .prepare(`SELECT * FROM challenges_bank ORDER BY id ASC LIMIT 5`)
        .all() as unknown as ChallengeBankRow[];
      challenges = fallbackRows.map(mapChallengeRow);
    }
  } else if (req.sessionType === 'PRIMARY_SOURCE_PRACTICE') {
    const psRows = db
      .prepare(`SELECT * FROM challenges_bank WHERE source_id LIKE 'PS-%' ORDER BY id ASC LIMIT 6`)
      .all() as unknown as ChallengeBankRow[];
    challenges = psRows.map(mapChallengeRow);
  } else if (req.sessionType === 'GLOSSARY_MATCH') {
    const glRows = db
      .prepare(
        `SELECT * FROM challenges_bank
         WHERE challenge_type IN ('TERM_MATCH', 'CONCEPT_GAP_FILL')
         ORDER BY id ASC LIMIT 5`,
      )
      .all() as unknown as ChallengeBankRow[];
    challenges = glRows.map(mapChallengeRow);
  } else if (req.sessionType === 'UNIT_REWIND') {
    const rewindRows = db
      .prepare(
        `SELECT cb.* FROM challenges_bank cb
         JOIN curriculum_nodes cn ON cn.id = cb.node_id
         LEFT JOIN user_node_progress unp ON unp.node_id = cn.id AND unp.user_id = ?
         WHERE cn.course_id = ? AND (unp.state IN ('passed', 'legendary', 'active') OR cn.unit_index = 1)
         ORDER BY cn.unit_index DESC, cb.id ASC LIMIT 6`,
      )
      .all(userId, req.courseId) as unknown as ChallengeBankRow[];
    challenges = rewindRows.map(mapChallengeRow);
  } else {
    // TARGET_PRACTICE or EARNBACK
    const targetRows = db
      .prepare(
        `SELECT cb.* FROM challenges_bank cb
         JOIN curriculum_nodes cn ON cn.id = cb.node_id
         WHERE cn.course_id = ?
         ORDER BY cn.unit_index ASC, cb.id ASC LIMIT 5`,
      )
      .all(req.courseId) as unknown as ChallengeBankRow[];
    challenges = targetRows.map(mapChallengeRow);
  }

  const xpPromised = getBaseXpForSession({
    sessionType: req.sessionType,
    nodePreviousState: nodeRow?.state ?? null,
    isGlossaryRepeatToday:
      req.sessionType === 'GLOSSARY_MATCH'
        ? isGlossaryRepeatToday(db, userId, user.timezoneOffset, nowMs)
        : false,
  });

  const sessionId = `sess_${crypto.randomUUID()}`;
  const nowIso = new Date(nowMs).toISOString();

  db.prepare(
    `INSERT INTO lesson_sessions (
       id, user_id, course_id, node_id, session_type, hearts_type, hearts_left,
       status, xp_promised, xp_gain, max_in_lesson_streak, challenges_snapshot_json,
       results_json, started_at, completed_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, 'started', ?, 0, 0, ?, NULL, ?, NULL)`,
  ).run(
    sessionId,
    userId,
    req.courseId,
    nodeRow?.id ?? null,
    req.sessionType,
    heartsCfg.heartsType,
    heartsCfg.heartsLeft,
    xpPromised,
    JSON.stringify(challenges),
    nowIso,
  );

  const clientChallenges = req.blindMode ? challenges.map(stripAnswerKeyForClient) : challenges;

  return {
    session: {
      id: sessionId,
      courseId: req.courseId,
      nodeId: nodeRow?.id ?? null,
      sessionType: req.sessionType,
      heartsType: heartsCfg.heartsType,
      heartsLeft: heartsCfg.heartsLeft,
      xpPromised,
      challenges: clientChallenges,
    },
  };
}

export function completeSession(
  db: DatabaseSync,
  userId: string,
  sessionId: string,
  req: CompleteSessionRequest,
  nowMs: number = Date.now(),
): CompleteSessionResponse {
  const sessRow = db
    .prepare(`SELECT * FROM lesson_sessions WHERE id = ?`)
    .get(sessionId) as
    | {
        id: string;
        user_id: string;
        course_id: string;
        node_id: string | null;
        session_type: SessionType;
        hearts_type: 'sessionHearts' | 'userHearts' | 'unlimitedHearts';
        hearts_left: number;
        status: string;
        challenges_snapshot_json: string;
      }
    | undefined;

  if (!sessRow) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Sessão não encontrada.');
  }
  if (sessRow.user_id !== userId) {
    throw new HttpError(403, 'FORBIDDEN', 'Sessão pertence a outro usuário.');
  }
  if (sessRow.status !== 'started') {
    throw new HttpError(409, 'SESSION_ALREADY_FINALIZED', 'Sessão já finalizada.');
  }

  const userRow = syncUserHeartsAndSubscription(db, userId, nowMs);
  const user = mapUserRow(userRow);
  const snapshot = JSON.parse(sessRow.challenges_snapshot_json) as ChallengeDefinition[];
  const nowIso = req.completedAt ?? new Date(nowMs).toISOString();

  let nodePreviousState: NodeState | null = null;
  if (sessRow.node_id) {
    const prog = db
      .prepare(`SELECT state FROM user_node_progress WHERE user_id = ? AND node_id = ?`)
      .get(userId, sessRow.node_id) as { state: NodeState } | undefined;
    nodePreviousState = prog?.state ?? null;
  }

  const failed = Boolean(req.failed) || (sessRow.hearts_type === 'sessionHearts' && sessRow.hearts_left <= 0);
  const completedWithHeartsRemaining = !req.endedEarly && !failed;
  const activeBoostIso = getActiveBoostExpiresAt(db, userId, nowMs);
  const boostExpiresAtMs = activeBoostIso ? Date.parse(activeBoostIso) : null;

  const xpCalc = calculateSessionXp({
    sessionType: sessRow.session_type,
    nodePreviousState,
    isGlossaryRepeatToday:
      sessRow.session_type === 'GLOSSARY_MATCH'
        ? isGlossaryRepeatToday(db, userId, user.timezoneOffset, nowMs)
        : false,
    failed,
    maxInLessonStreak: req.maxInLessonStreak,
    challengeCount: Math.max(1, snapshot.length),
    completedWithHeartsRemaining,
    enableBonusPoints: true,
    boostExpiresAtMs,
    nowMs,
  });

  const finalStatus = failed ? 'failed' : req.endedEarly ? 'aborted' : 'completed';

  // Authoritative server-side re-grading: when submission payload is provided,
  // recompute correctness/score from the stored server snapshot so clients cannot forge results.
  const challengeById = new Map(snapshot.map((c) => [c.id, c]));
  let serverGradedCount = 0;
  const authoritativeResults: ChallengeAttemptResult[] = req.results.map((res) => {
    const serverChallenge = challengeById.get(res.challengeId);
    if (serverChallenge && res.submission) {
      const graded = gradeChallenge(serverChallenge, res.submission);
      serverGradedCount += 1;
      return {
        ...res,
        challengeType: serverChallenge.challengeType,
        correct: graded.correct,
        score: graded.score,
      };
    }
    return res;
  });

  const verificationMode: CompleteSessionResponse['verificationMode'] =
    authoritativeResults.length > 0 && serverGradedCount === authoritativeResults.length
      ? 'server_graded'
      : serverGradedCount > 0
        ? 'mixed'
        : 'offline_unverified';

  // SEC-06: Recompute maxInLessonStreak server-side from authoritativeResults
  let runningStreak = 0;
  let authoritativeMaxStreak = 0;
  for (const r of authoritativeResults) {
    if (r.correct) {
      runningStreak += 1;
      if (runningStreak > authoritativeMaxStreak) {
        authoritativeMaxStreak = runningStreak;
      }
    } else {
      runningStreak = 0;
    }
  }

  const finalXpCalc = calculateSessionXp({
    sessionType: sessRow.session_type,
    nodePreviousState,
    isGlossaryRepeatToday:
      sessRow.session_type === 'GLOSSARY_MATCH'
        ? isGlossaryRepeatToday(db, userId, user.timezoneOffset, nowMs)
        : false,
    failed,
    maxInLessonStreak: authoritativeMaxStreak,
    challengeCount: Math.max(1, snapshot.length),
    completedWithHeartsRemaining,
    enableBonusPoints: true,
    boostExpiresAtMs,
    nowMs,
  });

  db.prepare(
    `UPDATE lesson_sessions
     SET status = ?, xp_gain = ?, max_in_lesson_streak = ?, results_json = ?, completed_at = ?
     WHERE id = ?`,
  ).run(
    finalStatus,
    finalXpCalc.totalXp,
    authoritativeMaxStreak,
    JSON.stringify(authoritativeResults),
    nowIso,
    sessionId,
  );

  // Record mistakes and SM-2 resolutions
  const mistakeExpiresIso = computeMistakeExpiresAt(nowMs);
  const challengeNodeLookup = new Map(snapshot.map((c) => [c.id, c.nodeId]));
  let resolvedInSession = 0;
  let primarySourcesCompleted = 0;
  let anachronismsDetected = 0;
  let historiographyCompared = 0;
  let perfectExercises = 0;

  for (const res of authoritativeResults) {
    const cNodeId = challengeNodeLookup.get(res.challengeId) ?? sessRow.node_id;
    if (res.correct) {
      perfectExercises += 1;
      if (res.challengeType === 'PRIMARY_SOURCE_ANALYSIS') primarySourcesCompleted += 1;
      if (res.challengeType === 'ANACHRONISM_DETECTOR') anachronismsDetected += 1;
      if (res.challengeType === 'HISTORIOGRAPHY_COMPARE') historiographyCompared += 1;

      if (sessRow.session_type === 'MISTAKES_REVIEW') {
        const existingMistake = db
          .prepare(`SELECT ease_factor, interval_days FROM user_mistakes WHERE user_id = ? AND challenge_id = ?`)
          .get(userId, res.challengeId) as { ease_factor: number; interval_days: number } | undefined;
        if (existingMistake) {
          const sm2 = calculateSm2NextReview({
            easeFactor: existingMistake.ease_factor,
            intervalDays: existingMistake.interval_days,
            quality: 5,
            nowMs,
          });
          db.prepare(
            `UPDATE user_mistakes SET resolved = 1, ease_factor = ?, interval_days = ?, next_review_at = ?, updated_at = ?
             WHERE user_id = ? AND challenge_id = ?`,
          ).run(sm2.easeFactor, sm2.intervalDays, sm2.nextReviewAt, nowIso, userId, res.challengeId);
          resolvedInSession += 1;
        }
      }
    } else if (cNodeId) {
      const existing = db
        .prepare(`SELECT wrong_count, ease_factor, interval_days FROM user_mistakes WHERE user_id = ? AND challenge_id = ?`)
        .get(userId, res.challengeId) as
        | { wrong_count: number; ease_factor: number; interval_days: number }
        | undefined;
      if (existing) {
        const sm2 = calculateSm2NextReview({
          easeFactor: existing.ease_factor,
          intervalDays: existing.interval_days,
          quality: 2,
          nowMs,
        });
        db.prepare(
          `UPDATE user_mistakes
           SET wrong_count = wrong_count + 1, ease_factor = ?, interval_days = ?, next_review_at = ?,
               resolved = 0, updated_at = ?, expires_at = ?
           WHERE user_id = ? AND challenge_id = ?`,
        ).run(sm2.easeFactor, sm2.intervalDays, sm2.nextReviewAt, nowIso, mistakeExpiresIso, userId, res.challengeId);
      } else {
        const sm2 = calculateSm2NextReview({ easeFactor: 2.5, intervalDays: 1, quality: 2, nowMs });
        db.prepare(
          `INSERT INTO user_mistakes
           (user_id, challenge_id, node_id, wrong_count, ease_factor, interval_days, next_review_at, resolved, updated_at, expires_at)
           VALUES (?, ?, ?, 1, ?, ?, ?, 0, ?, ?)`,
        ).run(userId, res.challengeId, cNodeId, sm2.easeFactor, sm2.intervalDays, sm2.nextReviewAt, nowIso, mistakeExpiresIso);
      }
    }
  }

  let unlockedNodeIds: string[] = [];
  let rewardsSmt = 0;

  if (finalStatus === 'completed') {
    const totalCount = Math.max(1, authoritativeResults.length);
    const correctCount = authoritativeResults.filter((r) => r.correct).length;
    const accuracy = correctCount / totalCount;

    const pathAdvance = advancePathOnSessionComplete(
      db,
      userId,
      sessRow.course_id,
      sessRow.node_id,
      sessRow.session_type,
      accuracy,
      nowIso,
    );
    unlockedNodeIds = pathAdvance.unlockedNodeIds;
    rewardsSmt += pathAdvance.chestSmtGranted;

    // EARNBACK restores +1 heart up to maxHearts
    let earnbackHeartDelta = 0;
    if (sessRow.session_type === 'EARNBACK' && userRow.hearts < userRow.max_hearts) {
      earnbackHeartDelta = 1;
    }

    db.prepare(
      `UPDATE users SET
         total_xp = total_xp + ?,
         session_count = session_count + 1,
         gems_smt = gems_smt + ?,
         hearts = MIN(max_hearts, hearts + ?),
         next_heart_refill_at = CASE WHEN hearts + ? >= max_hearts THEN NULL ELSE next_heart_refill_at END
       WHERE id = ?`,
    ).run(finalXpCalc.totalXp, pathAdvance.chestSmtGranted, earnbackHeartDelta, earnbackHeartDelta, userId);

    const streakRes = applySessionStreakAndXp(db, userId, finalXpCalc.totalXp, nowMs);
    rewardsSmt += streakRes.dailyGoalRewardSmt;

    // Update quests
    const questRes = applyQuestProgressBatch(
      db,
      userId,
      {
        metricUpdates: [
          { metricKey: 'xp_earned', delta: finalXpCalc.totalXp },
          { metricKey: 'sessions_completed', delta: 1 },
          { metricKey: 'perfect_exercises', delta: perfectExercises },
        ],
      },
      nowMs,
    );
    rewardsSmt += questRes.rewardsGranted.smt;

    // Update league XP (SEC-06: when strict competitive mode is on, require server_graded)
    const strictCompetitive = process.env.STRICT_COMPETITIVE_GRADING === '1';
    if (!strictCompetitive || verificationMode === 'server_graded') {
      addUserLeagueXp(db, userId, finalXpCalc.totalXp, nowMs);
    }

    // Update 13 achievements
    const passedNodesCount = (
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM user_node_progress WHERE user_id = ? AND state IN ('passed', 'legendary')`)
        .get(userId) as { cnt: number }
    ).cnt;
    const legendaryCount = (
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM user_node_progress WHERE user_id = ? AND state = 'legendary'`)
        .get(userId) as { cnt: number }
    ).cnt;

    const refreshedUser = getUserRowOrThrow(db, userId);
    const isPerfectSession = authoritativeResults.length > 0 && authoritativeResults.every((r) => r.correct);

    const achRes = updateAchievementsMetrics(
      db,
      userId,
      {
        primary_sources_completed: primarySourcesCompleted,
        anachronisms_detected: anachronismsDetected,
        historiography_compared: historiographyCompared,
        gems_earned_total: rewardsSmt,
        glossary_sessions: sessRow.session_type === 'GLOSSARY_MATCH' ? 1 : 0,
        mistakes_resolved: resolvedInSession,
        perfect_sessions: isPerfectSession ? 1 : 0,
      },
      {
        streak_days: refreshedUser.current_streak,
        total_xp: refreshedUser.total_xp,
        nodes_passed: passedNodesCount,
        legendary_nodes: legendaryCount,
      },
      nowMs,
    );
    rewardsSmt += achRes.rewardSmt;

    const finalUser = mapUserRow(syncUserHeartsAndSubscription(db, userId, nowMs));
    return {
      session: {
        id: sessionId,
        status: finalStatus,
        xpGain: finalXpCalc.totalXp,
        completedAt: nowIso,
      },
      xpGain: finalXpCalc.totalXp,
      baseXp: finalXpCalc.baseXp,
      bonusXp: finalXpCalc.bonusXp,
      boostApplied: finalXpCalc.boostApplied,
      streakData: streakRes.streakData,
      heartsState: buildHeartsState(finalUser, nowMs),
      unlockedNodeIds,
      questUpdates: [...questRes.quests.daily, questRes.quests.monthly, questRes.quests.friendsWeekly],
      unlockedAchievements: achRes.unlockedAchievements,
      rewardsSmt,
      verificationMode,
    };
  }

  // Aborted or failed session (0 XP)
  const currentUser = mapUserRow(syncUserHeartsAndSubscription(db, userId, nowMs));
  const questsNow = applyQuestProgressBatch(db, userId, { metricUpdates: [] }, nowMs).quests;
  return {
    session: {
      id: sessionId,
      status: finalStatus,
      xpGain: 0,
      completedAt: nowIso,
    },
    xpGain: 0,
    baseXp: 0,
    bonusXp: 0,
    boostApplied: false,
    streakData: applySessionStreakAndXp(db, userId, 0, nowMs).streakData,
    heartsState: buildHeartsState(currentUser, nowMs),
    unlockedNodeIds: [],
    questUpdates: [...questsNow.daily, questsNow.monthly, questsNow.friendsWeekly],
    unlockedAchievements: [],
    rewardsSmt: 0,
    verificationMode,
  };
}

export function getUserMistakes(
  db: DatabaseSync,
  userId: string,
  limitParam: number = MISTAKE_REVIEW_LIMIT_DEFAULT,
  nowMs: number = Date.now(),
): { mistakes: UserMistakeRecord[]; totalOpen: number } {
  getUserRowOrThrow(db, userId);
  const nowIso = new Date(nowMs).toISOString();
  const safeLimit = Math.max(1, Math.min(MISTAKE_REVIEW_LIMIT_MAX, limitParam));

  const totalOpen = (
    db
      .prepare(`SELECT COUNT(*) AS cnt FROM user_mistakes WHERE user_id = ? AND resolved = 0 AND expires_at > ?`)
      .get(userId, nowIso) as { cnt: number }
  ).cnt;

  const rows = db
    .prepare(
      `SELECT um.*, cb.id AS cb_id, cb.node_id AS cb_node_id, cb.challenge_type, cb.min_stage,
              cb.controversy_depth, cb.bncc_code, cb.claim_id, cb.source_id,
              cb.abstract_only, cb.single_source, cb.prompt, cb.payload_json, cb.explanation_json
       FROM user_mistakes um
       JOIN challenges_bank cb ON cb.id = um.challenge_id
       WHERE um.user_id = ? AND um.resolved = 0 AND um.expires_at > ?
       ORDER BY um.next_review_at ASC, um.wrong_count DESC
       LIMIT ?`,
    )
    .all(userId, nowIso, safeLimit) as Array<{
    id: number;
    challenge_id: string;
    node_id: string;
    wrong_count: number;
    ease_factor: number;
    interval_days: number;
    next_review_at: string;
    resolved: number;
    updated_at: string;
    expires_at: string;
    cb_id: string;
    cb_node_id: string;
    challenge_type: ChallengeDefinition['challengeType'];
    min_stage: 'EF2' | 'EM';
    controversy_depth: 'introductory' | 'critical';
    bncc_code: string;
    claim_id: string;
    source_id: string | null;
    abstract_only: number;
    single_source: number;
    prompt: string;
    payload_json: string;
    explanation_json: string;
  }>;

  const mistakes: UserMistakeRecord[] = rows.map((r) => ({
    id: r.id,
    challengeId: r.challenge_id,
    nodeId: r.node_id,
    wrongCount: r.wrong_count,
    easeFactor: r.ease_factor,
    intervalDays: r.interval_days,
    nextReviewAt: r.next_review_at,
    resolved: r.resolved === 1,
    updatedAt: r.updated_at,
    expiresAt: r.expires_at,
    challenge: mapChallengeRow({
      id: r.cb_id,
      node_id: r.cb_node_id,
      challenge_type: r.challenge_type,
      min_stage: r.min_stage,
      controversy_depth: r.controversy_depth,
      bncc_code: r.bncc_code,
      claim_id: r.claim_id,
      source_id: r.source_id,
      abstract_only: r.abstract_only,
      single_source: r.single_source,
      prompt: r.prompt,
      payload_json: r.payload_json,
      explanation_json: r.explanation_json,
    }),
  }));

  return { mistakes, totalOpen };
}

export function resolveUserMistakes(
  db: DatabaseSync,
  userId: string,
  challengeIds: string[],
  nowMs: number = Date.now(),
): { resolvedCount: number; remainingCount: number } {
  getUserRowOrThrow(db, userId);
  const nowIso = new Date(nowMs).toISOString();
  let resolvedCount = 0;

  for (const cid of challengeIds) {
    const existing = db
      .prepare(`SELECT ease_factor, interval_days, resolved FROM user_mistakes WHERE user_id = ? AND challenge_id = ?`)
      .get(userId, cid) as { ease_factor: number; interval_days: number; resolved: number } | undefined;
    if (existing && existing.resolved === 0) {
      const sm2 = calculateSm2NextReview({
        easeFactor: existing.ease_factor,
        intervalDays: existing.interval_days,
        quality: 5,
        nowMs,
      });
      db.prepare(
        `UPDATE user_mistakes SET resolved = 1, ease_factor = ?, interval_days = ?, next_review_at = ?, updated_at = ?
         WHERE user_id = ? AND challenge_id = ?`,
      ).run(sm2.easeFactor, sm2.intervalDays, sm2.nextReviewAt, nowIso, userId, cid);
      resolvedCount += 1;
    }
  }

  if (resolvedCount > 0) {
    updateAchievementsMetrics(db, userId, { mistakes_resolved: resolvedCount }, {}, nowMs);
  }

  const remainingCount = (
    db
      .prepare(`SELECT COUNT(*) AS cnt FROM user_mistakes WHERE user_id = ? AND resolved = 0 AND expires_at > ?`)
      .get(userId, nowIso) as { cnt: number }
  ).cnt;

  return { resolvedCount, remainingCount };
}
