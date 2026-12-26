import type {
  DailyArchiveCard,
  DossierCriterionResult,
  DossierEvaluationResult,
  DossierSubmissionRequest,
  ResearchBundle,
  ResearchDossier,
} from '../types/research';
import { levenshteinDistance, normalizePtBrText } from './grading';

const PASSING_SCORE = 70;

function matchesKeyword(normalizedText: string, words: string[], rawKeyword: string): boolean {
  const normKw = normalizePtBrText(rawKeyword);
  if (!normKw) return false;
  if (normalizedText.includes(normKw)) return true;
  if (!normKw.includes(' ') && normKw.length >= 6) {
    return words.some((w) => w.length >= 5 && levenshteinDistance(w, normKw) <= 1);
  }
  return false;
}

/**
 * Deterministic, offline-ready evaluator for the Ape-Açu Research Document Analysis Desk.
 * Weights: Step 1 (20 pts) + Step 2 Highlights (25 pts) + Step 3 Comparison (20 pts) + Step 4 Rubric (35 pts) = 100 pts.
 */
export function evaluateResearchDossier(
  dossier: ResearchDossier,
  submission: DossierSubmissionRequest,
): DossierEvaluationResult {
  // Step 1: External critique (20 pts)
  const step1Correct = submission.selectedOptionStep1 === dossier.step1ExternalCritique.correctOptionId;
  const step1Score = step1Correct ? 20 : 0;
  const step1Feedback = step1Correct
    ? `Crítica externa precisa! ${dossier.step1ExternalCritique.explanation}`
    : `Revise autoria, suporte e intenção de produção. ${dossier.step1ExternalCritique.explanation}`;

  // Step 2: Highlight-to-claim evidence selection (25 pts)
  const allSegments = dossier.documents.flatMap((doc) => doc.highlightSegments);
  const relevantIds = new Set(allSegments.filter((s) => s.isRelevantEvidence).map((s) => s.id));
  const selectedUnique = new Set(
    submission.selectedSegmentIds.filter((id) => allSegments.some((s) => s.id === id)),
  );

  let relevantHitCount = 0;
  let irrelevantHitCount = 0;
  for (const segId of selectedUnique) {
    if (relevantIds.has(segId)) {
      relevantHitCount += 1;
    } else {
      irrelevantHitCount += 1;
    }
  }

  const relevantTotalCount = Math.max(1, relevantIds.size);
  const recall = relevantHitCount / relevantTotalCount;
  const penalty = Math.min(0.4, irrelevantHitCount * 0.12);
  const step2Score = Math.max(0, Math.round(25 * Math.max(0, recall - penalty)));

  const step2Feedback =
    relevantHitCount === relevantIds.size && irrelevantHitCount === 0
      ? `Seleção exemplar: você marcou todos os ${relevantHitCount} indícios documentais centrais sem ruído.`
      : `Você marcou ${relevantHitCount} de ${relevantIds.size} indícios relevantes` +
        (irrelevantHitCount > 0 ? ` (${irrelevantHitCount} trecho(s) secundário(s) ou fora do foco).` : '.');

  // Step 3: Cross-document comparison (20 pts)
  const step3Correct = submission.selectedOptionStep3 === dossier.step3Comparison.correctOptionId;
  const step3Score = step3Correct ? 20 : 0;
  const step3Feedback = step3Correct
    ? `Confronto documental rigoroso! ${dossier.step3Comparison.explanation}`
    : `Observe melhor o que converge, diverge ou fica silenciado entre as duas fontes. ${dossier.step3Comparison.explanation}`;

  // Step 4: Written opinion against 4 rubric criteria (35 pts total)
  const opinionRaw = submission.opinionText.trim();
  const normalizedOpinion = normalizePtBrText(opinionRaw);
  const opinionWords = normalizedOpinion.split(' ').filter((w) => w.length > 0);
  const meetsMinLength = opinionRaw.length >= dossier.minOpinionLength;

  let step4Score = 0;
  const rubricBreakdown: DossierCriterionResult[] = dossier.rubric.map((criterion) => {
    const matched = meetsMinLength && criterion.keywords.some((kw) => matchesKeyword(normalizedOpinion, opinionWords, kw));
    const points = matched ? criterion.maxPoints : 0;
    step4Score += points;
    return {
      criterionId: criterion.id,
      label: criterion.label,
      points,
      maxPoints: criterion.maxPoints,
      met: matched,
    };
  });

  const totalScore = Math.min(100, step1Score + step2Score + step3Score + step4Score);
  const passed = totalScore >= PASSING_SCORE;
  const voiceHint = dossier.socraticHints[submission.voiceMode] ?? dossier.socraticHints.escolar;

  return {
    dossierId: dossier.id,
    totalScore,
    passed,
    step1Score,
    step1Correct,
    step1Feedback,
    step2Score,
    relevantHitCount,
    relevantTotalCount: relevantIds.size,
    irrelevantHitCount,
    step2Feedback,
    step3Score,
    step3Correct,
    step3Feedback,
    step4Score,
    rubricBreakdown,
    socraticQuestion: voiceHint,
    modelSynthesis: dossier.modelSynthesis,
  };
}

/**
 * Deterministic daily card selector based on YYYY-MM-DD key in user's local timezone.
 */
export function getDailyArchiveCardForDate(
  bundle: ResearchBundle,
  dateKey: string,
): DailyArchiveCard {
  const cards = bundle.dailyArchiveCards;
  if (cards.length === 0) {
    throw new Error('Nenhum card de Arquivo do Dia disponível.');
  }
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return cards[hash % cards.length]!;
}
