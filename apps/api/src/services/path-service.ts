import type { DatabaseSync } from 'node:sqlite';
import {
  CEARA_PILOT_COURSE,
  type ChallengeDefinition,
  type CourseMetadata,
  type CoursePathResponse,
  type CourseSummary,
  type JumpUnitResponse,
  type NodeState,
  type NodeType,
  type PathNodeWithProgress,
  type PrefetchedSessionPayload,
  type SectionCode,
  type SessionType,
  type StageId,
} from '@ape-acu/shared';
import { HttpError } from './errors.ts';
import { getUserRowOrThrow } from './user-mapper.ts';

interface CourseRow {
  id: string;
  title: string;
  subtitle: string;
  stage_id: StageId;
  axis_id: CourseSummary['axisId'];
  is_pilot: number;
  metadata_json: string;
}

interface NodeProgressRow {
  id: string;
  course_id: string;
  section_code: SectionCode;
  section_order: number;
  unit_index: number;
  unit_title: string;
  level_index: number;
  node_type: NodeType;
  title: string;
  total_sessions: number;
  bncc_codes_json: string;
  claim_ids_json: string;
  source_ids_json: string;
  fixed_xp_award: number | null;
  chest_smt_reward: number | null;
  state: NodeState | null;
  finished_sessions: number | null;
  crowns: number | null;
  strength: number | null;
  last_practiced_at: string | null;
}

export interface ChallengeBankRow {
  id: string;
  node_id: string;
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
}

export function mapChallengeRow(row: ChallengeBankRow): ChallengeDefinition {
  return {
    id: row.id,
    nodeId: row.node_id,
    challengeType: row.challenge_type,
    minStage: row.min_stage,
    controversyDepth: row.controversy_depth,
    bnccCode: row.bncc_code,
    claimId: row.claim_id,
    sourceId: row.source_id,
    abstractOnly: row.abstract_only === 1,
    singleSource: row.single_source === 1,
    prompt: row.prompt,
    payload: JSON.parse(row.payload_json),
    explanation: JSON.parse(row.explanation_json),
    indicatorType: 'NORMAL',
  } as ChallengeDefinition;
}

export function listCourses(db: DatabaseSync, stageFilter?: string): CourseSummary[] {
  const rows = (
    stageFilter
      ? db.prepare(`SELECT * FROM curriculum_courses WHERE stage_id = ? OR is_pilot = 1 ORDER BY is_pilot DESC, id ASC`).all(stageFilter)
      : db.prepare(`SELECT * FROM curriculum_courses ORDER BY is_pilot DESC, id ASC`).all()
  ) as unknown as CourseRow[];

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    subtitle: r.subtitle,
    stageId: r.stage_id,
    axisId: r.axis_id,
    isPilot: r.is_pilot === 1,
    metadata: JSON.parse(r.metadata_json) as CourseMetadata,
  }));
}

export function selectChallengesForNode(
  db: DatabaseSync,
  nodeId: string,
  unitIndex: number,
  nodeType: NodeType,
  stagePreference: StageId,
  ef2FilterEnabled: boolean,
): ChallengeDefinition[] {
  const isEf2 = stagePreference.startsWith('EF2_') && ef2FilterEnabled;

  let rows = db
    .prepare(`SELECT * FROM challenges_bank WHERE node_id = ? ORDER BY id ASC`)
    .all(nodeId) as unknown as ChallengeBankRow[];

  if (nodeType === 'unit_review' || nodeType === 'unit_test' || rows.length < 3) {
    const unitRows = db
      .prepare(
        `SELECT cb.* FROM challenges_bank cb
         JOIN curriculum_nodes cn ON cn.id = cb.node_id
         WHERE cn.unit_index = ? AND cb.node_id != ?
         ORDER BY cb.id ASC`,
      )
      .all(unitIndex, nodeId) as unknown as ChallengeBankRow[];

    const existingIds = new Set(rows.map((r) => r.id));
    for (const ur of unitRows) {
      if (!existingIds.has(ur.id) && rows.length < (nodeType === 'unit_test' ? 6 : 4)) {
        rows.push(ur);
        existingIds.add(ur.id);
      }
    }
  }

  if (isEf2) {
    const ef2Compatible = rows.filter((r) => r.min_stage === 'EF2');
    if (ef2Compatible.length >= 2) {
      rows = ef2Compatible;
    }
  }

  return rows.map(mapChallengeRow);
}

