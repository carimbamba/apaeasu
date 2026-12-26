import type {
  ChallengeAttemptResult,
  ChallengeDefinition,
  ChallengeSubmission,
  GradingResult,
  HeartsType,
  LessonSessionRuntimeState,
  SessionType,
} from '../types/lesson';
import { adaptMistakeChallenge, gradeChallenge } from './grading';

export const EASIER_LESSON_NUDGE_MIN_ANSWERED = 5;
export const EASIER_LESSON_NUDGE_ACCURACY_THRESHOLD = 0.5;
export const MAX_RECYCLE_ATTEMPTS = 3;

export interface CreateLessonStateParams {
  sessionId: string;
  sessionType: SessionType;
  challenges: ChallengeDefinition[];
  userHearts: number;
  maxHearts?: number;
  hasPlus: boolean;
  unlimitedHeartsShieldOff: boolean;
  schoolsMode: boolean;
  isBeginner?: boolean;
  isFinalLevel?: boolean;
}

export function isTestSessionType(sessionType: SessionType): boolean {
  return sessionType === 'UNIT_TEST' || sessionType === 'PLACEMENT';
}

export function resolveSessionHeartsConfig(params: {
  sessionType: SessionType;
  userHearts: number;
  maxHearts?: number;
  hasPlus: boolean;
  unlimitedHeartsShieldOff: boolean;
  schoolsMode: boolean;
  isBeginner?: boolean;
  isFinalLevel?: boolean;
}): { heartsType: HeartsType; heartsLeft: number; maxHearts: number } {
  const maxHearts = params.maxHearts ?? 5;

  if (
    params.sessionType === 'MISTAKES_REVIEW' ||
    params.sessionType === 'UNIT_REVIEW' ||
    params.sessionType === 'UNIT_REWIND' ||
    params.sessionType === 'EARNBACK'
  ) {
    return { heartsType: 'unlimitedHearts', heartsLeft: maxHearts, maxHearts };
  }

  if (params.sessionType === 'UNIT_TEST') {
    return { heartsType: 'sessionHearts', heartsLeft: 5, maxHearts: 5 };
  }

  if (params.sessionType === 'PLACEMENT') {
    if (params.isBeginner && !params.isFinalLevel) {
      return { heartsType: 'sessionHearts', heartsLeft: 4, maxHearts: 4 };
    }
    return { heartsType: 'sessionHearts', heartsLeft: 3, maxHearts: 3 };
  }

  if ((params.hasPlus && !params.unlimitedHeartsShieldOff) || params.schoolsMode) {
    return { heartsType: 'unlimitedHearts', heartsLeft: maxHearts, maxHearts };
  }

  return {
    heartsType: 'userHearts',
    heartsLeft: Math.max(0, Math.min(maxHearts, params.userHearts)),
    maxHearts,
  };
}

export function createInitialLessonState(
  params: CreateLessonStateParams,
): LessonSessionRuntimeState {
  const heartsCfg = resolveSessionHeartsConfig(params);
  const queue = params.challenges.map((c) => ({
    ...c,
    indicatorType: c.indicatorType ?? 'NORMAL',
  }));

  return {
    sessionId: params.sessionId,
    sessionType: params.sessionType,
    heartsType: heartsCfg.heartsType,
    heartsLeft: heartsCfg.heartsLeft,
    maxHearts: heartsCfg.maxHearts,
    queue,
    currentIndex: 0,
    subsectionEndIndex: queue.length,
    currentInLessonStreak: 0,
    maxInLessonStreak: 0,
    answeredCount: 0,
    correctCount: 0,
    attemptsByChallengeId: {},
    mistakeChallengeIds: [],
    results: [],
    nudgeTriggered: false,
    shouldShowEasierLessonNudge: false,
    failed: false,
    emptyHeartsInterrupted: false,
    completed: queue.length === 0,
  };
}

export interface AnswerTransitionOutput {
  state: LessonSessionRuntimeState;
  grading: GradingResult;
  recycled: boolean;
  shouldRemoveUserHeart: boolean;
}

/**
 * Pure state machine transition when the student submits an answer in an active lesson.
 */
