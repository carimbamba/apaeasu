import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  RESEARCH_BUNDLE,
  evaluateResearchDossier,
  getDailyArchiveCardForDate,
  getLocalDateKey,
  type DailyArchiveTodayResponse,
  type DossierEvaluationResult,
  type DossierSubmissionRequest,
  type JandaiaVoiceMode,
  type ResearchDossier,
  type ResearchOverviewResponse,
} from '@ape-acu/shared';
import { HttpError } from './errors.ts';
import { applySessionStreakAndXp } from './streak-xp-service.ts';
import { getUserRowOrThrow, syncUserHeartsAndSubscription } from './user-mapper.ts';

function hasExtendedResearchTier(tier: string, schoolsMode: boolean): boolean {
  if (schoolsMode) return true;
  return (
    tier === 'pesquisador' ||
    tier === 'acervo_family' ||
    tier === 'schools' ||
    tier === 'immersive_trial'
  );
}

export function getResearchOverview(
  db: DatabaseSync,
  userId: string,
  nowMs: number = Date.now(),
): ResearchOverviewResponse {
  const userRow = syncUserHeartsAndSubscription(db, userId, nowMs);
  const extendedAccess = hasExtendedResearchTier(userRow.subscription_tier, userRow.schools_mode === 1);

  const foundationRows = db
    .prepare(`SELECT module_id, completed, completed_at FROM research_foundation_progress WHERE user_id = ?`)
    .all(userId) as Array<{ module_id: string; completed: number; completed_at: string | null }>;
  const foundationById = new Map(foundationRows.map((r) => [r.module_id, r]));

  const subStatsRows = db
    .prepare(
      `SELECT dossier_id, MAX(score) AS best_score, MAX(passed) AS any_passed, COUNT(*) AS cnt
       FROM research_dossier_submissions
       WHERE user_id = ?
       GROUP BY dossier_id`,
    )
    .all(userId) as Array<{ dossier_id: string; best_score: number; any_passed: number; cnt: number }>;
  const statsByDossier = new Map(subStatsRows.map((r) => [r.dossier_id, r]));

  return {
    foundationModules: RESEARCH_BUNDLE.foundationModules.map((mod) => {
      const prog = foundationById.get(mod.id);
      return {
        ...mod,
        completed: prog?.completed === 1,
        completedAt: prog?.completed_at ?? null,
      };
    }),
    supportProtocols: RESEARCH_BUNDLE.supportProtocols,
    areas: RESEARCH_BUNDLE.areas,
    dossiers: RESEARCH_BUNDLE.dossiers.map((dos) => {
      const st = statsByDossier.get(dos.id);
      return {
        id: dos.id,
        areaId: dos.areaId,
        title: dos.title,
        subtitle: dos.subtitle,
        periodBr: dos.periodBr,
        onhbRelevance: dos.onhbRelevance,
        isFreePilot: dos.isFreePilot,
        lockedByPlan: !dos.isFreePilot && !extendedAccess,
        supportTypes: dos.documents.map((d) => d.supportType),
        recommendedFoundationIds: dos.recommendedFoundationIds,
        linkedClaimIds: dos.linkedClaimIds,
        linkedBnccCodes: dos.linkedBnccCodes,
        bestScore: st ? st.best_score : null,
        passed: st ? st.any_passed === 1 : false,
        submissionCount: st ? st.cnt : 0,
      };
    }),
    hasExtendedResearchAccess: extendedAccess,
  };
}

export function completeFoundationModule(
  db: DatabaseSync,
  userId: string,
  moduleId: string,
  selectedOptionId: string,
  voiceMode: JandaiaVoiceMode = 'escolar',
  nowMs: number = Date.now(),
): {
  moduleId: string;
  correct: boolean;
  xpAwarded: number;
  feedback: string;
  completed: boolean;
} {
  getUserRowOrThrow(db, userId);
  const mod = RESEARCH_BUNDLE.foundationModules.find((m) => m.id === moduleId);
  if (!mod) {
    throw new HttpError(404, 'FOUNDATION_MODULE_NOT_FOUND', `Módulo fundacional não encontrado: ${moduleId}`);
  }

  const correct = selectedOptionId === mod.miniCase.correctOptionId;
  const feedback = mod.miniCase.feedbackByVoice[voiceMode] ?? mod.miniCase.feedbackByVoice.escolar;
  const existing = db
    .prepare(`SELECT completed FROM research_foundation_progress WHERE user_id = ? AND module_id = ?`)
    .get(userId, moduleId) as { completed: number } | undefined;

  let xpAwarded = 0;
  if (correct) {
    const nowIso = new Date(nowMs).toISOString();
    const firstTime = !existing || existing.completed !== 1;
    db.prepare(
      `INSERT INTO research_foundation_progress (user_id, module_id, completed, selected_option_id, completed_at)
       VALUES (?, ?, 1, ?, ?)
       ON CONFLICT(user_id, module_id) DO UPDATE SET
         completed = 1,
         selected_option_id = excluded.selected_option_id,
         completed_at = COALESCE(research_foundation_progress.completed_at, excluded.completed_at)`,
    ).run(userId, moduleId, selectedOptionId, nowIso);

    if (firstTime) {
      xpAwarded = 15;
      db.prepare(`UPDATE users SET total_xp = total_xp + ? WHERE id = ?`).run(xpAwarded, userId);
      applySessionStreakAndXp(db, userId, xpAwarded, nowMs);
    }
  }

  return {
    moduleId,
    correct,
    xpAwarded,
    feedback,
    completed: correct || existing?.completed === 1,
  };
}

