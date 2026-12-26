import type { StageId } from './curriculum';
import type { AgeGroup, JandaiaVoiceMode } from './research';
import type { UserAchievementState } from './social';

export type XpGoal = 10 | 20 | 30 | 50;

export type SubscriptionTier =
  | 'free'
  | 'acervo'
  | 'acervo_family'
  | 'pesquisador'
  | 'immersive_trial'
  | 'schools';

export type BillingCycle = 'monthly' | 'annual' | 'trial_14d' | 'trial_3d' | 'prepaid';

export type HeartsGroupType =
  | 'premium'
  | 'schools'
  | 'revenue paused'
  | 'beta course'
  | 'free';

export type EligibilityStatus =
  | 'eligibleFreeTrial'
  | 'eligible'
  | 'alreadyHasAcervo'
  | 'alreadyHasPesquisador'
  | 'eligibleToRedeem'
  | 'ineligible';

export interface UserProfile {
  id: string;
  username: string | null;
  displayName: string;
  email: string | null;
  isTrialUser: boolean;
  stagePreference: StageId;
  currentCourseId: string;
  acquisitionReason: string | null;
  avatarPreset: string;
  totalXp: number;
  xpGoal: XpGoal;
  currentStreak: number;
  longestStreak: number;
  previousStreak: number;
  lastValidStreakDate: string | null;
  gemsSmt: number;
  hearts: number;
  maxHearts: number;
  secondsPerHeartSegment: number;
  nextHeartRefillAt: string | null;
  unlimitedHeartsShieldOff: boolean;
  subscriptionTier: SubscriptionTier;
  subscriptionExpiresAt: string | null;
  schoolsMode: boolean;
  ageRestricted: boolean;
  ageGroup: AgeGroup;
  jandaiaVoiceMode: JandaiaVoiceMode;
  adsPersonalizedOptOut: boolean;
  timezoneOffset: string;
  sessionCount: number;
  notificationsEnabled: boolean;
  soundEffectsEnabled: boolean;
  darkMode: boolean;
  createdAt: string;
}

export interface HeartsState {
  hearts: number;
  maxHearts: number;
  secondsPerHeartSegment: number;
  nextHeartRefillAt: string | null;
  secondsUntilNextHeartSegment: number | null;
  unlimitedHeartsAvailable: boolean;
  unlimitedHeartsShieldOff: boolean;
  heartsGroupType: HeartsGroupType;
  eligibleForFreeRefill: boolean;
}

export interface EntitlementState {
  subscriptionTier: SubscriptionTier;
  hasPlus: boolean;
  hasPesquisador: boolean;
  isFamilyPlan: boolean;
  schoolsMode: boolean;
  practiceHubUnlocked: boolean;
  adFree: boolean;
  unlimitedHearts: boolean;
  eligibility: EligibilityStatus;
  subscriptionExpiresAt: string | null;
}

export interface InventoryItem {
  id: number;
  itemId: string;
  quantity: number;
  purchasedAt: string;
  expiresAt: string | null;
  metadata?: Record<string, unknown>;
}

export interface XpSummaryDay {
  summaryDate: string;
  dailyGoalXp: number;
  gainedXp: number;
  numSessions: number;
  frozen: boolean;
  repaired: boolean;
  streakExtended: boolean;
}

export interface StreakData {
  currentStreak: number;
  longestStreak: number;
  previousStreak: number;
  lastValidStreakDate: string | null;
  timezoneOffset: string;
  freezeCount: number;
  societyFreezeCount: number;
  streakExtendedToday: boolean;
  repairOffer: {
    eligible: boolean;
    requiredEarnbackSessions: number;
    gemsCostSmt: number;
    expiresInHours: number | null;
  };
}

export interface ExperimentRecord {
  key: string;
  kind: 'feature_flag' | 'logged_experiment' | 'client_experiment';
  enabled: boolean;
  rolloutRatio: number;
  conditions: string[];
  condition: string;
  treated: boolean;
  cacheTtlPolicy: 'indefinitely' | 'standard' | 'minimal';
}

export interface UserHydrationResponse {
  user: UserProfile;
  heartsState: HeartsState;
  entitlements: EntitlementState;
  inventory: InventoryItem[];
  streakData: StreakData;
  xpSummaries7d: XpSummaryDay[];
  experiments: Record<string, ExperimentRecord>;
  achievements?: UserAchievementState[];
  activeBoostExpiresAt: string | null;
}
