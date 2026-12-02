import type { ControversyDepth, MinStage } from './curriculum';

export type ChallengeType =
  | 'MULTIPLE_CHOICE_CONCEPT'
  | 'PRIMARY_SOURCE_ANALYSIS'
  | 'CHRONOLOGY_ORDER'
  | 'TERM_MATCH'
  | 'CONCEPT_GAP_FILL'
  | 'ANACHRONISM_DETECTOR'
  | 'HISTORIOGRAPHY_COMPARE'
  | 'EVIDENCE_WRITTEN_RESPONSE';

export type SessionType =
  | 'LESSON'
  | 'PLACEMENT'
  | 'UNIT_REVIEW'
  | 'UNIT_TEST'
  | 'LEGENDARY'
  | 'MISTAKES_REVIEW'
  | 'TARGET_PRACTICE'
  | 'UNIT_REWIND'
  | 'PRIMARY_SOURCE_PRACTICE'
  | 'GLOSSARY_MATCH'
  | 'EARNBACK';

export type HeartsType = 'sessionHearts' | 'userHearts' | 'unlimitedHearts';

export type SessionStatus = 'started' | 'completed' | 'failed' | 'aborted';

export type IndicatorType = 'NORMAL' | 'PAST_MISTAKE';

export type BlameCategory =
  | 'accent'
  | 'extra_space'
  | 'missing_space'
  | 'missing_word'
  | 'typo'
  | 'wrong_word';

export interface ChallengeExplanation {
  summary: string;
  jandaiaTip: string;
  whySourceSaysThis: string;
  historicalFact: string;
  controversyNote?: string;
  institutionCredit?: string;
  sensitiveTopicNote?: string;
}

export interface MultipleChoicePayload {
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
}

export interface PrimarySourcePayload {
  sourceId: string;
  sourceTitle: string;
  author: string;
  dateBr: string;
  supportType: string;
  excerpt: string;
  abstractOnly: boolean;
  singleSource: boolean;
  archivalRef: string;
  historicalGlossary: Array<{ term: string; modernMeaning: string }>;
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
  highlightedExcerpt?: string;
}

export interface ChronologyOrderPayload {
  items: Array<{ id: string; label: string; dateBr: string }>;
  expectedOrderIds: string[];
}

export interface TermMatchPayload {
  pairs: Array<{ id: string; term: string; definition: string }>;
}

export interface ConceptGapFillPayload {
  textParts: string[];
  gaps: Array<{
    id: string;
    acceptedAnswers: string[];
    wordBankOptions: string[];
    isExactToken?: boolean;
  }>;
  allowTextInput: boolean;
}

export interface AnachronismDetectorPayload {
  flawedStatement: string;
  segments: Array<{ id: string; text: string; isFlawed: boolean }>;
  refutations: Array<{ id: string; text: string }>;
  correctSegmentId: string;
  correctRefutationId: string;
}

export interface HistoriographyComparePayload {
  topic: string;
  perspectives: Array<{
    id: string;
    authorOrSource: string;
    label: string;
    summary: string;
  }>;
  statements: Array<{
    id: string;
    text: string;
    perspectiveId: string;
  }>;
}

export interface EvidenceWrittenResponsePayload {
  guidingPrompt: string;
  evidenceBank: Array<{
    id: string;
    sourceOrClaim: string;
    excerpt: string;
  }>;
  requiredConceptGroups: Array<{
    label: string;
    keywords: string[];
  }>;
  minLength: number;
  suggestedStructuredBlocks: string[];
  modelAnswer: string;
  focusedHint?: string;
}

export interface BaseChallengeDefinition {
  id: string;
  nodeId: string;
  minStage: MinStage;
  controversyDepth: ControversyDepth;
  bnccCode: string;
  claimId: string;
  sourceId?: string | null;
  abstractOnly: boolean;
  singleSource: boolean;
  prompt: string;
  explanation: ChallengeExplanation;
  indicatorType?: IndicatorType;
}

export type ChallengeDefinition =
  | (BaseChallengeDefinition & {
      challengeType: 'MULTIPLE_CHOICE_CONCEPT';
      payload: MultipleChoicePayload;
    })
  | (BaseChallengeDefinition & {
      challengeType: 'PRIMARY_SOURCE_ANALYSIS';
      payload: PrimarySourcePayload;
    })
  | (BaseChallengeDefinition & {
      challengeType: 'CHRONOLOGY_ORDER';
      payload: ChronologyOrderPayload;
    })
  | (BaseChallengeDefinition & {
      challengeType: 'TERM_MATCH';
      payload: TermMatchPayload;
    })
  | (BaseChallengeDefinition & {
      challengeType: 'CONCEPT_GAP_FILL';
      payload: ConceptGapFillPayload;
    })
  | (BaseChallengeDefinition & {
      challengeType: 'ANACHRONISM_DETECTOR';
      payload: AnachronismDetectorPayload;
    })
  | (BaseChallengeDefinition & {
      challengeType: 'HISTORIOGRAPHY_COMPARE';
      payload: HistoriographyComparePayload;
    })
  | (BaseChallengeDefinition & {
      challengeType: 'EVIDENCE_WRITTEN_RESPONSE';
      payload: EvidenceWrittenResponsePayload;
    });

export type ChallengeSubmission =
  | { challengeType: 'MULTIPLE_CHOICE_CONCEPT'; selectedOptionId: string }
  | { challengeType: 'PRIMARY_SOURCE_ANALYSIS'; selectedOptionId: string }
  | { challengeType: 'CHRONOLOGY_ORDER'; submittedIds: string[] }
  | { challengeType: 'TERM_MATCH'; matches: Record<string, string> }
  | { challengeType: 'CONCEPT_GAP_FILL'; answers: string[] }
  | { challengeType: 'ANACHRONISM_DETECTOR'; selectedSegmentId: string; selectedRefutationId: string }
  | { challengeType: 'HISTORIOGRAPHY_COMPARE'; assignments: Record<string, string> }
  | { challengeType: 'EVIDENCE_WRITTEN_RESPONSE'; responseText: string };

export interface GradingResult {
  correct: boolean;
  score: number;
  blameCategory?: BlameCategory;
  feedback: string;
  missingConcepts?: string[];
  acceptedWithTypoTolerance?: boolean;
}

export interface ChallengeAttemptResult {
  challengeId: string;
  challengeType: ChallengeType;
  claimId: string;
  bnccCode: string;
  correct: boolean;
  score: number;
  attempts: number;
  indicatorType: IndicatorType;
  submission?: ChallengeSubmission;
}

export interface LessonSessionRuntimeState {
  sessionId: string;
  sessionType: SessionType;
  heartsType: HeartsType;
  heartsLeft: number;
  maxHearts: number;
  queue: ChallengeDefinition[];
  currentIndex: number;
  subsectionEndIndex: number;
  currentInLessonStreak: number;
  maxInLessonStreak: number;
  answeredCount: number;
  correctCount: number;
  attemptsByChallengeId: Record<string, number>;
  mistakeChallengeIds: string[];
  results: ChallengeAttemptResult[];
  nudgeTriggered: boolean;
  shouldShowEasierLessonNudge: boolean;
  failed: boolean;
  emptyHeartsInterrupted: boolean;
  completed: boolean;
}
