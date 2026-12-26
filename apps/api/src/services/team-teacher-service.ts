import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  TAXONOMY_MANIFEST,
  type ActivateSchoolMembershipRequest,
  type CreateTeamRequest,
  type JoinTeamRequest,
  type OnhbTeam,
  type OnhbTeamMember,
  type OnhbTeamRole,
  type SchoolMembershipRole,
  type TeacherBnccMetric,
  type TeacherDashboardResponse,
} from '@ape-acu/shared';
import { HttpError } from './errors.ts';
import { getUserRowOrThrow } from './user-mapper.ts';

const MAX_STUDENTS_PER_TEAM = 3;
const MAX_ADVISORS_PER_TEAM = 1;

function getAllowedSchoolCodes(): Set<string> {
  const raw = process.env.APE_ACU_SCHOOL_CODES?.trim() || 'CEARA-ESCOLA-2026,ONHB-CE-2026';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s.length > 0),
  );
}

function hydrateTeam(db: DatabaseSync, teamId: string): OnhbTeam {
  const teamRow = db
    .prepare(`SELECT * FROM onhb_teams WHERE id = ?`)
    .get(teamId) as
    | {
        id: string;
        name: string;
        invite_code: string;
        school_name: string | null;
        created_by_user_id: string;
        collective_target: number;
        created_at: string;
      }
    | undefined;

  if (!teamRow) {
    throw new HttpError(404, 'TEAM_NOT_FOUND', 'Equipe ONHB não encontrada.');
  }

  const memberRows = db
    .prepare(
      `SELECT m.user_id, u.display_name, m.role, m.joined_at
       FROM onhb_team_members m
       JOIN users u ON u.id = m.user_id
       WHERE m.team_id = ?
       ORDER BY m.role DESC, m.joined_at ASC`,
    )
    .all(teamId) as Array<{
    user_id: string;
    display_name: string;
    role: OnhbTeamRole;
    joined_at: string;
  }>;

  const members: OnhbTeamMember[] = memberRows.map((m) => ({
    userId: m.user_id,
    displayName: m.display_name,
    role: m.role,
    joinedAt: m.joined_at,
  }));

  const studentCount = members.filter((m) => m.role === 'student').length;
  const advisorCount = members.filter((m) => m.role === 'advisor').length;

  let collectiveDossiersCompleted = 0;
  if (members.length > 0) {
    const placeholders = members.map(() => '?').join(',');
    const agg = db
      .prepare(
        `SELECT COUNT(DISTINCT dossier_id || ':' || user_id) AS cnt
         FROM research_dossier_submissions
         WHERE passed = 1 AND user_id IN (${placeholders})`,
      )
      .get(...members.map((m) => m.userId)) as { cnt: number };
    collectiveDossiersCompleted = agg.cnt;
  }

  return {
    id: teamRow.id,
    name: teamRow.name,
    inviteCode: teamRow.invite_code,
    schoolName: teamRow.school_name,
    createdByUserId: teamRow.created_by_user_id,
    collectiveTarget: teamRow.collective_target,
    collectiveDossiersCompleted,
    seasonLevel: 1 + Math.floor(collectiveDossiersCompleted / 2),
    studentCount,
    advisorCount,
    members,
    createdAt: teamRow.created_at,
  };
}

export function listMyTeams(db: DatabaseSync, userId: string): OnhbTeam[] {
  getUserRowOrThrow(db, userId);
  const rows = db
    .prepare(
      `SELECT t.id
       FROM onhb_teams t
       JOIN onhb_team_members m ON m.team_id = t.id
       WHERE m.user_id = ?
       ORDER BY t.created_at DESC`,
    )
    .all(userId) as Array<{ id: string }>;
  return rows.map((r) => hydrateTeam(db, r.id));
}

export function createOnhbTeam(
  db: DatabaseSync,
  userId: string,
  req: CreateTeamRequest,
  nowMs: number = Date.now(),
): OnhbTeam {
  getUserRowOrThrow(db, userId);
  const name = String(req.name ?? '').trim();
  if (name.length < 3) {
    throw new HttpError(400, 'INVALID_TEAM_NAME', 'Informe um nome de equipe com ao menos 3 caracteres.');
  }
  const role: OnhbTeamRole = req.role === 'advisor' ? 'advisor' : 'student';
  const schoolName = req.schoolName?.trim() || null;
  const collectiveTarget = Math.max(2, Math.min(20, Math.trunc(req.collectiveTarget ?? 6)));

  const id = `team_${crypto.randomUUID()}`;
  const inviteCode = `ONHB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const nowIso = new Date(nowMs).toISOString();

  db.prepare(
    `INSERT INTO onhb_teams (id, name, invite_code, school_name, created_by_user_id, collective_target, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, name, inviteCode, schoolName, userId, collectiveTarget, nowIso);

  db.prepare(
    `INSERT INTO onhb_team_members (team_id, user_id, role, joined_at)
     VALUES (?, ?, ?, ?)`,
  ).run(id, userId, role, nowIso);

  return hydrateTeam(db, id);
}

