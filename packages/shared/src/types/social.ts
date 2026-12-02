export type LeagueReactionCode = 'aplauso' | 'fogo' | 'lupa' | 'livro' | 'forca';

export interface LeagueTierSpec {
  tierIndex: number;
  id: string;
  name: string;
  cohortSize: number;
  numPromoted: number;
  numDemoted: number;
  rewardsSmt: [number, number, number];
}

export interface LeagueRuleset {
  tierIndex: number;
  tierName: string;
  cohortSize: number;
  numPromoted: number;
  numDemoted: number;
  rewardsSmt: [number, number, number];
  hasDiamondTournament: boolean;
}

export interface LeaderboardMember {
  memberId: string;
  isBot: boolean;
  isCurrentUser: boolean;
  displayName: string;
  avatarPreset: string;
  scoreXp: number;
  dailyTargetXp: number;
  rank: number;
  zone: 'promotion' | 'safe' | 'demotion';
  reactionCode: LeagueReactionCode | null;
  promoted: boolean;
  demoted: boolean;
}

export interface LeaderboardCohort {
  id: string;
  tierIndex: number;
  tournamentStage: number;
  weekKey: string;
  startsAt: string;
  endsAt: string;
  state: 'active' | 'ended';
}

export type QuestScope =
  | 'daily_slot_1'
  | 'daily_slot_2'
  | 'daily_slot_3'
  | 'monthly'
  | 'friends_weekly';

export interface QuestItem {
  id: string;
  questScope: QuestScope;
  title: string;
  description: string;
  metricKey: string;
  targetValue: number;
  currentValue: number;
  partnerBotId: string | null;
  partnerBotName?: string | null;
  partnerValue: number;
  rewardSmt: number;
  rewardItemId: string | null;
  rewardClaimed: boolean;
  periodKey: string;
  expiresAt: string;
}

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  metricKey: string;
  tierCounts: number[];
  rewardSmtPerTier: number[];
  iconPreset: string;
}

export interface UserAchievementState {
  achievementId: string;
  name: string;
  description: string;
  metricKey: string;
  currentTier: number;
  maxTier: number;
  progressCount: number;
  nextTierTarget: number | null;
  tierCounts: number[];
  updatedAt: string;
}

export interface LeagueBotDefinition {
  botId: string;
  displayName: string;
  avatarPreset: string;
  weeklyPotential: number;
  dailyTargetXp: number;
  archetype: string;
}

export interface SocialBotDefinition {
  botId: string;
  displayName: string;
  avatarPreset: string;
  bio: string;
  specialty: string;
  initialFriendsStreakDays: number;
  weeklyQuestRate: number;
}

export interface SocialConnection {
  botId: string;
  botName: string;
  botAvatar: string;
  bio?: string;
  isFollowing: boolean;
  friendsStreakDays: number;
  lastNudgeAt: string | null;
}

export interface SocialFeedEvent {
  id: string;
  actorId: string;
  actorName: string;
  eventType: string;
  summaryText: string;
  kudosCount: number;
  userGaveKudos: boolean;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  category: string;
  title: string;
  body: string;
  actionRoute: string | null;
  acknowledged: boolean;
  createdAt: string;
}
