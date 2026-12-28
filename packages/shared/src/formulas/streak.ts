import type { XpGoal } from '../types/user';

export const DAILY_GOAL_PRESETS: readonly XpGoal[] = [10, 20, 30, 50] as const;
export const DAY_WINDOW_SECONDS = 86400;
export const STREAK_REPAIR_WINDOW_MS = 48 * 3600 * 1000;
export const DEFAULT_TIMEZONE_OFFSET = '-300';
export const FALLBACK_TIMEZONE_OFFSET = '-500';

/**
 * Converts JS Date.getTimezoneOffset() minutes (positive west of UTC, e.g. 180 for Fortaleza/Brasília UTC-3)
 * into the HHMM offset string expected by parseOffsetHours (e.g. "-300").
 */
export function formatTimezoneOffsetFromMinutes(offsetMinutesWest: number): string {
  if (!Number.isFinite(offsetMinutesWest)) {
    return DEFAULT_TIMEZONE_OFFSET;
  }
  const rounded = Math.round(offsetMinutesWest);
  const sign = rounded > 0 ? '-' : '+';
  const abs = Math.abs(rounded);
  const hours = Math.trunc(abs / 60);
  const minutes = abs % 60;
  if (hours > 14 || minutes >= 60) {
    return DEFAULT_TIMEZONE_OFFSET;
  }
  return `${sign}${hours}${String(minutes).padStart(2, '0')}`;
}

/**
 * Detects the device/browser local timezone offset in HHMM format, falling back to BRT ("-300").
 */
export function detectLocalTimezoneOffset(): string {
  try {
    return formatTimezoneOffsetFromMinutes(new Date().getTimezoneOffset());
  } catch {
    return DEFAULT_TIMEZONE_OFFSET;
  }
}

/**
 * Parses an offset string like "-300", "-500", "+0200", "-0330" into decimal hours.
 * Falls back to -5 hours if invalid.
 */
export function parseOffsetHours(offsetStr: string | null | undefined): number {
  if (!offsetStr || typeof offsetStr !== 'string') {
    return -5;
  }
  const trimmed = offsetStr.trim();
  const match = /^([+-]?)(\d{1,4})$/.exec(trimmed);
  if (!match) {
    return -5;
  }
  const sign = match[1] === '-' ? -1 : 1;
  const digits = match[2] ?? '';
  const numeric = Number(digits);
  if (!Number.isFinite(numeric)) {
    return -5;
  }
  if (digits.length <= 2 && numeric <= 14) {
    return sign * numeric;
  }
  const hours = Math.trunc(numeric / 100);
  const minutes = numeric % 100;
  if (hours > 14 || minutes >= 60) {
    return -5;
  }
  return sign * (hours + minutes / 60);
}

/**
 * Computes YYYY-MM-DD local date key using exact 86400s day windows in user's timezoneOffset.
 */