export function joinOnhbTeam(
  db: DatabaseSync,
  userId: string,
  req: JoinTeamRequest,
  nowMs: number = Date.now(),
): OnhbTeam {
  getUserRowOrThrow(db, userId);
  const code = String(req.inviteCode ?? '').trim().toUpperCase();
  const role: OnhbTeamRole = req.role === 'advisor' ? 'advisor' : 'student';

  const teamRow = db
    .prepare(`SELECT id FROM onhb_teams WHERE UPPER(invite_code) = ?`)
    .get(code) as { id: string } | undefined;

  if (!teamRow) {
    throw new HttpError(404, 'TEAM_NOT_FOUND', 'Código de convite de equipe não encontrado.');
  }

  const alreadyMember = db
    .prepare(`SELECT role FROM onhb_team_members WHERE team_id = ? AND user_id = ?`)
    .get(teamRow.id, userId) as { role: OnhbTeamRole } | undefined;

  if (alreadyMember) {
    return hydrateTeam(db, teamRow.id);
  }

  const counts = db
    .prepare(
      `SELECT
         SUM(CASE WHEN role = 'student' THEN 1 ELSE 0 END) AS students,
         SUM(CASE WHEN role = 'advisor' THEN 1 ELSE 0 END) AS advisors
       FROM onhb_team_members
       WHERE team_id = ?`,
    )
    .get(teamRow.id) as { students: number | null; advisors: number | null };

  const studentCount = counts.students ?? 0;
  const advisorCount = counts.advisors ?? 0;

  if (role === 'student' && studentCount >= MAX_STUDENTS_PER_TEAM) {
    throw new HttpError(
      409,
      'TEAM_ROLE_FULL',
      `A equipe já atingiu o limite ONHB de ${MAX_STUDENTS_PER_TEAM} estudantes.`,
    );
  }
  if (role === 'advisor' && advisorCount >= MAX_ADVISORS_PER_TEAM) {
    throw new HttpError(
      409,
      'TEAM_ROLE_FULL',
      `A equipe já possui ${MAX_ADVISORS_PER_TEAM} professor orientador.`,
    );
  }

  db.prepare(
    `INSERT INTO onhb_team_members (team_id, user_id, role, joined_at)
     VALUES (?, ?, ?, ?)`,
  ).run(teamRow.id, userId, role, new Date(nowMs).toISOString());

  return hydrateTeam(db, teamRow.id);
}

export function activateSchoolMembership(
  db: DatabaseSync,
  userId: string,
  req: ActivateSchoolMembershipRequest,
  nowMs: number = Date.now(),
): { schoolCode: string; role: SchoolMembershipRole; verified: true; schoolsMode: true } {
  getUserRowOrThrow(db, userId);
  const schoolCode = String(req.schoolCode ?? '').trim().toUpperCase();
  const role: SchoolMembershipRole =
    req.role === 'teacher' || req.role === 'admin' ? req.role : 'student';

  if (!getAllowedSchoolCodes().has(schoolCode)) {
    throw new HttpError(
      403,
      'INVALID_SCHOOL_CODE',
      'Código institucional inválido ou não autorizado.',
    );
  }

  const nowIso = new Date(nowMs).toISOString();
  db.prepare(
    `INSERT INTO school_memberships (user_id, school_code, role, verified, created_at)
     VALUES (?, ?, ?, 1, ?)
     ON CONFLICT(user_id, school_code) DO UPDATE SET role = excluded.role, verified = 1`,
  ).run(userId, schoolCode, role, nowIso);

  db.prepare(`UPDATE users SET schools_mode = 1 WHERE id = ?`).run(userId);

  return { schoolCode, role, verified: true, schoolsMode: true };
}

