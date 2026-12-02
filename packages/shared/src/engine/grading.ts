import type {
  BlameCategory,
  ChallengeDefinition,
  ChallengeSubmission,
  GradingResult,
} from '../types/lesson';

const EXACT_ACRONYMS = new Set([
  'WIC',
  'BNCC',
  'IPHAN',
  'URCA',
  'APEC',
  'CDMAC',
  'MIS-CE',
  'SECULT-CE',
  'SMT',
  'AL-CE',
  'IBGE',
  'FGV',
]);

export const RECYCLE_SIMILARITY_THRESHOLD = 0.6;
export const LEVENSHTEIN_MAX_DISTANCE = 1;
export const LEVENSHTEIN_MIN_WORD_LENGTH = 6;

/**
 * Normalizes pt-BR text using NFD decomposition, removing diacritics, lowercasing,
 * and collapsing whitespace. Preserves slashes and hyphens for dates/siglas.
 */
export function normalizePtBrText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s/-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j]!;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n]!;
}

/**
 * Checks whether a token is a historical date (dd/mm/aaaa, MM/AAAA, YYYY) or protected acronym
 * that requires exact matching without Levenshtein typo tolerance.
 */
export function isExactHistoricalToken(value: string): boolean {
  const trimmed = value.trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed) || /^\d{2}\/\d{4}$/.test(trimmed) || /^\d{4}$/.test(trimmed)) {
    return true;
  }
  return EXACT_ACRONYMS.has(trimmed.toUpperCase());
}

function detectBlameCategory(submitted: string, expected: string): BlameCategory {
  const rawLower = submitted.trim().toLowerCase();
  const expLower = expected.trim().toLowerCase();
  const normSub = normalizePtBrText(submitted);
  const normExp = normalizePtBrText(expected);

  if (normSub === normExp && rawLower !== expLower) {
    return 'accent';
  }
  if (submitted.replace(/\s+/g, '') === expected.replace(/\s+/g, '')) {
    return submitted.length > expected.length ? 'extra_space' : 'missing_space';
  }
  if (normSub.split(' ').length < normExp.split(' ').length) {
    return 'missing_word';
  }
  if (levenshteinDistance(normSub, normExp) <= 2) {
    return 'typo';
  }
  return 'wrong_word';
}

function matchGapAnswer(
  submitted: string,
  acceptedAnswers: string[],
  isExactToken?: boolean,
): { matched: boolean; blameCategory?: BlameCategory; acceptedWithTypoTolerance?: boolean } {
  const rawSub = submitted.trim();
  if (!rawSub) {
    return { matched: false, blameCategory: 'missing_word' };
  }

  const normSub = normalizePtBrText(rawSub);
  for (const expected of acceptedAnswers) {
    const normExp = normalizePtBrText(expected);
    const exactRequired = Boolean(isExactToken) || isExactHistoricalToken(expected);

    if (exactRequired) {
      if (rawSub.toUpperCase() === expected.trim().toUpperCase() || normSub === normExp) {
        return { matched: true };
      }
      continue;
    }

    if (normSub === normExp) {
      return { matched: true };
    }

    if (
      normExp.length >= LEVENSHTEIN_MIN_WORD_LENGTH &&
      !normExp.includes(' ') &&
      levenshteinDistance(normSub, normExp) <= LEVENSHTEIN_MAX_DISTANCE
    ) {
      return {
        matched: true,
        acceptedWithTypoTolerance: true,
        blameCategory: 'typo',
      };
    }
  }

  const firstExpected = acceptedAnswers[0] ?? '';
  return {
    matched: false,
    blameCategory: detectBlameCategory(rawSub, firstExpected),
  };
}

/**
 * Deterministic local grader for all 8 Ape-Açu History challenge types.
 */