export function getLocalDateKey(unixMs: number, timezoneOffset: string): string {
  const offsetHours = parseOffsetHours(timezoneOffset);
  const localSeconds = Math.floor(unixMs / 1000) + Math.round(offsetHours * 3600);
  const dayIndex = Math.floor(localSeconds / DAY_WINDOW_SECONDS);
  const utcDay = new Date(dayIndex * DAY_WINDOW_SECONDS * 1000);
  const y = utcDay.getUTCFullYear();
  const m = String(utcDay.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcDay.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dateKeyToDayIndex(dateKey: string): number {
  const [yStr, mStr, dStr] = dateKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  return Math.floor(Date.UTC(y, m - 1, d) / (DAY_WINDOW_SECONDS * 1000));
}

export function dayIndexToDateKey(dayIndex: number): string {
  const dt = new Date(dayIndex * DAY_WINDOW_SECONDS * 1000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDateKeys(fromDateKey: string, toDateKey: string): number {
  return dateKeyToDayIndex(toDateKey) - dateKeyToDayIndex(fromDateKey);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  return dayIndexToDateKey(dateKeyToDayIndex(dateKey) + days);
}

/**
 * Returns the end-of-day UTC timestamp (ms) for a local YYYY-MM-DD in the user's timezoneOffset.
 */
export function getEndOfLocalDayMs(dateKey: string, timezoneOffset: string): number {
  const offsetHours = parseOffsetHours(timezoneOffset);
  const endLocalSeconds = (dateKeyToDayIndex(dateKey) + 1) * DAY_WINDOW_SECONDS - 1;
  const utcSeconds = endLocalSeconds - Math.round(offsetHours * 3600);
  return utcSeconds * 1000;
}

/**
 * Returns the number of earnback sessions required to repair a lost streak.
 */
export function getRequiredRepairSessions(previousStreak: number): number {
  if (previousStreak <= 10) return 3;
  if (previousStreak <= 30) return 4;
  if (previousStreak <= 100) return 5;
  return 6;
}

export function isStreakRepairEligible(
  previousStreak: number,
  lostAtMs: number | null,
  nowMs: number,
): boolean {
  if (previousStreak < 3 || lostAtMs === null) {
    return false;
  }
  const elapsed = nowMs - lostAtMs;
  return elapsed >= 0 && elapsed <= STREAK_REPAIR_WINDOW_MS;
}

export interface FreezeInventoryCandidate {
  id: number;
  itemId: 'society_streak_freeze' | 'streak_freeze';
  quantity: number;
  purchasedAtMs: number;
}

export interface StreakEvaluationInput {
  currentStreak: number;
  longestStreak: number;
  previousStreak: number;
  lastValidStreakDate: string | null;
  timezoneOffset: string;
  nowMs: number;
  gainedXpToday: number;
  availableFreezes: FreezeInventoryCandidate[];
}

export interface StreakEvaluationResult {
  todayKey: string;
  currentStreak: number;
  longestStreak: number;
  previousStreak: number;
  lastValidStreakDate: string | null;
  streakExtended: boolean;
  streakLost: boolean;
  consumedFreezeIds: Array<{ inventoryId: number; itemId: 'society_streak_freeze' | 'streak_freeze'; units: number }>;
  frozenDateKeys: string[];
}

/**
 * Evaluates daily streak extension, day rollover in timezoneOffset, and priority consumption
 * of freezes (society_streak_freeze before streak_freeze, purchased <= end of lastValidStreakDate).
 */
export function evaluateStreakUpdate(input: StreakEvaluationInput): StreakEvaluationResult {
  const todayKey = getLocalDateKey(input.nowMs, input.timezoneOffset);

  if (input.gainedXpToday < 1) {
    return {
      todayKey,
      currentStreak: input.currentStreak,
      longestStreak: input.longestStreak,
      previousStreak: input.previousStreak,
      lastValidStreakDate: input.lastValidStreakDate,
      streakExtended: false,
      streakLost: false,
      consumedFreezeIds: [],
      frozenDateKeys: [],
    };
  }

  if (!input.lastValidStreakDate) {
    const nextStreak = 1;
    return {
      todayKey,
      currentStreak: nextStreak,
      longestStreak: Math.max(input.longestStreak, nextStreak),
      previousStreak: input.previousStreak,
      lastValidStreakDate: todayKey,
      streakExtended: true,
      streakLost: false,
      consumedFreezeIds: [],
      frozenDateKeys: [],
    };
  }

  const daysDiff = diffDateKeys(input.lastValidStreakDate, todayKey);

  if (daysDiff <= 0) {
    return {
      todayKey,
      currentStreak: Math.max(1, input.currentStreak),
      longestStreak: Math.max(input.longestStreak, Math.max(1, input.currentStreak)),
      previousStreak: input.previousStreak,
      lastValidStreakDate: input.lastValidStreakDate,
      streakExtended: false,
      streakLost: false,
      consumedFreezeIds: [],
      frozenDateKeys: [],
    };
  }

  if (daysDiff === 1) {
    const nextStreak = input.currentStreak + 1;
    return {
      todayKey,
      currentStreak: nextStreak,
      longestStreak: Math.max(input.longestStreak, nextStreak),
      previousStreak: input.previousStreak,
      lastValidStreakDate: todayKey,
      streakExtended: true,
      streakLost: false,
      consumedFreezeIds: [],
      frozenDateKeys: [],
    };
  }

  // daysDiff > 1: check gap = daysDiff - 1 missed days
  const gap = daysDiff - 1;
  const lastActiveEndMs = getEndOfLocalDayMs(input.lastValidStreakDate, input.timezoneOffset);

  const eligibleFreezes = input.availableFreezes
    .filter((f) => f.quantity > 0 && f.purchasedAtMs <= lastActiveEndMs)
    .sort((a, b) => {
      // Priority 1: society_streak_freeze before streak_freeze
      if (a.itemId !== b.itemId) {
        return a.itemId === 'society_streak_freeze' ? -1 : 1;
      }
      // Priority 2: oldest purchased first
      return a.purchasedAtMs - b.purchasedAtMs;
    });

  const totalFreezeUnits = eligibleFreezes.reduce((acc, f) => acc + f.quantity, 0);

  if (totalFreezeUnits >= gap) {
    let remainingToConsume = gap;
    const consumedFreezeIds: StreakEvaluationResult['consumedFreezeIds'] = [];

    for (const item of eligibleFreezes) {
      if (remainingToConsume <= 0) break;
      const take = Math.min(item.quantity, remainingToConsume);
      if (take > 0) {
        consumedFreezeIds.push({ inventoryId: item.id, itemId: item.itemId, units: take });
        remainingToConsume -= take;
      }
    }

    const frozenDateKeys: string[] = [];
    for (let offset = 1; offset <= gap; offset++) {
      frozenDateKeys.push(addDaysToDateKey(input.lastValidStreakDate, offset));
    }

    const nextStreak = input.currentStreak + 1;
    return {
      todayKey,
      currentStreak: nextStreak,
      longestStreak: Math.max(input.longestStreak, nextStreak),
      previousStreak: input.previousStreak,
      lastValidStreakDate: todayKey,
      streakExtended: true,
      streakLost: false,
      consumedFreezeIds,
      frozenDateKeys,
    };
  }

  // Insufficient freezes: streak broken
  const savedPrevious = input.currentStreak >= 2 ? input.currentStreak : 0;
  return {
    todayKey,
    currentStreak: 1,
    longestStreak: Math.max(input.longestStreak, 1),
    previousStreak: savedPrevious,
    lastValidStreakDate: todayKey,
    streakExtended: true,
    streakLost: savedPrevious >= 3,
    consumedFreezeIds: [],
    frozenDateKeys: [],
  };
}
