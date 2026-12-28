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
const MIN_OPINION_WORDS = 12;
const MIN_LEXICAL_DIVERSITY = 0.45;

const SEMANTIC_SYNONYMS: Record<string, string[]> = {
  silencio: ['silenciamento', 'omitido', 'omissao', 'apagamento', 'invisibiliz'],
  memoria: ['lembranca', 'comemorac', 'recordac', 'narrativa oficial'],
  intencao: ['intencionalidade', 'interesse', 'proposito', 'objetivo politic'],
  propaganda: ['panfleto', 'militancia', 'engajamento', 'discurso'],
  militante: ['militancia', 'ativismo', 'combativo', 'engajado'],
  protagonis: ['atuacao', 'agencia', 'lideranca', 'papel ativo', 'participacao'],
  popular: ['trabalhador', 'populares', 'camadas populares', 'povo'],
  disputa: ['conflito', 'tensao', 'embate', 'divergencia'],
  contexto: ['conjuntura', 'periodo', 'epoca', 'cenario'],
  escrav: ['escraviz', 'cativo', 'abolicion', 'alforria'],
  trafico: ['comercio interno', 'venda interprovincial'],
  bloqueio: ['greve', 'paralisac', 'recusa', 'impediu o embarque'],
  anacronismo: ['visao do presente', 'simplificacao', 'generalizac'],
};

const ARGUMENTATIVE_MARKERS = [
  'porque',
  'pois',
  'porem',
  'contudo',
  'entretanto',
  'embora',
  'enquanto',
  'portanto',
  'assim',
  'mostra',
  'mostram',
  'revela',
  'revelam',
  'evidencia',
  'evidenciam',
  'indica',
  'indicam',
  'demonstra',
  'demonstram',
  'contrasta',
  'permite',
  'contexto',
  'embate',
];

function matchesSingleTerm(normalizedText: string, words: string[], rawTerm: string): boolean {
  const normKw = normalizePtBrText(rawTerm);
  if (!normKw) return false;
  if (normalizedText.includes(normKw)) return true;
  if (!normKw.includes(' ') && normKw.length >= 6) {
    const stem = normKw.slice(0, 6);
    if (words.some((w) => w.startsWith(stem))) return true;
    return words.some((w) => w.length >= 5 && levenshteinDistance(w, normKw) <= 1);
  }
  return false;
}

function matchesKeyword(normalizedText: string, words: string[], rawKeyword: string): boolean {
  if (matchesSingleTerm(normalizedText, words, rawKeyword)) return true;
  const normKw = normalizePtBrText(rawKeyword);
  for (const [root, synonyms] of Object.entries(SEMANTIC_SYNONYMS)) {
    if (normKw.includes(root) || root.includes(normKw)) {
      if (synonyms.some((syn) => matchesSingleTerm(normalizedText, words, syn))) {
        return true;
      }
    }
  }
  return false;
}

function evaluateTextuality(
  opinionRaw: string,
  normalizedOpinion: string,
  opinionWords: string[],
  minOpinionLength: number,
): { ok: boolean; warning?: string } {
  if (opinionRaw.length < minOpinionLength) {
    return {
      ok: false,
      warning: `Seu parecer tem ${opinionRaw.length} caractere(s); escreva ao menos ${minOpinionLength} caracteres desenvolvendo uma explicação histórica.`,
    };
  }
  if (opinionWords.length < MIN_OPINION_WORDS) {
    return {
      ok: false,
      warning: `Desenvolva melhor o argumento: escreva ao menos ${MIN_OPINION_WORDS} palavras articulando contexto e evidências.`,
    };
  }
  const uniqueCount = new Set(opinionWords).size;
  const diversity = uniqueCount / opinionWords.length;
  if (diversity < MIN_LEXICAL_DIVERSITY) {
    return {
      ok: false,
      warning:
        'Detectamos excesso de palavras repetidas. Reescreva seu parecer em frases originais conectando as fontes analisadas.',
    };
  }
  const clauseDelimiters = (opinionRaw.match(/[.!?;,]/g) ?? []).length;
  const hasConnective = ARGUMENTATIVE_MARKERS.some((m) => normalizedOpinion.includes(m));
  if (clauseDelimiters < 1 && !hasConnective) {
    return {
      ok: false,
      warning:
        'Estruture o parecer em frases completas (com pontuação e conectivos como "porque", "revela", "no contexto" ou "porém"), evitando listar palavras soltas.',
    };
  }
  return { ok: true };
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

  // Step 4: Written opinion with anti-keyword-stuffing textuality checks + 4 rubric criteria (35 pts total)
  const opinionRaw = submission.opinionText.trim();
  const normalizedOpinion = normalizePtBrText(opinionRaw);
  const opinionWords = normalizedOpinion.split(/\s+/).filter((w) => w.length > 0);
  const textuality = evaluateTextuality(
    opinionRaw,
    normalizedOpinion,
    opinionWords,
    dossier.minOpinionLength,
  );

  let step4Score = 0;
  const rubricBreakdown: DossierCriterionResult[] = dossier.rubric.map((criterion) => {
    const matched =
      textuality.ok && criterion.keywords.some((kw) => matchesKeyword(normalizedOpinion, opinionWords, kw));
    const points = matched ? criterion.maxPoints : 0;
    step4Score += points;
    return {
      criterionId: criterion.id,
      label: criterion.label,
      points,
      maxPoints: criterion.maxPoints,
      met: matched,
      missingHint: matched ? undefined : (criterion.missingHint ?? criterion.description),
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
    textualityWarning: textuality.warning,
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
