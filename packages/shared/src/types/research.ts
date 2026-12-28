export type PlatformEnvironment = 'content' | 'research';

export type ExamFocus = 'ALL' | 'BNCC' | 'ENEM' | 'UECE' | 'IFCE';

export type HistoriographyAreaId =
  | 'social_popular'
  | 'politica_estado'
  | 'cultural_imprensa'
  | 'indigena_afro'
  | 'economica_sertao'
  | 'arqueologia_patrimonio';

export type DocumentSupportId =
  | 'jornal'
  | 'correspondencia'
  | 'documento_oficial'
  | 'arqueologia'
  | 'iconografia'
  | 'historia_oral';

export type JandaiaVoiceMode = 'escolar' | 'vestibular' | 'historiador';

export type AgeGroup = 'under_12' | 'teen_12_17' | 'adult_18_plus';

export interface IcebergPortalRef {
  dossierId: string;
  areaId: HistoriographyAreaId;
  label: string;
  questionTeaser: string;
}

export interface SupportProtocol {
  id: DocumentSupportId;
  label: string;
  externalCritique: string[];
  internalCritique: string[];
  typicalSilences: string;
  commonMistake: string;
}

export interface ResearchFoundationModule {
  id: string;
  order: number;
  title: string;
  universityChair: string;
  theorists: string[];
  keyConcepts: string[];
  summary: string;
  miniCase: {
    prompt: string;
    documentTitle: string;
    excerpt: string;
    abstractOnly: boolean;
    question: string;
    options: Array<{ id: string; text: string }>;
    correctOptionId: string;
    feedbackByVoice: Record<JandaiaVoiceMode, string>;
  };
}

export interface HistoriographyAreaDef {
  id: HistoriographyAreaId;
  title: string;
  shortTitle: string;
  description: string;
  cearaExamples: string[];
  methodReferences: string[];
  primarySupports: DocumentSupportId[];
}

export interface DossierHighlightSegment {
  id: string;
  text: string;
  isRelevantEvidence: boolean;
  note: string;
}

export interface DossierDocument {
  id: string;
  role: 'principal' | 'confronto';
  title: string;
  sourceRefId?: string;
  author: string;
  dateBr: string;
  archive: string;
  supportType: DocumentSupportId;
  abstractOnly: boolean;
  singleSource: boolean;
  editorialNote: string;
  highlightSegments: DossierHighlightSegment[];
  glossary: Array<{ term: string; meaning: string }>;
}

export interface DossierRubricCriterion {
  id: 'contexto' | 'evidencia' | 'critica_intencionalidade' | 'anti_anacronismo';
  label: string;
  description: string;
  missingHint?: string;
  maxPoints: number;
  keywords: string[];
}

export interface ResearchDossier {
  id: string;
  areaId: HistoriographyAreaId;
  title: string;
  subtitle: string;
  periodBr: string;
  onhbRelevance: string;
  isFreePilot: boolean;
  recommendedFoundationIds: string[];
  linkedClaimIds: string[];
  linkedBnccCodes: string[];
  historiographicalDebate: string;
  researchQuestion: string;
  documents: [DossierDocument, DossierDocument];
  step1ExternalCritique: {
    question: string;
    options: Array<{ id: string; text: string }>;
    correctOptionId: string;
    explanation: string;
  };
  step3Comparison: {
    question: string;
    options: Array<{ id: string; text: string }>;
    correctOptionId: string;
    explanation: string;
  };
  rubric: DossierRubricCriterion[];
  socraticHints: Record<JandaiaVoiceMode, string>;
  minOpinionLength: number;
  modelSynthesis: string;
}

export interface DailyArchiveCard {
  id: string;
  title: string;
  dateLabel: string;
  sourceRefId: string;
  claimId: string;
  abstractOnly: boolean;
  summary: string;
  question: string;
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
  explanation: string;
  portalDossierId?: string;
}

export interface ResearchBundle {
  version: string;
  locale: 'pt-BR';
  editorialDisclaimer: string;
  foundationModules: ResearchFoundationModule[];
  supportProtocols: SupportProtocol[];
  areas: HistoriographyAreaDef[];
  dossiers: ResearchDossier[];
  dailyArchiveCards: DailyArchiveCard[];
}

export interface DossierSubmissionRequest {
  selectedOptionStep1: string;
  selectedSegmentIds: string[];
  selectedOptionStep3: string;
  opinionText: string;
  voiceMode: JandaiaVoiceMode;
}

export interface DossierCriterionResult {
  criterionId: DossierRubricCriterion['id'];
  label: string;
  points: number;
  maxPoints: number;
  met: boolean;
  missingHint?: string;
}

export interface DossierEvaluationResult {
  dossierId: string;
  totalScore: number;
  passed: boolean;
  step1Score: number;
  step1Correct: boolean;
  step1Feedback: string;
  step2Score: number;
  relevantHitCount: number;
  relevantTotalCount: number;
  irrelevantHitCount: number;
  step2Feedback: string;
  step3Score: number;
  step3Correct: boolean;
  step3Feedback: string;
  step4Score: number;
  textualityWarning?: string;
  rubricBreakdown: DossierCriterionResult[];
  socraticQuestion: string;
  modelSynthesis: string;
}

export interface ResearchDossierSummary {
  id: string;
  areaId: HistoriographyAreaId;
  title: string;
  subtitle: string;
  periodBr: string;
  onhbRelevance: string;
  isFreePilot: boolean;
  lockedByPlan: boolean;
  supportTypes: DocumentSupportId[];
  recommendedFoundationIds: string[];
  linkedClaimIds: string[];
  linkedBnccCodes: string[];
  bestScore: number | null;
  passed: boolean;
  submissionCount: number;
}

export interface ResearchOverviewResponse {
  foundationModules: Array<
    ResearchFoundationModule & {
      completed: boolean;
      completedAt: string | null;
    }
  >;
  supportProtocols: SupportProtocol[];
  areas: HistoriographyAreaDef[];
  dossiers: ResearchDossierSummary[];
  hasExtendedResearchAccess: boolean;
}

export interface DailyArchiveTodayResponse {
  dateKey: string;
  card: DailyArchiveCard;
  answered: boolean;
  correct: boolean | null;
}