export function applyAnswerToLessonState(
  prevState: LessonSessionRuntimeState,
  submission: ChallengeSubmission,
): AnswerTransitionOutput {
  if (prevState.completed || prevState.failed || prevState.emptyHeartsInterrupted) {
    throw new Error('Cannot apply answer to a finished or interrupted lesson state.');
  }

  const challenge = prevState.queue[prevState.currentIndex];
  if (!challenge) {
    throw new Error(`No challenge at queue index ${prevState.currentIndex}.`);
  }

  const grading = gradeChallenge(challenge, submission);
  const nextAttempts = (prevState.attemptsByChallengeId[challenge.id] ?? 0) + 1;

  const attemptsByChallengeId = {
    ...prevState.attemptsByChallengeId,
    [challenge.id]: nextAttempts,
  };

  const answeredCount = prevState.answeredCount + 1;
  let correctCount = prevState.correctCount;
  let currentInLessonStreak = prevState.currentInLessonStreak;
  let maxInLessonStreak = prevState.maxInLessonStreak;
  let heartsLeft = prevState.heartsLeft;
  const mistakeChallengeIds = [...prevState.mistakeChallengeIds];
  const queue = [...prevState.queue];
  let subsectionEndIndex = prevState.subsectionEndIndex;
  let recycled = false;
  let shouldRemoveUserHeart = false;
  let failed = false;
  let emptyHeartsInterrupted = false;
  let nudgeTriggered = prevState.nudgeTriggered;
  let shouldShowEasierLessonNudge = false;

  const attemptRecord: ChallengeAttemptResult = {
    challengeId: challenge.id,
    challengeType: challenge.challengeType,
    claimId: challenge.claimId,
    bnccCode: challenge.bnccCode,
    correct: grading.correct,
    score: grading.score,
    attempts: nextAttempts,
    indicatorType: challenge.indicatorType ?? 'NORMAL',
    submission,
  };

  if (grading.correct) {
    correctCount += 1;
    currentInLessonStreak += 1;
    maxInLessonStreak = Math.max(maxInLessonStreak, currentInLessonStreak);
  } else {
    currentInLessonStreak = 0;
    if (!mistakeChallengeIds.includes(challenge.id)) {
      mistakeChallengeIds.push(challenge.id);
    }

    if (prevState.heartsType === 'sessionHearts') {
      heartsLeft = Math.max(0, prevState.heartsLeft - 1);
      if (heartsLeft <= 0) {
        failed = true;
      }
    } else if (prevState.heartsType === 'userHearts') {
      heartsLeft = Math.max(0, prevState.heartsLeft - 1);
      shouldRemoveUserHeart = true;
      if (heartsLeft <= 0) {
        emptyHeartsInterrupted = true;
      }
    }

    // Recycle mistake at end of current subsection for non-test sessions (< 3 attempts)
    const canContinueAfterError = !failed && !emptyHeartsInterrupted;
    if (
      canContinueAfterError &&
      !isTestSessionType(prevState.sessionType) &&
      nextAttempts < MAX_RECYCLE_ATTEMPTS
    ) {
      const recycledChallenge = adaptMistakeChallenge(challenge, grading.score);
      const insertAt = Math.max(prevState.currentIndex + 1, Math.min(subsectionEndIndex, queue.length));
      queue.splice(insertAt, 0, recycledChallenge);
      subsectionEndIndex = insertAt + 1;
      recycled = true;
    }

    // EasierLessonNudge for PLACEMENT after >= 5 answered with accuracy <= 0.5
    if (
      prevState.sessionType === 'PLACEMENT' &&
      !nudgeTriggered &&
      answeredCount >= EASIER_LESSON_NUDGE_MIN_ANSWERED &&
      correctCount / answeredCount <= EASIER_LESSON_NUDGE_ACCURACY_THRESHOLD
    ) {
      nudgeTriggered = true;
      shouldShowEasierLessonNudge = true;
    }
  }

  const nextIndex = prevState.currentIndex + 1;
  const completed = !failed && !emptyHeartsInterrupted && nextIndex >= queue.length;

  return {
    state: {
      ...prevState,
      heartsLeft,
      queue,
      currentIndex: completed ? queue.length : nextIndex,
      subsectionEndIndex,
      currentInLessonStreak,
      maxInLessonStreak,
      answeredCount,
      correctCount,
      attemptsByChallengeId,
      mistakeChallengeIds,
      results: [...prevState.results, attemptRecord],
      nudgeTriggered,
      shouldShowEasierLessonNudge,
      failed,
      emptyHeartsInterrupted,
      completed,
    },
    grading,
    recycled,
    shouldRemoveUserHeart,
  };
}

export function resolveEasierLessonNudge(
  state: LessonSessionRuntimeState,
  acceptSimplifyToUnit1: boolean,
): LessonSessionRuntimeState {
  if (!acceptSimplifyToUnit1) {
    return {
      ...state,
      shouldShowEasierLessonNudge: false,
    };
  }
  return {
    ...state,
    shouldShowEasierLessonNudge: false,
    completed: true,
    failed: false,
  };
}
