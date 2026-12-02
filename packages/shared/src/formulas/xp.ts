import type { NodeState } from '../types/curriculum';
import type { SessionType } from '../types/lesson';

export const XP_CONSTANTS = {
  LESSON_BASE: 10,
  UNIT_REVIEW_BASE: 20,
  LEGENDARY_BASE: 40,
  COMPLETED_REPEAT_BASE: 5,
  PRACTICE_HUB_BASE: 20,
  GLOSSARY_FIRST_TODAY: 10,
  GLOSSARY_REPEAT_TODAY: 5,
  EARNBACK_BASE: 10,
  PLACEMENT_BASE: 20,
  UNIT_TEST_BASE: 20,
  COMBO_BONUS_CAP: 5,
  BOOST_MULTIPLIER: 2,
  XP_BOOST_15_DURATION_MS: 900_000,
  GENERAL_XP_BOOST_DURATION_MS: 1_800_000,
} as const;

export interface BaseXpInput {
  sessionType: SessionType;
  nodePreviousState?: NodeState | null;
  isGlossaryRepeatToday?: boolean;
  failed?: boolean;
}

/**
 * Returns the deterministic base XP for a completed session.
 */
export function getBaseXpForSession(input: BaseXpInput): number {
  if (input.failed) {
    return 0;
  }

  switch (input.sessionType) {
    case 'LESSON':
      if (input.nodePreviousState === 'passed' || input.nodePreviousState === 'legendary') {
        return XP_CONSTANTS.COMPLETED_REPEAT_BASE;
      }
      return XP_CONSTANTS.LESSON_BASE;
    case 'UNIT_REVIEW':
      return XP_CONSTANTS.UNIT_REVIEW_BASE;
    case 'LEGENDARY':
      if (input.nodePreviousState === 'legendary') {
        return XP_CONSTANTS.COMPLETED_REPEAT_BASE;
      }
      return XP_CONSTANTS.LEGENDARY_BASE;
    case 'MISTAKES_REVIEW':
    case 'TARGET_PRACTICE':
    case 'UNIT_REWIND':
    case 'PRIMARY_SOURCE_PRACTICE':
      return XP_CONSTANTS.PRACTICE_HUB_BASE;
    case 'GLOSSARY_MATCH':
      return input.isGlossaryRepeatToday
        ? XP_CONSTANTS.GLOSSARY_REPEAT_TODAY
        : XP_CONSTANTS.GLOSSARY_FIRST_TODAY;
    case 'EARNBACK':
      return XP_CONSTANTS.EARNBACK_BASE;
    case 'PLACEMENT':
    case 'UNIT_TEST':
      return XP_CONSTANTS.UNIT_TEST_BASE;
  }
}

export interface BonusXpInput {
  maxInLessonStreak: number;
  challengeCount: number;
  completedWithHeartsRemaining: boolean;
  enableBonusPoints?: boolean;
}

/**
 * Combo bonus formula: Math.ceil(5 * maxInLessonStreak / challenges.length), capped at 5 XP.
 */
export function calculateBonusXp(input: BonusXpInput): number {
  const enableBonusPoints = input.enableBonusPoints ?? true;
  if (
    !enableBonusPoints ||
    !input.completedWithHeartsRemaining ||
    input.challengeCount <= 0 ||
    input.maxInLessonStreak <= 0
  ) {
    return 0;
  }

  const rawBonus = Math.ceil((XP_CONSTANTS.COMBO_BONUS_CAP * input.maxInLessonStreak) / input.challengeCount);
  return Math.max(0, Math.min(XP_CONSTANTS.COMBO_BONUS_CAP, rawBonus));
}

export interface SessionXpCalculationInput extends BaseXpInput {
  maxInLessonStreak: number;
  challengeCount: number;
  completedWithHeartsRemaining: boolean;
  enableBonusPoints?: boolean;
  boostExpiresAtMs?: number | null;
  nowMs?: number;
}

export interface SessionXpResult {
  baseXp: number;
  bonusXp: number;
  boostApplied: boolean;
  multiplier: 1 | 2;
  totalXp: number;
}

/**
 * Computes total session XP including base XP, combo bonus, and active 2x boost.
 */
export function calculateSessionXp(input: SessionXpCalculationInput): SessionXpResult {
  if (input.failed || !input.completedWithHeartsRemaining) {
    return {
      baseXp: 0,
      bonusXp: 0,
      boostApplied: false,
      multiplier: 1,
      totalXp: 0,
    };
  }

  const baseXp = getBaseXpForSession(input);
  const bonusXp = calculateBonusXp({
    maxInLessonStreak: input.maxInLessonStreak,
    challengeCount: input.challengeCount,
    completedWithHeartsRemaining: input.completedWithHeartsRemaining,
    enableBonusPoints: input.enableBonusPoints,
  });

  const nowMs = input.nowMs ?? Date.now();
  const hasXpBoost =
    input.boostExpiresAtMs !== null &&
    input.boostExpiresAtMs !== undefined &&
    input.boostExpiresAtMs > nowMs;

  const multiplier: 1 | 2 = hasXpBoost ? XP_CONSTANTS.BOOST_MULTIPLIER : 1;
  const totalXp = (baseXp + bonusXp) * multiplier;

  return {
    baseXp,
    bonusXp,
    boostApplied: hasXpBoost,
    multiplier,
    totalXp,
  };
}