export function gradeChallenge(
  challenge: ChallengeDefinition,
  submission: ChallengeSubmission,
): GradingResult {
  if (challenge.challengeType !== submission.challengeType) {
    return {
      correct: false,
      score: 0,
      blameCategory: 'wrong_word',
      feedback: 'Tipo de resposta incompatível com o exercício.',
    };
  }

  switch (challenge.challengeType) {
    case 'MULTIPLE_CHOICE_CONCEPT': {
      const sub = submission as Extract<ChallengeSubmission, { challengeType: 'MULTIPLE_CHOICE_CONCEPT' }>;
      const correct = sub.selectedOptionId === challenge.payload.correctOptionId;
      return {
        correct,
        score: correct ? 1 : 0,
        feedback: correct
          ? challenge.explanation.summary
          : `${challenge.explanation.jandaiaTip} ${challenge.explanation.summary}`,
      };
    }

    case 'PRIMARY_SOURCE_ANALYSIS': {
      const sub = submission as Extract<ChallengeSubmission, { challengeType: 'PRIMARY_SOURCE_ANALYSIS' }>;
      const correct = sub.selectedOptionId === challenge.payload.correctOptionId;
      return {
        correct,
        score: correct ? 1 : 0,
        feedback: correct
          ? challenge.explanation.whySourceSaysThis
          : `${challenge.explanation.jandaiaTip} ${challenge.explanation.whySourceSaysThis}`,
      };
    }

    case 'CHRONOLOGY_ORDER': {
      const sub = submission as Extract<ChallengeSubmission, { challengeType: 'CHRONOLOGY_ORDER' }>;
      const expected = challenge.payload.expectedOrderIds;
      const submitted = sub.submittedIds;
      if (expected.length === 0) {
        return { correct: false, score: 0, feedback: 'Sequência vazia.' };
      }
      let exactPositions = 0;
      for (let i = 0; i < expected.length; i++) {
        if (submitted[i] === expected[i]) {
          exactPositions++;
        }
      }
      const correct = submitted.length === expected.length && exactPositions === expected.length;
      const score = exactPositions / expected.length;
      return {
        correct,
        score,
        feedback: correct
          ? `Cronologia histórica exata! ${challenge.explanation.summary}`
          : `Revise a ordem temporal dos marcos (${exactPositions}/${expected.length} na posição correta). ${challenge.explanation.jandaiaTip}`,
      };
    }

    case 'TERM_MATCH': {
      const sub = submission as Extract<ChallengeSubmission, { challengeType: 'TERM_MATCH' }>;
      const pairs = challenge.payload.pairs;
      let matchedCount = 0;
      for (const pair of pairs) {
        if (sub.matches[pair.id] === pair.id) {
          matchedCount++;
        }
      }
      const total = Math.max(1, pairs.length);
      const score = matchedCount / total;
      const correct = matchedCount === pairs.length;
      return {
        correct,
        score,
        feedback: correct
          ? `Vocabulário histórico consolidado! ${challenge.explanation.summary}`
          : `Você associou ${matchedCount} de ${pairs.length} pares corretamente. ${challenge.explanation.jandaiaTip}`,
      };
    }

    case 'CONCEPT_GAP_FILL': {
      const sub = submission as Extract<ChallengeSubmission, { challengeType: 'CONCEPT_GAP_FILL' }>;
      const gaps = challenge.payload.gaps;
      let matchedCount = 0;
      let typoToleranceUsed = false;
      let lastBlame: BlameCategory | undefined;

      for (let i = 0; i < gaps.length; i++) {
        const gap = gaps[i]!;
        const ans = sub.answers[i] ?? '';
        const res = matchGapAnswer(ans, gap.acceptedAnswers, gap.isExactToken);
        if (res.matched) {
          matchedCount++;
          if (res.acceptedWithTypoTolerance) {
            typoToleranceUsed = true;
          }
        } else {
          lastBlame = res.blameCategory;
        }
      }

      const total = Math.max(1, gaps.length);
      const score = matchedCount / total;
      const correct = matchedCount === gaps.length;
      return {
        correct,
        score,
        blameCategory: correct ? undefined : lastBlame,
        acceptedWithTypoTolerance: typoToleranceUsed,
        feedback: correct
          ? typoToleranceUsed
            ? `Resposta aceita (pequeno desvio ortográfico observado). ${challenge.explanation.summary}`
            : challenge.explanation.summary
          : `Você acertou ${matchedCount} de ${gaps.length} lacunas. ${challenge.explanation.jandaiaTip}`,
      };
    }

    case 'ANACHRONISM_DETECTOR': {
      const sub = submission as Extract<ChallengeSubmission, { challengeType: 'ANACHRONISM_DETECTOR' }>;
      const segOk = sub.selectedSegmentId === challenge.payload.correctSegmentId;
      const refOk = sub.selectedRefutationId === challenge.payload.correctRefutationId;
      const score = (segOk ? 0.5 : 0) + (refOk ? 0.5 : 0);
      const correct = segOk && refOk;
      return {
        correct,
        score,
        feedback: correct
          ? `Anacronismo desmontado com rigor! ${challenge.explanation.summary}`
          : !segOk
            ? `Identifique primeiro qual trecho da afirmação comete anacronismo ou mito histórico. ${challenge.explanation.jandaiaTip}`
            : `Você apontou o trecho problemático, mas falta escolher a refutação historiográfica adequada. ${challenge.explanation.summary}`,
      };
    }

    case 'HISTORIOGRAPHY_COMPARE': {
      const sub = submission as Extract<ChallengeSubmission, { challengeType: 'HISTORIOGRAPHY_COMPARE' }>;
      const statements = challenge.payload.statements;
      let matchedCount = 0;
      for (const st of statements) {
        if (sub.assignments[st.id] === st.perspectiveId) {
          matchedCount++;
        }
      }
      const total = Math.max(1, statements.length);
      const score = matchedCount / total;
      const correct = matchedCount === statements.length;
      return {
        correct,
        score,
        feedback: correct
          ? `Confronto historiográfico concluído! ${challenge.explanation.controversyNote ?? challenge.explanation.summary}`
          : `Você classificou ${matchedCount} de ${statements.length} argumentos corretamente. ${challenge.explanation.jandaiaTip}`,
      };
    }

    case 'EVIDENCE_WRITTEN_RESPONSE': {
      const sub = submission as Extract<ChallengeSubmission, { challengeType: 'EVIDENCE_WRITTEN_RESPONSE' }>;
      const raw = sub.responseText.trim();
      const norm = normalizePtBrText(raw);
      const groups = challenge.payload.requiredConceptGroups;

      if (raw.length < challenge.payload.minLength) {
        return {
          correct: false,
          score: 0,
          blameCategory: 'missing_word',
          missingConcepts: groups.map((g) => g.label),
          feedback: `Sua resposta está muito curta (mínimo ${challenge.payload.minLength} caracteres). Use as evidências do banco documental para sustentar seu argumento.`,
        };
      }

      const missingConcepts: string[] = [];
      let matchedGroups = 0;

      for (const group of groups) {
        const hit = group.keywords.some((kw) => {
          const normKw = normalizePtBrText(kw);
          if (!normKw) return false;
          if (norm.includes(normKw)) return true;
          // For single long keywords, allow Levenshtein <= 1 across words in response
          if (!normKw.includes(' ') && normKw.length >= LEVENSHTEIN_MIN_WORD_LENGTH) {
            return norm.split(' ').some((w) => w.length >= 5 && levenshteinDistance(w, normKw) <= 1);
          }
          return false;
        });
        if (hit) {
          matchedGroups++;
        } else {
          missingConcepts.push(group.label);
        }
      }

      const total = Math.max(1, groups.length);
      const score = matchedGroups / total;
      const correct = matchedGroups === groups.length;

      return {
        correct,
        score,
        missingConcepts: correct ? undefined : missingConcepts,
        feedback: correct
          ? `Excelente argumentação baseada em evidências! ${challenge.explanation.summary}`
          : `Seu argumento cobriu ${matchedGroups} de ${groups.length} eixos conceituais. Faltou articular: ${missingConcepts.join(', ')}. ${challenge.explanation.jandaiaTip}`,
      };
    }
  }
}

