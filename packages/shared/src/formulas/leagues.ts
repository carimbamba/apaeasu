import type { LeaderboardMember, LeagueRuleset, LeagueTierSpec } from '../types/social';
import { DAY_WINDOW_SECONDS, parseOffsetHours } from './streak';

export const LEAGUE_SESSIONS_TO_UNLOCK = 3;
export const LEAGUE_COHORT_SIZE = 30;
export const DIAMOND_TOURNAMENT_STAGES = 3;

export const LEAGUE_TIERS: readonly LeagueTierSpec[] = [
  { tierIndex: 0, id: 'sertao_bronze', name: 'Sertão Bronze', cohortSize: 30, numPromoted: 10, numDemoted: 0, rewardsSmt: [50, 30, 20] },
  { tierIndex: 1, id: 'litoral_prata', name: 'Litoral Prata', cohortSize: 30, numPromoted: 10, numDemoted: 5, rewardsSmt: [60, 40, 25] },
  { tierIndex: 2, id: 'cariri_ouro', name: 'Cariri Ouro', cohortSize: 30, numPromoted: 10, numDemoted: 5, rewardsSmt: [60, 40, 25] },
  { tierIndex: 3, id: 'jaguaribe_safira', name: 'Jaguaribe Safira', cohortSize: 30, numPromoted: 10, numDemoted: 5, rewardsSmt: [60, 40, 25] },
  { tierIndex: 4, id: 'ibiababa_rubi', name: 'Ibiapaba Rubi', cohortSize: 30, numPromoted: 10, numDemoted: 5, rewardsSmt: [60, 40, 25] },
  { tierIndex: 5, id: 'araripe_esmeralda', name: 'Araripe Esmeralda', cohortSize: 30, numPromoted: 7, numDemoted: 5, rewardsSmt: [80, 50, 30] },
  { tierIndex: 6, id: 'pajeu_ametista', name: 'Pajeú Ametista', cohortSize: 30, numPromoted: 7, numDemoted: 5, rewardsSmt: [80, 50, 30] },
  { tierIndex: 7, id: 'mucuripe_perola', name: 'Mucuripe Pérola', cohortSize: 30, numPromoted: 7, numDemoted: 5, rewardsSmt: [80, 50, 30] },
  { tierIndex: 8, id: 'maranguape_obsidiana', name: 'Maranguape Obsidiana', cohortSize: 30, numPromoted: 7, numDemoted: 5, rewardsSmt: [80, 50, 30] },
  { tierIndex: 9, id: 'luz_saber_diamante', name: 'Luz do Saber Diamante', cohortSize: 30, numPromoted: 10, numDemoted: 5, rewardsSmt: [120, 80, 50] },
] as const;

export function getLeagueRuleset(tierIndex: number): LeagueRuleset {
  const clamped = Math.max(0, Math.min(9, tierIndex));
  const spec = LEAGUE_TIERS[clamped]!;
  return {
    tierIndex: spec.tierIndex,
    tierName: spec.name,
    cohortSize: spec.cohortSize,
    numPromoted: spec.numPromoted,
    numDemoted: spec.numDemoted,
    rewardsSmt: spec.rewardsSmt,
    hasDiamondTournament: clamped === 9,
  };
}

export function getTierMultiplier(tierIndex: number): number {
  return 1 + Math.max(0, Math.min(9, tierIndex)) * 0.15;
}

/**
 * Deterministic bot XP curve across the weekly window [startsAt, endsAt].
 */
export function computeBotScoreAt(
  weeklyPotential: number,
  nowMs: number,
  startsAtMs: number,
  endsAtMs: number,
  tierIndex: number,
): number {
  const duration = Math.max(1, endsAtMs - startsAtMs);
  const progressRatio = Math.max(0.05, Math.min(1, (nowMs - startsAtMs) / duration));
  return Math.floor(weeklyPotential * progressRatio * getTierMultiplier(tierIndex));
}

/**
 * Computes current league week_key (YYYY-Www) and exact Sunday 22:00 closing bounds in user's timezone.
 */
export function getWeekKeyAndBounds(
  nowMs: number,
  timezoneOffset: string,
): { weekKey: string; startsAt: string; endsAt: string } {
  const offsetHours = parseOffsetHours(timezoneOffset);
  const offsetMs = Math.round(offsetHours * 3600 * 1000);
  const localNow = new Date(nowMs + offsetMs);

  // Sunday = 0 .. Saturday = 6 in UTC getters on shifted timestamp
  const dayOfWeek = localNow.getUTCDay();
  const hour = localNow.getUTCHours();

  // League week ends on Sunday at 22:00 local time.
  // If today is Sunday and hour >= 22, we are in the new week ending next Sunday 22:00.
  let daysUntilSunday = (7 - dayOfWeek) % 7;
  if (dayOfWeek === 0 && hour >= 22) {
    daysUntilSunday = 7;
  }

  const endLocalMs = Date.UTC(
    localNow.getUTCFullYear(),
    localNow.getUTCMonth(),
    localNow.getUTCDate() + daysUntilSunday,
    22,
    0,
    0,
    0,
  );
  const startLocalMs = endLocalMs - 7 * DAY_WINDOW_SECONDS * 1000;

  // ISO week label anchored on Thursday of the active week
  const midLocal = new Date(startLocalMs + 3 * DAY_WINDOW_SECONDS * 1000);
  const yearStart = Date.UTC(midLocal.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((midLocal.getTime() - yearStart) / (DAY_WINDOW_SECONDS * 1000)) + 1;
  const weekNum = Math.max(1, Math.min(53, Math.ceil(dayOfYear / 7)));
  const weekKey = `${midLocal.getUTCFullYear()}-W${String(weekNum).padStart(2, '0')}`;

  return {
    weekKey,
    startsAt: new Date(startLocalMs - offsetMs).toISOString(),
    endsAt: new Date(endLocalMs - offsetMs).toISOString(),
  };
}

export interface RawCohortMember {
  memberId: string;
  isBot: boolean;
  isCurrentUser: boolean;
  displayName: string;
  avatarPreset: string;
  scoreXp: number;
  dailyTargetXp: number;
  reactionCode: LeaderboardMember['reactionCode'];
}

/**
 * Sorts cohort members deterministically and computes promotion/demotion zones and SMT podium rewards.
 */
export function rankCohortMembers(
  members: RawCohortMember[],
  ruleset: LeagueRuleset,
): Array<LeaderboardMember & { rewardSmt: number }> {
  const sorted = [...members].sort((a, b) => {
    if (b.scoreXp !== a.scoreXp) {
      return b.scoreXp - a.scoreXp;
    }
    if (a.isCurrentUser !== b.isCurrentUser) {
      return a.isCurrentUser ? -1 : 1;
    }
    return a.memberId.localeCompare(b.memberId);
  });

  const total = sorted.length;
  const demotionStartRank = ruleset.numDemoted > 0 ? total - ruleset.numDemoted + 1 : total + 1;

  return sorted.map((m, idx) => {
    const rank = idx + 1;
    const promoted = rank <= ruleset.numPromoted;
    const demoted = rank >= demotionStartRank;
    const zone: LeaderboardMember['zone'] = promoted
      ? 'promotion'
      : demoted
        ? 'demotion'
        : 'safe';
    const rewardSmt = rank <= 3 ? (ruleset.rewardsSmt[rank - 1] ?? 0) : 0;

    return {
      ...m,
      rank,
      zone,
      promoted,
      demoted,
      rewardSmt,
    };
  });
}