function getAuthorizedDossier(db: DatabaseSync, userId: string, dossierId: string, nowMs: number): ResearchDossier {
  const userRow = syncUserHeartsAndSubscription(db, userId, nowMs);
  const dossier = RESEARCH_BUNDLE.dossiers.find((d) => d.id === dossierId);
  if (!dossier) {
    throw new HttpError(404, 'DOSSIER_NOT_FOUND', `Dossiê não encontrado: ${dossierId}`);
  }
  const extendedAccess = hasExtendedResearchTier(userRow.subscription_tier, userRow.schools_mode === 1);
  if (!dossier.isFreePilot && !extendedAccess) {
    throw new HttpError(
      403,
      'RESEARCH_TIER_REQUIRED',
      'Este dossiê avançado faz parte do acervo estendido (planos Pesquisador, Acervo Família ou Modo Escola).',
    );
  }
  return dossier;
}

/**
 * SEC-06: Strips answer keys, rubric keywords, segment relevance flags and modelSynthesis
 * before returning a dossier to the client. All details remain returned in evaluation after submit.
 */
export function stripResearchDossierAnswerKey(dossier: ResearchDossier): ResearchDossier {
  const cloned = structuredClone(dossier) as unknown as Record<string, unknown>;
  const step1 = cloned.step1ExternalCritique as Record<string, unknown> | undefined;
  if (step1) {
    delete step1.correctOptionId;
    delete step1.explanation;
  }
  const step3 = cloned.step3Comparison as Record<string, unknown> | undefined;
  if (step3) {
    delete step3.correctOptionId;
    delete step3.explanation;
  }
  if (Array.isArray(cloned.documents)) {
    cloned.documents = (cloned.documents as Array<Record<string, unknown>>).map((doc) => {
      const docCopy = { ...doc };
      if (Array.isArray(docCopy.highlightSegments)) {
        docCopy.highlightSegments = (docCopy.highlightSegments as Array<Record<string, unknown>>).map(
          (seg) => {
            const segCopy = { ...seg };
            delete segCopy.isRelevantEvidence;
            delete segCopy.note;
            return segCopy;
          },
        );
      }
      return docCopy;
    });
  }
  if (Array.isArray(cloned.rubric)) {
    cloned.rubric = (cloned.rubric as Array<Record<string, unknown>>).map((crit) => {
      const critCopy = { ...crit };
      delete critCopy.keywords;
      return critCopy;
    });
  }
  delete cloned.modelSynthesis;
  return cloned as unknown as ResearchDossier;
}