export function getTeacherDashboard(
  db: DatabaseSync,
  userId: string,
  nowMs: number = Date.now(),
): TeacherDashboardResponse {
  getUserRowOrThrow(db, userId);

  const membership = db
    .prepare(
      `SELECT school_code, role FROM school_memberships
       WHERE user_id = ? AND verified = 1 AND role IN ('teacher','admin')
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(userId) as { school_code: string; role: SchoolMembershipRole } | undefined;

  if (!membership) {
    throw new HttpError(
      403,
      'TEACHER_ROLE_REQUIRED',
      'Acesso restrito a docentes ou coordenadores com vínculo institucional verificado.',
    );
  }

  const studentRows = db
    .prepare(
      `SELECT user_id FROM school_memberships
       WHERE school_code = ? AND verified = 1 AND role = 'student'`,
    )
    .all(membership.school_code) as Array<{ user_id: string }>;

  const studentIds = studentRows.map((r) => r.user_id);
  const totalStudents = studentIds.length;

  if (totalStudents === 0) {
    return {
      schoolCode: membership.school_code,
      totalStudents: 0,
      activeLast7d: 0,
      bnccCoverage: [],
      researchStats: {
        foundationCompletions: 0,
        dossierSubmissions: 0,
        dossiersPassed: 0,
        averageScore: null,
      },
      teamsCount: 0,
      certificatesIssued: 0,
    };
  }

  const placeholders = studentIds.map(() => '?').join(',');
  const sevenDaysAgoIso = new Date(nowMs - 7 * 86_400_000).toISOString();

  const activeLast7d = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT user_id) AS cnt
         FROM lesson_sessions
         WHERE user_id IN (${placeholders}) AND started_at >= ?`,
      )
      .get(...studentIds, sevenDaysAgoIso) as { cnt: number }
  ).cnt;

  // BNCC aggregation
  const progressRows = db
    .prepare(
      `SELECT unp.user_id, cn.bncc_codes_json
       FROM user_node_progress unp
       JOIN curriculum_nodes cn ON cn.id = unp.node_id
       WHERE unp.user_id IN (${placeholders}) AND unp.state IN ('passed','legendary')`,
    )
    .all(...studentIds) as Array<{ user_id: string; bncc_codes_json: string }>;

  const studentsByBncc = new Map<string, Set<string>>();
  for (const row of progressRows) {
    const codes = JSON.parse(row.bncc_codes_json) as string[];
    for (const code of codes) {
      let set = studentsByBncc.get(code);
      if (!set) {
        set = new Set<string>();
        studentsByBncc.set(code, set);
      }
      set.add(row.user_id);
    }
  }

  const skillLookup = new Map(TAXONOMY_MANIFEST.bnccSkills.map((s) => [s.code, s]));
  const bnccCoverage: TeacherBnccMetric[] = Array.from(studentsByBncc.entries())
    .map(([code, usersSet]) => {
      const skill = skillLookup.get(code);
      const masteredStudents = usersSet.size;
      return {
        code,
        stage: skill?.stage ?? 'BNCC',
        description: skill?.description ?? code,
        masteredStudents,
        totalStudents,
        coveragePercent: Math.round((masteredStudents / totalStudents) * 100),
      };
    })
    .sort((a, b) => b.coveragePercent - a.coveragePercent || a.code.localeCompare(b.code));

  const foundationCompletions = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM research_foundation_progress
         WHERE user_id IN (${placeholders}) AND completed = 1`,
      )
      .get(...studentIds) as { cnt: number }
  ).cnt;

  const dosStats = db
    .prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN passed = 1 THEN 1 ELSE 0 END) AS passed_cnt, AVG(score) AS avg_score
       FROM research_dossier_submissions
       WHERE user_id IN (${placeholders})`,
    )
    .get(...studentIds) as { total: number; passed_cnt: number | null; avg_score: number | null };

  const teamsCount = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT team_id) AS cnt FROM onhb_team_members
         WHERE user_id IN (${placeholders}) OR user_id = ?`,
      )
      .get(...studentIds, userId) as { cnt: number }
  ).cnt;

  const certificatesIssued = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM verifiable_certificates
         WHERE user_id IN (${placeholders})`,
      )
      .get(...studentIds) as { cnt: number }
  ).cnt;

  return {
    schoolCode: membership.school_code,
    totalStudents,
    activeLast7d,
    bnccCoverage,
    researchStats: {
      foundationCompletions,
      dossierSubmissions: dosStats.total,
      dossiersPassed: dosStats.passed_cnt ?? 0,
      averageScore: dosStats.avg_score !== null ? Math.round(dosStats.avg_score) : null,
    },
    teamsCount,
    certificatesIssued,
  };
}
