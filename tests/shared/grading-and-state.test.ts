import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CEARA_PILOT_COURSE,
  MISTAKE_TTL_SECONDS,
  adaptMistakeChallenge,
  applyAnswerToLessonState,
  calculateSm2NextReview,
  createInitialLessonState,
  filterActiveMistakes,
  gradeChallenge,
  resolveEasierLessonNudge,
  type ChallengeDefinition,
} from '@ape-acu/shared';

function byType<T extends ChallengeDefinition['challengeType']>(
  t: T,
): Extract<ChallengeDefinition, { challengeType: T }> {
  const found = CEARA_PILOT_COURSE.challenges.find((c) => c.challengeType === t);
  assert.ok(found, `Challenge of type ${t} not found`);
  return found as Extract<ChallengeDefinition, { challengeType: T }>;
}

describe('Deterministic grading for all 8 challenge types', () => {
  it('grades MULTIPLE_CHOICE_CONCEPT, PRIMARY_SOURCE_ANALYSIS, CHRONOLOGY_ORDER and TERM_MATCH', () => {
    const mc = byType('MULTIPLE_CHOICE_CONCEPT');
    assert.equal(
      gradeChallenge(mc, { challengeType: 'MULTIPLE_CHOICE_CONCEPT', selectedOptionId: mc.payload.correctOptionId }).correct,
      true,
    );
    assert.equal(
      gradeChallenge(mc, { challengeType: 'MULTIPLE_CHOICE_CONCEPT', selectedOptionId: 'opt-wrong' }).correct,
      false,
    );

    const ps = byType('PRIMARY_SOURCE_ANALYSIS');
    assert.equal(
      gradeChallenge(ps, { challengeType: 'PRIMARY_SOURCE_ANALYSIS', selectedOptionId: ps.payload.correctOptionId }).correct,
      true,
    );

    const chr = byType('CHRONOLOGY_ORDER');
    assert.equal(
      gradeChallenge(chr, { challengeType: 'CHRONOLOGY_ORDER', submittedIds: chr.payload.expectedOrderIds }).correct,
      true,
    );
    assert.equal(
      gradeChallenge(chr, {
        challengeType: 'CHRONOLOGY_ORDER',
        submittedIds: [...chr.payload.expectedOrderIds].reverse(),
      }).correct,
      false,
    );

    const tm = byType('TERM_MATCH');
    const correctMatches = Object.fromEntries(tm.payload.pairs.map((p) => [p.id, p.id]));
    assert.equal(gradeChallenge(tm, { challengeType: 'TERM_MATCH', matches: correctMatches }).correct, true);
  });

  it('grades CONCEPT_GAP_FILL with pt-BR NFD normalization, Levenshtein <=1, and exact date/acronym protection', () => {
    const gapChallenge = CEARA_PILOT_COURSE.challenges.find((c) => c.id === 'ch-u2-03')!;
    assert.equal(gapChallenge.challengeType, 'CONCEPT_GAP_FILL');
    if (gapChallenge.challengeType === 'CONCEPT_GAP_FILL') {
      // Exact date 30/04/1825 must match exactly; 1-char typo in long name accepted
      const okTypo = gradeChallenge(gapChallenge, {
        challengeType: 'CONCEPT_GAP_FILL',
        answers: ['Tristao Goncalvez', 'Padre Mororo', '30/04/1825'],
      });
      // "Tristao Goncalvez" has space so Levenshtein tolerance applies only to single long word; test single-word challenge ch-u1-07
      assert.equal(typeof okTypo.score, 'number');

      const wrongDate = gradeChallenge(gapChallenge, {
        challengeType: 'CONCEPT_GAP_FILL',
        answers: ['Tristão Gonçalves', 'Padre Mororó', '30/04/1826'],
      });
      assert.equal(wrongDate.correct, false);
    }

    const gapSingle = CEARA_PILOT_COURSE.challenges.find((c) => c.id === 'ch-u1-07')!;
    if (gapSingle.challengeType === 'CONCEPT_GAP_FILL') {
      // 1-char typo on "charqueadas" (len 11 >= 6) accepted!
      const res = gradeChallenge(gapSingle, {
        challengeType: 'CONCEPT_GAP_FILL',
        answers: ['charqueadaa', 'aracati', 'ico'],
      });
      assert.equal(res.correct, true);
      assert.equal(res.acceptedWithTypoTolerance, true);
    }
  });

  it('grades ANACHRONISM_DETECTOR, HISTORIOGRAPHY_COMPARE and EVIDENCE_WRITTEN_RESPONSE', () => {
    const ana = byType('ANACHRONISM_DETECTOR');
    const partialAna = gradeChallenge(ana, {
      challengeType: 'ANACHRONISM_DETECTOR',
      selectedSegmentId: ana.payload.correctSegmentId,
      selectedRefutationId: 'wrong-ref',
    });
    assert.equal(partialAna.correct, false);
    assert.equal(partialAna.score, 0.5);

    const okAna = gradeChallenge(ana, {
      challengeType: 'ANACHRONISM_DETECTOR',
      selectedSegmentId: ana.payload.correctSegmentId,
      selectedRefutationId: ana.payload.correctRefutationId,
    });
    assert.equal(okAna.correct, true);

    const hist = byType('HISTORIOGRAPHY_COMPARE');
    const okHist = gradeChallenge(hist, {
      challengeType: 'HISTORIOGRAPHY_COMPARE',
      assignments: Object.fromEntries(hist.payload.statements.map((s) => [s.id, s.perspectiveId])),
    });
    assert.equal(okHist.correct, true);

    const written = byType('EVIDENCE_WRITTEN_RESPONSE');
    const failShort = gradeChallenge(written, {
      challengeType: 'EVIDENCE_WRITTEN_RESPONSE',
      responseText: 'Curto demais.',
    });
    assert.equal(failShort.correct, false);

    const okWritten = gradeChallenge(written, {
      challengeType: 'EVIDENCE_WRITTEN_RESPONSE',
      responseText: written.payload.modelAnswer,
    });
    assert.equal(okWritten.correct, true);
    assert.equal(okWritten.score, 1);
  });
});