export function getCoursePath(
  db: DatabaseSync,
  userId: string,
  courseId: string,
  prefetchAhead: number = 8,
): CoursePathResponse {
  const courseRow = db
    .prepare(`SELECT * FROM curriculum_courses WHERE id = ?`)
    .get(courseId) as CourseRow | undefined;

  if (!courseRow) {
    throw new HttpError(404, 'COURSE_NOT_FOUND', 'Curso não encontrado.');
  }

  const user = getUserRowOrThrow(db, userId);
  const ef2FlagRow = db
    .prepare(`SELECT enabled, default_condition FROM feature_flags_and_experiments WHERE key = 'ef2_controversy_filter'`)
    .get() as { enabled: number; default_condition: string } | undefined;
  const ef2FilterEnabled = ef2FlagRow ? ef2FlagRow.enabled === 1 && ef2FlagRow.default_condition !== 'disabled' : true;

  const limitFlagRow = db
    .prepare(`SELECT default_condition FROM feature_flags_and_experiments WHERE key = 'offline_prefetch_limit'`)
    .get() as { default_condition: string } | undefined;
  const maxPrefetchLimit = Math.max(1, Math.min(Number(limitFlagRow?.default_condition ?? 8) || 8, prefetchAhead));

  const nodeRows = db
    .prepare(
      `SELECT cn.*, unp.state, unp.finished_sessions, unp.crowns, unp.strength, unp.last_practiced_at
       FROM curriculum_nodes cn
       LEFT JOIN user_node_progress unp ON unp.node_id = cn.id AND unp.user_id = ?
       WHERE cn.course_id = ?
       ORDER BY cn.section_order ASC, cn.unit_index ASC, cn.level_index ASC`,
    )
    .all(userId, courseId) as unknown as NodeProgressRow[];

  const pilotNodesById = new Map(CEARA_PILOT_COURSE.nodes.map((n) => [n.id, n]));

  const nodes: PathNodeWithProgress[] = nodeRows.map((r, idx) => {
    const meta = pilotNodesById.get(r.id);
    const fallbackState: NodeState =
      idx === 0 ? 'active' : r.node_type === 'unit_test' ? 'unit_test' : 'locked';

    return {
      id: r.id,
      courseId: r.course_id,
      sectionCode: r.section_code,
      sectionOrder: r.section_order,
      unitIndex: r.unit_index,
      unitTitle: r.unit_title,
      levelIndex: r.level_index,
      nodeType: r.node_type,
      title: r.title,
      subtitle: meta?.subtitle ?? '',
      totalSessions: r.total_sessions,
      bnccCodes: JSON.parse(r.bncc_codes_json) as string[],
      claimIds: JSON.parse(r.claim_ids_json) as string[],
      sourceIds: JSON.parse(r.source_ids_json) as string[],
      fixedXpAward: r.fixed_xp_award ?? undefined,
      chestSmtReward: r.chest_smt_reward ?? 0,
      jandaiaIntro: meta?.jandaiaIntro,
      examTags: meta?.examTags,
      icebergPortal: meta?.icebergPortal,
      isCapstoneDossier: meta?.isCapstoneDossier,
      state: r.state ?? fallbackState,
      finishedSessions: r.finished_sessions ?? 0,
      crowns: r.crowns ?? 0,
      strength: r.strength ?? 0,
      lastPracticedAt: r.last_practiced_at ?? null,
    };
  });

  // Prefetch up to N levels ahead (PRM-051: stops before the 2nd chest ahead)
  const firstActiveIdx = Math.max(
    0,
    nodes.findIndex((n) => n.state === 'active'),
  );
  const prefetchedSessions: PrefetchedSessionPayload[] = [];
  let chestCountSeen = 0;

  for (let i = firstActiveIdx; i < nodes.length && prefetchedSessions.length < maxPrefetchLimit; i++) {
    const node = nodes[i]!;
    if (node.nodeType === 'chest') {
      chestCountSeen += 1;
      if (chestCountSeen >= 2) {
        break;
      }
      continue;
    }

    const sessionType: SessionType =
      node.nodeType === 'unit_review'
        ? 'UNIT_REVIEW'
        : node.nodeType === 'unit_test'
          ? 'UNIT_TEST'
          : 'LESSON';

    const challenges = selectChallengesForNode(
      db,
      node.id,
      node.unitIndex,
      node.nodeType,
      user.stage_preference,
      ef2FilterEnabled,
    );

    prefetchedSessions.push({
      nodeId: node.id,
      sessionType,
      challenges,
    });
  }

  const course: CourseSummary = {
    id: courseRow.id,
    title: courseRow.title,
    subtitle: courseRow.subtitle,
    stageId: courseRow.stage_id,
    axisId: courseRow.axis_id,
    isPilot: courseRow.is_pilot === 1,
    metadata: JSON.parse(courseRow.metadata_json) as CourseMetadata,
  };

  return {
    course,
    sections: courseId === CEARA_PILOT_COURSE.course.id ? CEARA_PILOT_COURSE.sections : [],
    nodes,
    prefetchedSessions,
  };
}

