import type { ExamFocus, IcebergPortalRef } from './research';

export type StageId = 'EF2_6' | 'EF2_7' | 'EF2_8' | 'EF2_9' | 'EM_1_3';

export type MinStage = 'EF2' | 'EM';

export type ControversyDepth = 'introductory' | 'critical';

export type AxisId =
  | 'HISTORIA_BRASIL'
  | 'HISTORIA_GERAL'
  | 'HISTORIA_AMERICA_AFRICA'
  | 'HISTORIA_REGIONAL';

export type SectionCode = 'INTRO' | 'EXPLORER' | 'CONSOLIDATION' | 'CONTEMPORARY' | 'DAILY_REFRESH';

export type NodeType =
  | 'skill'
  | 'primary_source_reading'
  | 'historiography_debate'
  | 'chest'
  | 'unit_review'
  | 'unit_test';

export type NodeState = 'locked' | 'active' | 'passed' | 'legendary' | 'unit_test';

export type EvidenceStrength = 'ALTA' | 'MÉDIA' | 'SINGLE-SOURCE';

export interface BnccSkill {
  code: string;
  stage: string;
  description: string;
}

export interface ClaimRef {
  id: string;
  unitIndex: 1 | 2 | 3 | 4;
  statement: string;
  bnccCodes: string[];
  sourceIds: string[];
  controversySummary: string;
  strength: EvidenceStrength;
  abstractOnly: boolean;
  singleSource: boolean;
  flags: string[];
}

export interface PrimarySourceRef {
  id: string;
  unitIndex: 1 | 2 | 3 | 4;
  title: string;
  sourceCode: string;
  citation: string;
  dateRangeBr: string;
  supportType: string;
  excerpt: string;
  abstractOnly: boolean;
  singleSource: boolean;
  readingFocus: string;
  historicalGlossary: Array<{
    term: string;
    modernMeaning: string;
  }>;
}

export interface GlossaryTermRef {
  termo: string;
  grafia_oficial: string;
  periodo: string;
  definicao_concisa: string;
  claim_ids: string[];
}

export interface KeyDateRef {
  data_br: string;
  evento: string;
  claim_ids: string[];
}

export interface ProperNounRef {
  nome: string;
  categoria: string;
  grafia_oficial: string;
  claim_ids: string[];
}

export interface PathSection {
  code: SectionCode;
  order: number;
  title: string;
  description: string;
  unitIndexes: number[];
}

export interface PathNode {
  id: string;
  courseId: string;
  sectionCode: SectionCode;
  sectionOrder: number;
  unitIndex: number;
  unitTitle: string;
  levelIndex: number;
  nodeType: NodeType;
  title: string;
  subtitle: string;
  totalSessions: number;
  bnccCodes: string[];
  claimIds: string[];
  sourceIds: string[];
  fixedXpAward?: number;
  chestSmtReward?: number;
  jandaiaIntro?: string;
  examTags?: ExamFocus[];
  icebergPortal?: IcebergPortalRef;
  isCapstoneDossier?: boolean;
}

export interface CourseMetadata {
  locale: 'pt-BR';
  version: string;
  scopeDescription: string;
  institutionsCredit: string[];
  supportedStages: StageId[];
}

export interface CourseSummary {
  id: string;
  title: string;
  subtitle: string;
  stageId: StageId;
  axisId: AxisId;
  isPilot: boolean;
  metadata: CourseMetadata;
}

export interface StageTaxonomy {
  stageId: StageId;
  label: string;
  levelGroup: MinStage;
  bnccPrefixes: string[];
  plannedAxes: AxisId[];
}

export interface AxisTaxonomy {
  axisId: AxisId;
  label: string;
  description: string;
}

export interface TaxonomyManifest {
  version: string;
  locale: 'pt-BR';
  stages: StageTaxonomy[];
  axes: AxisTaxonomy[];
  bnccSkills: BnccSkill[];
  extensibleCourseSlots: Array<{
    courseId: string;
    title: string;
    stageId: StageId;
    axisId: AxisId;
    status: 'pilot_active' | 'planned_slot';
  }>;
}