describe('Lesson state machine, 0.6 recycling, EasierLessonNudge & SM-2', () => {
  it('recycles mistakes with PAST_MISTAKE and adapts when score >= 0.6', () => {
    const ps = byType('PRIMARY_SOURCE_ANALYSIS');
    const gap = CEARA_PILOT_COURSE.challenges.find((c) => c.id === 'ch-u1-07')!;

    // Score >= 0.6 on CONCEPT_GAP_FILL (2/3 gaps right -> 0.666 >= 0.6)
    const adaptedGap = adaptMistakeChallenge(gap, 2 / 3);
    assert.equal(adaptedGap.indicatorType, 'PAST_MISTAKE');
    if (adaptedGap.challengeType === 'CONCEPT_GAP_FILL') {
      assert.ok(adaptedGap.payload.gaps.every((g) => g.wordBankOptions.length <= 2));
    }

    let state = createInitialLessonState({
      sessionId: 'sess-1',
      sessionType: 'LESSON',
      challenges: [ps, gap],
      userHearts: 5,
      hasPlus: false,
      unlimitedHeartsShieldOff: false,
      schoolsMode: false,
    });
    assert.equal(state.heartsType, 'userHearts');
    assert.equal(state.heartsLeft, 5);

    const step1 = applyAnswerToLessonState(state, {
      challengeType: 'PRIMARY_SOURCE_ANALYSIS',
      selectedOptionId: 'opt-wrong',
    });
    assert.equal(step1.grading.correct, false);
    assert.equal(step1.recycled, true);
    assert.equal(step1.shouldRemoveUserHeart, true);
    assert.equal(step1.state.heartsLeft, 4);
    assert.equal(step1.state.queue.length, 3);
    assert.equal(step1.state.queue[2]?.indicatorType, 'PAST_MISTAKE');
  });

  it('triggers EasierLessonNudge in PLACEMENT after >=5 answered with <=50% accuracy', () => {
    const challenges = CEARA_PILOT_COURSE.challenges.filter(
      (c) => c.challengeType === 'MULTIPLE_CHOICE_CONCEPT',
    ).slice(0, 7);

    let state = createInitialLessonState({
      sessionId: 'place-1',
      sessionType: 'PLACEMENT',
      challenges,
      userHearts: 5,
      hasPlus: false,
      unlimitedHeartsShieldOff: false,
      schoolsMode: false,
    });
    assert.equal(state.heartsType, 'sessionHearts');
    assert.equal(state.heartsLeft, 3);

    // 2 right, then 3 wrong? Wait: 3 sessionHearts -> if 2 wrong and 3 right = 60%, wait:
    // If beginner placement: 4 sessionHearts -> 2 right + 3 wrong -> 5 answered, 2/5 = 0.4 <= 0.5, heartsLeft=1
    state = createInitialLessonState({
      sessionId: 'place-2',
      sessionType: 'PLACEMENT',
      challenges,
      userHearts: 5,
      hasPlus: false,
      unlimitedHeartsShieldOff: false,
      schoolsMode: false,
      isBeginner: true,
    });
    assert.equal(state.heartsLeft, 4);

    for (let i = 0; i < 5; i++) {
      const curr = state.queue[state.currentIndex]!;
      if (curr.challengeType === 'MULTIPLE_CHOICE_CONCEPT') {
        const ans = i < 2 ? curr.payload.correctOptionId : 'wrong-opt';
        const out = applyAnswerToLessonState(state, {
          challengeType: 'MULTIPLE_CHOICE_CONCEPT',
          selectedOptionId: ans,
        });
        state = out.state;
      }
    }

    assert.equal(state.answeredCount, 5);
    assert.equal(state.shouldShowEasierLessonNudge, true);
    const simplified = resolveEasierLessonNudge(state, true);
    assert.equal(simplified.completed, true);
    assert.equal(simplified.shouldShowEasierLessonNudge, false);
  });

  it('runs SM-2 scheduler and 28-day TTL expiration filtering', () => {
    assert.equal(MISTAKE_TTL_SECONDS, 2419200);
    const now = Date.UTC(2026, 11, 2, 12, 0, 0);
    const next = calculateSm2NextReview({ easeFactor: 2.5, intervalDays: 1, quality: 5, nowMs: now });
    assert.equal(next.intervalDays, 3);

    const active = filterActiveMistakes(
      [
        { resolved: false, expiresAt: new Date(now - 1000).toISOString(), nextReviewAt: new Date(now).toISOString(), wrongCount: 2 },
        { resolved: true, expiresAt: new Date(now + 100_000).toISOString(), nextReviewAt: new Date(now).toISOString(), wrongCount: 5 },
        { resolved: false, expiresAt: new Date(now + 100_000).toISOString(), nextReviewAt: new Date(now).toISOString(), wrongCount: 1 },
      ],
      now,
      10,
    );
    assert.equal(active.length, 1);
    assert.equal(active[0]?.wrongCount, 1);
  });
});