/**
 * Updates node progression on session completion and returns newly unlocked node IDs and chest SMT reward.
 */
export function advancePathOnSessionComplete(
  db: DatabaseSync,
  userId: string,
  courseId: string,
  nodeId: string | null,
  sessionType: SessionType,
  accuracy: number,
  nowIso: string,
): { unlockedNodeIds: string[]; chestSmtGranted: number } {
  const unlockedNodeIds: string[] = [];
  let chestSmtGranted = 0;

  const orderedNodes = db
    .prepare(
      `SELECT cn.id, cn.unit_index, cn.node_type, cn.total_sessions, cn.chest_smt_reward,
              unp.state, unp.finished_sessions, unp.crowns
       FROM curriculum_nodes cn
       LEFT JOIN user_node_progress unp ON unp.node_id = cn.id AND unp.user_id = ?
       WHERE cn.course_id = ?
       ORDER BY cn.section_order ASC, cn.unit_index ASC, cn.level_index ASC`,
    )
    .all(userId, courseId) as Array<{
    id: string;
    unit_index: number;
    node_type: NodeType;
    total_sessions: number;
    chest_smt_reward: number;
    state: NodeState | null;
    finished_sessions: number | null;
    crowns: number | null;
  }>;

  const setNodeProgress = db.prepare(
    `INSERT INTO user_node_progress (user_id, node_id, state, finished_sessions, crowns, strength, last_practiced_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, node_id) DO UPDATE SET
       state = excluded.state,
       finished_sessions = excluded.finished_sessions,
       crowns = excluded.crowns,
       strength = excluded.strength,
       last_practiced_at = excluded.last_practiced_at`,
  );

  // Placement test jump logic (Units 1..3)
  if (sessionType === 'PLACEMENT') {
    const unitsToPass = accuracy >= 0.85 ? 2 : accuracy >= 0.6 ? 1 : 0;
    for (const n of orderedNodes) {
      if (n.unit_index <= unitsToPass) {
        if (n.state !== 'passed' && n.state !== 'legendary') {
          setNodeProgress.run(userId, n.id, 'passed', n.total_sessions, 1, 1.0, nowIso);
          unlockedNodeIds.push(n.id);
        }
      } else if (n.unit_index === unitsToPass + 1 && n.state === 'locked') {
        setNodeProgress.run(userId, n.id, 'active', 0, 0, 0.0, null);
        unlockedNodeIds.push(n.id);
        break;
      }
    }
    return { unlockedNodeIds, chestSmtGranted };
  }

  if (!nodeId) {
    return { unlockedNodeIds, chestSmtGranted };
  }

  const idx = orderedNodes.findIndex((n) => n.id === nodeId);
  if (idx === -1) {
    return { unlockedNodeIds, chestSmtGranted };
  }

  const node = orderedNodes[idx]!;
  const prevState = node.state ?? 'active';
  const prevFinished = node.finished_sessions ?? 0;
  const prevCrowns = node.crowns ?? 0;

  if (sessionType === 'LEGENDARY') {
    setNodeProgress.run(
      userId,
      node.id,
      'legendary',
      Math.max(prevFinished, node.total_sessions),
      Math.max(prevCrowns, 2),
      1.0,
      nowIso,
    );
  } else if (sessionType === 'UNIT_TEST') {
    // Pass all prior nodes in the same unit, mark unit_test passed, unlock next unit's first node
    for (let i = 0; i <= idx; i++) {
      const n = orderedNodes[i]!;
      if (n.unit_index === node.unit_index && n.state !== 'passed' && n.state !== 'legendary') {
        setNodeProgress.run(userId, n.id, 'passed', n.total_sessions, Math.max(n.crowns ?? 0, 1), 1.0, nowIso);
        unlockedNodeIds.push(n.id);
      }
    }
    const nextNode = orderedNodes[idx + 1];
    if (nextNode && nextNode.state === 'locked') {
      setNodeProgress.run(userId, nextNode.id, 'active', 0, 0, 0.0, null);
      unlockedNodeIds.push(nextNode.id);
    }
  } else {
    const nextFinished = prevFinished + 1;
    const completedNode = nextFinished >= node.total_sessions || node.node_type === 'chest' || node.node_type === 'unit_review';
    const nextState: NodeState =
      prevState === 'legendary'
        ? 'legendary'
        : completedNode
          ? 'passed'
          : 'active';

    if (node.node_type === 'chest' && prevState !== 'passed') {
      chestSmtGranted = node.chest_smt_reward || 30;
    }

    setNodeProgress.run(
      userId,
      node.id,
      nextState,
      nextFinished,
      completedNode ? Math.max(prevCrowns, 1) : prevCrowns,
      Math.min(1.0, Number((nextFinished / Math.max(1, node.total_sessions)).toFixed(2))),
      nowIso,
    );

    if (completedNode) {
      // Unlock next node(s); if next is unit_test, also keep it available
      const nextNode = orderedNodes[idx + 1];
      if (nextNode && (nextNode.state === 'locked' || nextNode.state === 'unit_test')) {
        const unlockState: NodeState = nextNode.node_type === 'unit_test' ? 'unit_test' : 'active';
        setNodeProgress.run(userId, nextNode.id, unlockState, nextNode.finished_sessions ?? 0, nextNode.crowns ?? 0, 0.0, null);
        unlockedNodeIds.push(nextNode.id);

        // If nextNode is a unit_test, allow advancing past unit_review to next unit's first node too?
        // Actually unit_test IS unlocked right after unit_review, and passing unit_test unlocks next unit!
      }
    }
  }

  return { unlockedNodeIds, chestSmtGranted };
}

