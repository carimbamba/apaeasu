import type { AgeGroup, JandaiaVoiceMode } from './research';
import type {
  ClaimRef,
  CourseSummary,
  GlossaryTermRef,
  KeyDateRef,
  NodeState,
  PathNode,
  PathSection,
  PrimarySourceRef,
  ProperNounRef,
  StageId,
} from './curriculum';
import type {
  ChallengeAttemptResult,
  ChallengeDefinition,
  HeartsType,
  SessionType,
} from './lesson';
import type {
  LeaderboardCohort,
  LeaderboardMember,
  LeagueReactionCode,
  LeagueRuleset,
  NotificationItem,
  QuestItem,
  SocialBotDefinition,
  SocialConnection,
  SocialFeedEvent,
  UserAchievementState,
} from './social';
import type {
  BillingCycle,
  EntitlementState,
  ExperimentRecord,
  HeartsState,
  InventoryItem,
  StreakData,
  SubscriptionTier,
  UserProfile,
  XpGoal,
} from './user';

export interface HealthResponse {
  ok: boolean;
  db: 'sqlite';
  storageReadyFor?: 'turso_libsql' | 'sqlite_local';
  version: string;
  courseCount: number;
}

export interface TrialAuthRequest {
  stagePreference: StageId;
  courseId: string;
  xpGoal: XpGoal;
  acquisitionReason?: string;
  timezoneOffset?: string;
  ageGroup?: AgeGroup;
}

export interface RegisterAuthRequest {
  username: string;
  displayName: string;
  email: string;
  password: string;
  trialUserId?: string;
  ageGroup?: AgeGroup;
}

export interface LoginAuthRequest {
  identifier: string;
  password: string;
}

export interface AuthResponse {
  user: UserProfile;
  token: string;
  csrfToken: string;
}

export interface PatchUserRequest {
  displayName?: string;
  xpGoal?: XpGoal;
  timezoneOffset?: string;
  stagePreference?: StageId;
  darkMode?: boolean;
  unlimitedHeartsShieldOff?: boolean;
  adsPersonalizedOptOut?: boolean;
  notificationsEnabled?: boolean;
  soundEffectsEnabled?: boolean;
  avatarPreset?: string;
  jandaiaVoiceMode?: JandaiaVoiceMode;
  ageGroup?: AgeGroup;
}

export interface ConfigResponse {
  featureFlags: Record<string, boolean | number | string>;
  clientExperiments: Record<string, ExperimentRecord>;
  gradingRules: {
    cacheTtlMs: number;
    levenshteinMaxDistance: number;
    levenshteinMinWordLength: number;
    recycleSimilarityThreshold: number;
    mistakeHistoryTtlDays: number;
  };
  serverTime: string;
}

export interface PathNodeWithProgress extends PathNode {
  state: NodeState;
  finishedSessions: number;
  crowns: number;
  strength: number;
  lastPracticedAt: string | null;
}

export interface PrefetchedSessionPayload {
  nodeId: string;
  sessionType: SessionType;
  challenges: ChallengeDefinition[];
}

export interface CoursePathResponse {
  course: CourseSummary;
  sections: PathSection[];
  nodes: PathNodeWithProgress[];
  prefetchedSessions: PrefetchedSessionPayload[];
}

export interface CreateSessionRequest {
  courseId: string;
  nodeId?: string;
  sessionType: SessionType;
  stageMode?: StageId;
  blindMode?: boolean;
}

export interface CreateSessionResponse {
  session: {
    id: string;
    courseId: string;
    nodeId: string | null;
    sessionType: SessionType;
    heartsType: HeartsType;
    heartsLeft: number;
    xpPromised: number;
    challenges: ChallengeDefinition[];
  };
}

export interface CompleteSessionRequest {
  results: ChallengeAttemptResult[];
  maxInLessonStreak: number;
  endedEarly: boolean;
  completedAt?: string;
  failed?: boolean;
}

