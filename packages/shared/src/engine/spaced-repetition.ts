export const MISTAKE_TTL_DAYS = 28;
export const MISTAKE_TTL_SECONDS = MISTAKE_TTL_DAYS * 86400; // 2419200s
export const MISTAKE_REVIEW_LIMIT_DEFAULT = 10;
export const MISTAKE_REVIEW_LIMIT_MAX = 30;

export interface Sm2ReviewInput {
  easeFactor: number;
  intervalDays: number;
  quality: number; // 0..5 (5 = clean recall, 2 = failed)
  nowMs?: number;
}

export interface Sm2ReviewOutput {
  easeFactor: number;
  intervalDays: number;
  nextReviewAt: string;
}

/**
 * Simplified SM-2 scheduler used transparently in SQLite for spaced repetition of CL-001..CL-030.
 */
export function calculateSm2NextReview(input: Sm2ReviewInput): Sm2ReviewOutput {
  const nowMs = input.nowMs ?? Date.now();
  const q = Math.max(0, Math.min(5, Math.round(input.quality)));

  let easeFactor = input.easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  easeFactor = Math.max(1.3, Number(easeFactor.toFixed(2)));

  let intervalDays: number;
  if (q < 3) {
    intervalDays = 1;
  } else if (input.intervalDays <= 1) {
    intervalDays = 3;
  } else {
    intervalDays = Math.min(60, Math.round(input.intervalDays * easeFactor));
  }

  const nextReviewAt = new Date(nowMs + intervalDays * 86_400_000).toISOString();
  return {
    easeFactor,
    intervalDays,
    nextReviewAt,
  };
}

export function computeMistakeExpiresAt(nowMs: number = Date.now()): string {
  return new Date(nowMs + MISTAKE_TTL_SECONDS * 1000).toISOString();
}

export interface MistakeItemBase {
  resolved: boolean;
  expiresAt: string;
  nextReviewAt: string;
  wrongCount: number;
}

export function filterActiveMistakes<T extends MistakeItemBase>(
  mistakes: T[],
  nowMs: number = Date.now(),
  limit: number = MISTAKE_REVIEW_LIMIT_DEFAULT,
): T[] {
  const safeLimit = Math.max(1, Math.min(MISTAKE_REVIEW_LIMIT_MAX, limit));
  return mistakes
    .filter((m) => !m.resolved && Date.parse(m.expiresAt) > nowMs)
    .sort((a, b) => {
      const reviewDiff = Date.parse(a.nextReviewAt) - Date.parse(b.nextReviewAt);
      if (reviewDiff !== 0) return reviewDiff;
      return b.wrongCount - a.wrongCount;
    })
    .slice(0, safeLimit);
}