/**
 * Voluntary jump ("Jump to section"): unlocks the first node of target unitIndex
 * without erasing or faking mastery of prior pending units.
 */
export function jumpToUnit(
  db: DatabaseSync,
  userId: string,
  courseId: string,
  unitIndex: number,
): JumpUnitResponse {
  getUserRowOrThrow(db, userId);

  const unitNodes = db
    .prepare(
      `SELECT id, node_type, unit_index FROM curriculum_nodes
       WHERE course_id = ? AND unit_index = ?
       ORDER BY section_order ASC, level_index ASC`,
    )
    .all(courseId, unitIndex) as Array<{ id: string; node_type: NodeType; unit_index: number }>;

  if (unitNodes.length === 0) {
    throw new HttpError(404, 'UNIT_NOT_FOUND', `Unidade ${unitIndex} não encontrada neste curso.`);
  }

  const firstNode = unitNodes[0]!;
  const existing = db
    .prepare(`SELECT state FROM user_node_progress WHERE user_id = ? AND node_id = ?`)
    .get(userId, firstNode.id) as { state: NodeState } | undefined;

  if (!existing || existing.state === 'locked') {
    db.prepare(
      `INSERT INTO user_node_progress (user_id, node_id, state, finished_sessions, crowns, strength, last_practiced_at)
       VALUES (?, ?, 'active', 0, 0, 0.0, NULL)
       ON CONFLICT(user_id, node_id) DO UPDATE SET state = 'active'`,
    ).run(userId, firstNode.id);
  }

  const pendingPrerequisitesCount = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM curriculum_nodes cn
         LEFT JOIN user_node_progress unp ON unp.node_id = cn.id AND unp.user_id = ?
         WHERE cn.course_id = ? AND cn.unit_index < ?
           AND (unp.state IS NULL OR unp.state NOT IN ('passed','legendary'))`,
      )
      .get(userId, courseId, unitIndex) as { cnt: number }
  ).cnt;

  return {
    courseId,
    unitIndex,
    unlockedNodeId: firstNode.id,
    pendingPrerequisitesCount,
  };
}
