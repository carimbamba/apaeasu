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
import { runInTransaction } from '../db/client.ts';
import { HttpError } from './errors.ts';
import { getUserRowOrThrow } from './user-mapper.ts';

const MAX_STUDENTS_PER_TEAM = 3;
const MAX_ADVISORS_PER_TEAM = 1;

function getAllowedSchoolCodes(): Set<string> {
  const configured = process.env.APE_ACU_SCHOOL_CODES?.trim();
  if (!configured) {
    if (process.env.NODE_ENV === 'production') {
      return new Set<string>();
    }
    return new Set(['CEARA-ESCOLA-2026', 'ONHB-CE-2026']);
  }
  return new Set(
    configured
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s.length > 0),
  );
}

function getAllowedTeacherCodeMap(): Map<string, string> {
  const configured = process.env.APE_ACU_TEACHER_CODES?.trim();
  const map = new Map<string, string>();
  if (!configured) {
    if (process.env.NODE_ENV !== 'production') {
      map.set('DOCENTE-CEARA-2026', 'CEARA-ESCOLA-2026');
      map.set('DOCENTE-ONHB-2026', 'ONHB-CE-2026');
    }
    return map;
  }
  for (const entry of configured.split(',')) {
    const trimmed = entry.trim().toUpperCase();
    if (!trimmed) continue;
    const [schoolPart, codePart] = trimmed.includes(':')
      ? trimmed.split(':', 2)
      : ['CEARA-ESCOLA-2026', trimmed];
    if (codePart && schoolPart) {
      map.set(codePart.trim(), schoolPart.trim());
    }
  }
  return map;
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

  const agg = db
    .prepare(
      `SELECT COUNT(DISTINCT rds.dossier_id || ':' || rds.user_id) AS cnt
       FROM research_dossier_submissions rds
       JOIN onhb_team_members m ON m.user_id = rds.user_id
       WHERE m.team_id = ? AND rds.passed = 1`,
    )
    .get(teamId) as { cnt: number };
  const collectiveDossiersCompleted = agg.cnt;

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
  return runInTransaction(db, () => {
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
  });
}

export function joinOnhbTeam(
  db: DatabaseSync,
  userId: string,
  req: JoinTeamRequest,
  nowMs: number = Date.now(),
): OnhbTeam {
  return runInTransaction(db, () => {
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
  });
}

export function createTeacherInvite(
  db: DatabaseSync,
  params: { schoolCode: string; email?: string; createdBy: string; expiresInHours?: number },
  nowMs: number = Date.now(),
): { inviteToken: string; schoolCode: string; expiresAt: string } {
  const inviteToken = `TINV-${crypto.randomBytes(16).toString('hex').toUpperCase()}`;
  const tokenHash = crypto.createHash('sha256').update(inviteToken).digest('hex');
  const schoolCode = params.schoolCode.trim().toUpperCase();
  const expiresAt = new Date(nowMs + (params.expiresInHours ?? 72) * 3600_000).toISOString();
  db.prepare(
    `INSERT INTO teacher_invites (token_hash, school_code, email, created_by, expires_at, used_by_user_id, used_at)
     VALUES (?, ?, ?, ?, ?, NULL, NULL)`,
  ).run(tokenHash, schoolCode, params.email?.trim().toLowerCase() ?? null, params.createdBy, expiresAt);
  return { inviteToken, schoolCode, expiresAt };
}