export function getResearchDossier(
  db: DatabaseSync,
  userId: string,
  dossierId: string,
  nowMs: number = Date.now(),
): {
  dossier: ResearchDossier;
  lastEvaluation: DossierEvaluationResult | null;
} {
  const dossier = getAuthorizedDossier(db, userId, dossierId, nowMs);
  const latest = db
    .prepare(
      `SELECT evaluation_json FROM research_dossier_submissions
       WHERE user_id = ? AND dossier_id = ?
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(userId, dossierId) as { evaluation_json: string } | undefined;

  return {
    dossier: stripResearchDossierAnswerKey(dossier),
    lastEvaluation: latest ? (JSON.parse(latest.evaluation_json) as DossierEvaluationResult) : null,
  };
}

export function submitResearchDossier(
  db: DatabaseSync,
  userId: string,
  dossierId: string,
  submission: DossierSubmissionRequest,
  nowMs: number = Date.now(),
): {
  submissionId: string;
  evaluation: DossierEvaluationResult;
  xpAwarded: number;
  smtAwarded: number;
} {
  const dossier = getAuthorizedDossier(db, userId, dossierId, nowMs);
  const evaluation = evaluateResearchDossier(dossier, {
    selectedOptionStep1: String(submission.selectedOptionStep1 ?? ''),
    selectedSegmentIds: Array.isArray(submission.selectedSegmentIds)
      ? submission.selectedSegmentIds.map((s) => String(s))
      : [],
    selectedOptionStep3: String(submission.selectedOptionStep3 ?? ''),
    opinionText: String(submission.opinionText ?? ''),
    voiceMode:
      submission.voiceMode === 'vestibular' || submission.voiceMode === 'historiador'
        ? submission.voiceMode
        : 'escolar',
  });

  const previouslyPassed = (
    db
      .prepare(
        `SELECT 1 AS ok FROM research_dossier_submissions
         WHERE user_id = ? AND dossier_id = ? AND passed = 1 LIMIT 1`,
      )
      .get(userId, dossierId) as { ok: number } | undefined
  )?.ok === 1;

  const submissionId = `dsub_${crypto.randomUUID()}`;
  const nowIso = new Date(nowMs).toISOString();
  db.prepare(
    `INSERT INTO research_dossier_submissions
     (id, user_id, dossier_id, area_id, score, passed, voice_mode, submission_json, evaluation_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    submissionId,
    userId,
    dossierId,
    dossier.areaId,
    evaluation.totalScore,
    evaluation.passed ? 1 : 0,
    submission.voiceMode === 'vestibular' || submission.voiceMode === 'historiador'
      ? submission.voiceMode
      : 'escolar',
    JSON.stringify(submission),
    JSON.stringify(evaluation),
    nowIso,
  );

  let xpAwarded = 0;
  let smtAwarded = 0;
  if (evaluation.passed && !previouslyPassed) {
    xpAwarded = 35;
    smtAwarded = 20;
    db.prepare(`UPDATE users SET total_xp = total_xp + ?, gems_smt = gems_smt + ? WHERE id = ?`).run(
      xpAwarded,
      smtAwarded,
      userId,
    );
    applySessionStreakAndXp(db, userId, xpAwarded, nowMs);
  }

  return {
    submissionId,
    evaluation,
    xpAwarded,
    smtAwarded,
  };
}

export function getDailyArchiveToday(
  db: DatabaseSync,
  userId: string,
  nowMs: number = Date.now(),
): DailyArchiveTodayResponse {
  const userRow = getUserRowOrThrow(db, userId);
  const dateKey = getLocalDateKey(nowMs, userRow.timezone_offset);
  const card = getDailyArchiveCardForDate(RESEARCH_BUNDLE, dateKey);
  const existing = db
    .prepare(`SELECT correct FROM daily_archive_progress WHERE user_id = ? AND card_date = ?`)
    .get(userId, dateKey) as { correct: number } | undefined;

  return {
    dateKey,
    card,
    answered: Boolean(existing),
    correct: existing ? existing.correct === 1 : null,
  };
}

export function answerDailyArchiveToday(
  db: DatabaseSync,
  userId: string,
  selectedOptionId: string,
  nowMs: number = Date.now(),
): {
  dateKey: string;
  cardId: string;
  correct: boolean;
  xpAwarded: number;
  explanation: string;
} {
  const userRow = getUserRowOrThrow(db, userId);
  const dateKey = getLocalDateKey(nowMs, userRow.timezone_offset);
  const card = getDailyArchiveCardForDate(RESEARCH_BUNDLE, dateKey);
  const correct = selectedOptionId === card.correctOptionId;

  const existing = db
    .prepare(`SELECT correct FROM daily_archive_progress WHERE user_id = ? AND card_date = ?`)
    .get(userId, dateKey) as { correct: number } | undefined;

  const nowIso = new Date(nowMs).toISOString();
  let xpAwarded = 0;

  if (!existing) {
    db.prepare(
      `INSERT INTO daily_archive_progress (user_id, card_date, card_id, correct, answered_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(userId, dateKey, card.id, correct ? 1 : 0, nowIso);
    if (correct) {
      xpAwarded = 5;
      db.prepare(`UPDATE users SET total_xp = total_xp + ? WHERE id = ?`).run(xpAwarded, userId);
      applySessionStreakAndXp(db, userId, xpAwarded, nowMs);
    }
  } else if (existing.correct === 0 && correct) {
    db.prepare(`UPDATE daily_archive_progress SET correct = 1, answered_at = ? WHERE user_id = ? AND card_date = ?`).run(
      nowIso,
      userId,
      dateKey,
    );
    xpAwarded = 5;
    db.prepare(`UPDATE users SET total_xp = total_xp + ? WHERE id = ?`).run(xpAwarded, userId);
    applySessionStreakAndXp(db, userId, xpAwarded, nowMs);
  }

  return {
    dateKey,
    cardId: card.id,
    correct,
    xpAwarded,
    explanation: card.explanation,
  };
}
