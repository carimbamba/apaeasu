import React from 'react';
import type { ChallengeDefinition, ChallengeSubmission } from '@ape-acu/shared';
import { AnachronismView } from './AnachronismView';
import { ChronologyOrderView } from './ChronologyOrderView';
import { ConceptGapFillView } from './ConceptGapFillView';
import { HistoriographyView } from './HistoriographyView';
import { MultipleChoiceView } from './MultipleChoiceView';
import { PrimarySourceView } from './PrimarySourceView';
import { TermMatchView } from './TermMatchView';
import { WrittenEvidenceView } from './WrittenEvidenceView';

interface ChallengeRendererProps {
  challenge: ChallengeDefinition;
  disabled: boolean;
  onSubmit: (submission: ChallengeSubmission) => void;
}

export const ChallengeRenderer: React.FC<ChallengeRendererProps> = ({
  challenge,
  disabled,
  onSubmit,
}) => {
  switch (challenge.challengeType) {
    case 'MULTIPLE_CHOICE_CONCEPT':
      return <MultipleChoiceView challenge={challenge} disabled={disabled} onSubmit={onSubmit} />;
    case 'PRIMARY_SOURCE_ANALYSIS':
      return <PrimarySourceView challenge={challenge} disabled={disabled} onSubmit={onSubmit} />;
    case 'CHRONOLOGY_ORDER':
      return <ChronologyOrderView challenge={challenge} disabled={disabled} onSubmit={onSubmit} />;
    case 'TERM_MATCH':
      return <TermMatchView challenge={challenge} disabled={disabled} onSubmit={onSubmit} />;
    case 'CONCEPT_GAP_FILL':
      return <ConceptGapFillView challenge={challenge} disabled={disabled} onSubmit={onSubmit} />;
    case 'ANACHRONISM_DETECTOR':
      return <AnachronismView challenge={challenge} disabled={disabled} onSubmit={onSubmit} />;
    case 'HISTORIOGRAPHY_COMPARE':
      return <HistoriographyView challenge={challenge} disabled={disabled} onSubmit={onSubmit} />;
    case 'EVIDENCE_WRITTEN_RESPONSE':
      return <WrittenEvidenceView challenge={challenge} disabled={disabled} onSubmit={onSubmit} />;
  }
};
