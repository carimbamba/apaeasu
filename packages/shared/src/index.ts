import cearaPilotCourseData from './data/courses/ceara-em-piloto.json';
import researchBundleData from './data/research/ceara-dossiers.json';
import taxonomyData from './data/taxonomy.json';
import achievementsData from './data/achievements.json';
import botsData from './data/bots.json';
import shopCatalogData from './data/shop-catalog.json';

import type { ResearchBundle } from './types/research';

import type {
  ClaimRef,
  CourseSummary,
  GlossaryTermRef,
  KeyDateRef,
  PathNode,
  PathSection,
  PrimarySourceRef,
  ProperNounRef,
  TaxonomyManifest,
} from './types/curriculum';
import type { ChallengeDefinition } from './types/lesson';
import type {
  AchievementDefinition,
  LeagueBotDefinition,
  SocialBotDefinition,
} from './types/social';
import type { ShopCatalogItem, SubscriptionPlanSpec } from './types/api';

export * from './types/curriculum';
export * from './types/lesson';
export * from './types/user';
export * from './types/social';
export * from './types/api';
export * from './types/research';
export * from './types/phase-e';

export * from './formulas/xp';
export * from './formulas/streak';
export * from './formulas/economy';
export * from './formulas/leagues';

export * from './engine/grading';
export * from './engine/research-grading';
export * from './engine/lesson-state';
export * from './engine/spaced-repetition';

export interface PilotCourseBundle {
  course: CourseSummary;
  sections: PathSection[];
  claims: ClaimRef[];
  primarySources: PrimarySourceRef[];
  glossaryTerms: GlossaryTermRef[];
  keyDates: KeyDateRef[];
  properNouns: ProperNounRef[];
  nodes: PathNode[];
  challenges: ChallengeDefinition[];
}

export const CEARA_PILOT_COURSE = cearaPilotCourseData as unknown as PilotCourseBundle;
export const RESEARCH_BUNDLE = researchBundleData as unknown as ResearchBundle;
export const TAXONOMY_MANIFEST = taxonomyData as unknown as TaxonomyManifest;

export const ACHIEVEMENTS_CATALOG = (
  achievementsData as unknown as { version: string; achievements: AchievementDefinition[] }
).achievements;

export const BOTS_CATALOG = botsData as unknown as {
  version: string;
  leagueBots: LeagueBotDefinition[];
  socialBots: SocialBotDefinition[];
};

export const SHOP_CATALOG = shopCatalogData as unknown as {
  version: string;
  currency: 'SMT';
  items: Array<Omit<ShopCatalogItem, 'effectivePriceSmt' | 'available'>>;
  plans: SubscriptionPlanSpec[];
  coupons: Record<string, { label: string; discountPercent: number }>;
};