/**
 * Applies the 0.6 mistake recycling rule (Section 6.2 #3): when score >= 0.6 on
 * PRIMARY_SOURCE_ANALYSIS, CONCEPT_GAP_FILL, or EVIDENCE_WRITTEN_RESPONSE, creates
 * a focused PAST_MISTAKE variant preserving original quotes and dates intact.
 */
export function adaptMistakeChallenge(
  challenge: ChallengeDefinition,
  lastScore: number,
): ChallengeDefinition {
  const cloned: ChallengeDefinition = structuredClone(challenge);
  cloned.indicatorType = 'PAST_MISTAKE';

  if (lastScore < RECYCLE_SIMILARITY_THRESHOLD) {
    return cloned;
  }

  if (cloned.challengeType === 'PRIMARY_SOURCE_ANALYSIS') {
    const correctOpt = cloned.payload.options.find(
      (o) => o.id === cloned.payload.correctOptionId,
    );
    const otherOpt = cloned.payload.options.find(
      (o) => o.id !== cloned.payload.correctOptionId,
    );
    if (correctOpt && otherOpt) {
      cloned.payload.options = [correctOpt, otherOpt].sort((a, b) => a.id.localeCompare(b.id));
    }
    cloned.payload.highlightedExcerpt = cloned.payload.excerpt;
  } else if (cloned.challengeType === 'CONCEPT_GAP_FILL') {
    cloned.payload.gaps = cloned.payload.gaps.map((g) => {
      const correctWord = g.acceptedAnswers[0] ?? '';
      const distractor = g.wordBankOptions.find(
        (opt) => normalizePtBrText(opt) !== normalizePtBrText(correctWord),
      );
      return {
        ...g,
        wordBankOptions: distractor ? [correctWord, distractor] : [correctWord],
      };
    });
  } else if (cloned.challengeType === 'EVIDENCE_WRITTEN_RESPONSE') {
    const requiredLabels = cloned.payload.requiredConceptGroups.map((g) => g.label).join('; ');
    cloned.payload.focusedHint = `Retomada focada (Jandaia): inclua explicitamente os eixos: ${requiredLabels}.`;
  }

  return cloned;
}