export interface CompleteSessionResponse {
  session: {
    id: string;
    status: 'completed' | 'failed' | 'aborted';
    xpGain: number;
    completedAt: string;
  };
  xpGain: number;
  baseXp: number;
  bonusXp: number;
  boostApplied: boolean;
  streakData: StreakData;
  heartsState: HeartsState;
  unlockedNodeIds: string[];
  questUpdates: QuestItem[];
  unlockedAchievements: UserAchievementState[];
  rewardsSmt: number;
  verificationMode?: 'server_graded' | 'mixed' | 'offline_unverified';
}

export interface JumpUnitRequest {
  unitIndex: number;
}

export interface JumpUnitResponse {
  courseId: string;
  unitIndex: number;
  unlockedNodeId: string;
  pendingPrerequisitesCount: number;
}

export interface UserDataExportResponse {
  exportedAt: string;
  user: UserProfile;
  nodeProgressCount: number;
  sessionsCount: number;
  researchSubmissionsCount: number;
  foundationCompletedIds: string[];
  dailyArchiveAnsweredCount: number;
  nodeProgress: Array<{
    nodeId: string;
    state: string;
    finishedSessions: number;
    crowns: number;
    strength: number;
    lastPracticedAt: string | null;
  }>;
  researchFoundations: Array<{
    moduleId: string;
    completed: boolean;
    selectedOptionId: string | null;
    completedAt: string | null;
  }>;
  researchSubmissions: Array<{
    id: string;
    dossierId: string;
    areaId: string;
    score: number;
    passed: boolean;
    voiceMode: string;
    submission: Record<string, unknown>;
    evaluation: Record<string, unknown>;
    createdAt: string;
  }>;
  certificates: Array<{
    verificationCode: string;
    scope: string;
    targetId: string;
    title: string;
    issuedAt: string;
  }>;
  schoolMemberships: Array<{
    schoolCode: string;
    role: string;
    verified: boolean;
    createdAt: string;
  }>;
  teams: Array<{
    teamId: string;
    name: string;
    role: string;
    joinedAt: string;
  }>;
  dailyArchiveHistory: Array<{
    cardDate: string;
    cardId: string;
    correct: boolean;
    answeredAt: string;
  }>;
}

export interface RemoveHeartRequest {
  sessionId: string;
  challengeId: string;
  timestamp?: string;
}

export interface UserMistakeRecord {
  id: number;
  challengeId: string;
  nodeId: string;
  wrongCount: number;
  easeFactor: number;
  intervalDays: number;
  nextReviewAt: string;
  resolved: boolean;
  updatedAt: string;
  expiresAt: string;
  challenge: ChallengeDefinition;
}

export interface ShopCatalogItem {
  itemId: string;
  name: string;
  description: string;
  category: 'hearts' | 'streak' | 'boost' | 'social' | 'legendary';
  basePriceSmt: number;
  effectivePriceSmt: number;
  maxQuantity: number | null;
  durationMs: number | null;
  available: boolean;
}

export interface ShopItemsResponse {
  currency: 'SMT';
  gemsSmt: number;
  items: ShopCatalogItem[];
  eligibility: {
    freeHeartRefill: boolean;
    canBuyStreakFreeze: boolean;
    canRepairStreak: boolean;
  };
}

export interface PurchaseShopItemRequest {
  itemId: string;
  quantity: number;
  recipientBotId?: string;
}

export interface PurchaseShopItemResponse {
  transaction: {
    id: string;
    itemId: string;
    quantity: number;
    totalPriceSmt: number;
    recipientBotId: string | null;
    createdAt: string;
  };
  gemsSmt: number;
  inventory: InventoryItem[];
  heartsState: HeartsState;
  streakData: StreakData;
}

export interface SubscriptionPlanSpec {
  tier: Exclude<SubscriptionTier, 'free'>;
  name: string;
  tagline: string;
  monthlyMockPriceLabel: string;
  annualMockPriceLabel: string;
  benefits: string[];
  maxFamilyMembers: number;
}