export function activateSchoolMembership(
  db: DatabaseSync,
  userId: string,
  req: ActivateSchoolMembershipRequest,
  nowMs: number = Date.now(),
): { schoolCode: string; role: SchoolMembershipRole; verified: true; schoolsMode: true } {
  return runInTransaction(db, () => {
  const userRow = getUserRowOrThrow(db, userId);
  const inputCode = String(req.schoolCode ?? '').trim().toUpperCase();
  const requestedRole = String(req.role ?? 'student');

  // SEC-02: Never allow self-assigning admin role via public endpoint.
  if (requestedRole === 'admin') {
    throw new HttpError(
      403,
      'ADMIN_ROLE_FORBIDDEN',
      'Papel administrativo não pode ser autoatribuído via código.',
    );
  }

  const nowIso = new Date(nowMs).toISOString();

  if (requestedRole === 'teacher') {
    if (userRow.is_trial_user === 1) {
      throw new HttpError(
        403,
        'REGISTERED_ACCOUNT_REQUIRED',
        'Crie uma conta definitiva antes de ativar o vínculo docente.',
      );
    }

    // 1. Check single-use nominal invite token in teacher_invites (SHA-256)
    const tokenHash = crypto.createHash('sha256').update(inputCode).digest('hex');
    const inviteRow = db
      .prepare(`SELECT * FROM teacher_invites WHERE token_hash = ?`)
      .get(tokenHash) as
      | {
          token_hash: string;
          school_code: string;
          email: string | null;
          expires_at: string;
          used_by_user_id: string | null;
        }
      | undefined;

    if (inviteRow) {
      if (inviteRow.used_by_user_id) {
        throw new HttpError(403, 'TEACHER_INVITE_USED', 'Este convite docente já foi utilizado.');
      }
      if (Date.parse(inviteRow.expires_at) <= nowMs) {
        throw new HttpError(403, 'TEACHER_INVITE_EXPIRED', 'Este convite docente expirou.');
      }
      if (inviteRow.email && userRow.email?.toLowerCase() !== inviteRow.email.toLowerCase()) {
        throw new HttpError(
          403,
          'TEACHER_INVITE_EMAIL_MISMATCH',
          'Este convite docente está vinculado a outro endereço de e-mail.',
        );
      }

      db.prepare(
        `UPDATE teacher_invites SET used_by_user_id = ?, used_at = ? WHERE token_hash = ?`,
      ).run(userId, nowIso, tokenHash);

      db.prepare(
        `INSERT INTO school_memberships (user_id, school_code, role, verified, created_at)
         VALUES (?, ?, 'teacher', 1, ?)
         ON CONFLICT(user_id, school_code) DO UPDATE SET role = 'teacher', verified = 1`,
      ).run(userId, inviteRow.school_code, nowIso);

      db.prepare(`UPDATE users SET schools_mode = 1 WHERE id = ?`).run(userId);
      return { schoolCode: inviteRow.school_code, role: 'teacher', verified: true, schoolsMode: true };
    }

    // 2. Check dedicated teacher code map (never accepts student school codes)
    const teacherCodeSchool = getAllowedTeacherCodeMap().get(inputCode);
    if (!teacherCodeSchool) {
      throw new HttpError(
        403,
        'TEACHER_INVITE_REQUIRED',
        'Código de estudante não concede acesso docente. Use um convite docente válido.',
      );
    }

    db.prepare(
      `INSERT INTO school_memberships (user_id, school_code, role, verified, created_at)
       VALUES (?, ?, 'teacher', 1, ?)
       ON CONFLICT(user_id, school_code) DO UPDATE SET role = 'teacher', verified = 1`,
    ).run(userId, teacherCodeSchool, nowIso);
    db.prepare(`UPDATE users SET schools_mode = 1 WHERE id = ?`).run(userId);
    return { schoolCode: teacherCodeSchool, role: 'teacher', verified: true, schoolsMode: true };
  }

  // Student path: validates strictly against student school codes and persists strictly 'student'
  if (!getAllowedSchoolCodes().has(inputCode)) {
    throw new HttpError(
      403,
      'INVALID_SCHOOL_CODE',
      'Código institucional inválido ou não autorizado.',
    );
  }

  db.prepare(
    `INSERT INTO school_memberships (user_id, school_code, role, verified, created_at)
     VALUES (?, ?, 'student', 1, ?)
     ON CONFLICT(user_id, school_code) DO UPDATE SET verified = 1`,
  ).run(userId, inputCode, nowIso);

  db.prepare(`UPDATE users SET schools_mode = 1 WHERE id = ?`).run(userId);

  return { schoolCode: inputCode, role: 'student', verified: true, schoolsMode: true };
  });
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

  const schoolCode = membership.school_code;
  const totalStudents = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM school_memberships
         WHERE school_code = ? AND verified = 1 AND role = 'student'`,
      )
      .get(schoolCode) as { cnt: number }
  ).cnt;

  if (totalStudents === 0) {
    return {
      schoolCode,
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

  const sevenDaysAgoIso = new Date(nowMs - 7 * 86_400_000).toISOString();

  const activeLast7d = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT ls.user_id) AS cnt
         FROM lesson_sessions ls
         JOIN school_memberships sm ON sm.user_id = ls.user_id
         WHERE sm.school_code = ? AND sm.verified = 1 AND sm.role = 'student'
           AND ls.started_at >= ?`,
      )
      .get(schoolCode, sevenDaysAgoIso) as { cnt: number }
  ).cnt;

  // BNCC aggregation via JOIN (no IN (...) parameter limit)
  const progressRows = db
    .prepare(
      `SELECT unp.user_id, cn.bncc_codes_json
       FROM user_node_progress unp
       JOIN school_memberships sm ON sm.user_id = unp.user_id
       JOIN curriculum_nodes cn ON cn.id = unp.node_id
       WHERE sm.school_code = ? AND sm.verified = 1 AND sm.role = 'student'
         AND unp.state IN ('passed','legendary')`,
    )
    .all(schoolCode) as Array<{ user_id: string; bncc_codes_json: string }>;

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
        `SELECT COUNT(*) AS cnt
         FROM research_foundation_progress rfp
         JOIN school_memberships sm ON sm.user_id = rfp.user_id
         WHERE sm.school_code = ? AND sm.verified = 1 AND sm.role = 'student'
           AND rfp.completed = 1`,
      )
      .get(schoolCode) as { cnt: number }
  ).cnt;

  const dosStats = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN rds.passed = 1 THEN 1 ELSE 0 END) AS passed_cnt,
              AVG(rds.score) AS avg_score
       FROM research_dossier_submissions rds
       JOIN school_memberships sm ON sm.user_id = rds.user_id
       WHERE sm.school_code = ? AND sm.verified = 1 AND sm.role = 'student'`,
    )
    .get(schoolCode) as { total: number; passed_cnt: number | null; avg_score: number | null };

  const teamsCount = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT m.team_id) AS cnt
         FROM onhb_team_members m
         LEFT JOIN school_memberships sm
           ON sm.user_id = m.user_id AND sm.school_code = ? AND sm.verified = 1 AND sm.role = 'student'
         WHERE sm.user_id IS NOT NULL OR m.user_id = ?`,
      )
      .get(schoolCode, userId) as { cnt: number }
  ).cnt;

  const certificatesIssued = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM verifiable_certificates vc
         JOIN school_memberships sm ON sm.user_id = vc.user_id
         WHERE sm.school_code = ? AND sm.verified = 1 AND sm.role = 'student'`,
      )
      .get(schoolCode) as { cnt: number }
  ).cnt;

  return {
    schoolCode,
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