export interface SubscriptionPreviewRequest {
  tier: Exclude<SubscriptionTier, 'free'>;
  billingCycle: BillingCycle;
  couponCode?: string;
}

export interface SubscriptionPreviewResponse {
  tier: Exclude<SubscriptionTier, 'free'>;
  billingCycle: BillingCycle;
  mockPriceLabel: string;
  discountLabel: string | null;
  benefits: string[];
  eligible: boolean;
}

export interface MockCheckoutRequest {
  tier: Exclude<SubscriptionTier, 'free'>;
  billingCycle: BillingCycle;
  couponCode?: string;
}

export interface MockCheckoutResponse {
  subscription: {
    id: string;
    tier: Exclude<SubscriptionTier, 'free'>;
    billingCycle: BillingCycle;
    status: 'active';
    familyInviteToken: string | null;
    couponCode: string | null;
    startedAt: string;
    expiresAt: string;
  };
  entitlements: EntitlementState;
  heartsState: HeartsState;
}

export interface FamilyInviteRequest {
  action: 'create' | 'accept';
  tokenOrBotId: string;
}

export interface FamilyInviteResponse {
  familyPlan: {
    id: string;
    tier: SubscriptionTier;
    familyInviteToken: string;
    status: string;
  };
  members: Array<{ id: string; displayName: string; role: 'owner' | 'member' }>;
}

export interface QuestsResponse {
  daily: QuestItem[];
  monthly: QuestItem;
  friendsWeekly: QuestItem;
}

export interface QuestBatchProgressRequest {
  metricUpdates: Array<{ metricKey: string; delta: number }>;
  claimQuestId?: string;
}

export interface QuestBatchProgressResponse {
  quests: QuestsResponse;
  rewardsGranted: {
    smt: number;
    itemIds: string[];
  };
}

export interface LeaderboardCurrentResponse {
  unlocked: boolean;
  sessionsRemainingToUnlock: number;
  cohort: LeaderboardCohort | null;
  ruleset: LeagueRuleset;
  rankings: LeaderboardMember[];
}

export interface LeaderboardReactionRequest {
  reactionCode: LeagueReactionCode;
}

export interface SocialFeedResponse {
  connections: SocialConnection[];
  feed: SocialFeedEvent[];
  suggestions: SocialBotDefinition[];
}

export interface SocialFollowRequest {
  action: 'follow' | 'unfollow' | 'kudos' | 'nudge';
  targetId: string;
}

export interface NotificationsResponse {
  notifications: NotificationItem[];
  unreadCount: number;
}

export interface TelemetryBatchRequest {
  clientId: string;
  dnt: boolean;
  events: Array<{
    eventType: string;
    attributes?: Record<string, unknown>;
    eventTimestamp?: string;
  }>;
}

export type SyncOperationType =
  | 'session'
  | 'goals-progress'
  | 'remove-heart'
  | 'reward'
  | 'experiment-treatment';

export interface SyncOperation {
  idempotencyKey: string;
  type: SyncOperationType;
  payload: Record<string, unknown>;
}

export interface SyncBatchRequest {
  operations: SyncOperation[];
}

export interface SyncBatchResponse {
  results: Array<{
    idempotencyKey: string;
    status: number;
    body: unknown;
  }>;
  reconciledUser: UserProfile;
}

export interface GlossaryResponse {
  terms: GlossaryTermRef[];
  keyDates: KeyDateRef[];
  properNouns: ProperNounRef[];
  primarySources: PrimarySourceRef[];
  claims: ClaimRef[];
}

export interface SimulatedAdEvaluation {
  showBannerAd: boolean;
  slot: 'SESSION_END' | 'TREE';
  blockedReason: string | null;
  houseAd:
    | {
        id: 'house_banner_acervo' | 'house_practice_promo' | 'house_immersive_trial';
        title: string;
        body: string;
        ctaLabel: string;
        targetRoute: string;
      }
    | null;
}
