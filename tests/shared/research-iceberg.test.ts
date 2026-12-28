import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CEARA_PILOT_COURSE,
  RESEARCH_BUNDLE,
  evaluateResearchDossier,
  getDailyArchiveCardForDate,
} from '@ape-acu/shared';

describe('Iceberg Research Bundle & Grading', () => {
  it('contains 4 foundation modules, 6 support protocols, 6 areas, 7 dossiers, and 7 daily archive cards', () => {
    assert.equal(RESEARCH_BUNDLE.foundationModules.length, 4);
    assert.equal(RESEARCH_BUNDLE.supportProtocols.length, 6);
    assert.equal(RESEARCH_BUNDLE.areas.length, 6);
    assert.equal(RESEARCH_BUNDLE.dossiers.length, 7);
    assert.equal(RESEARCH_BUNDLE.dailyArchiveCards.length, 7);

    const freePilots = RESEARCH_BUNDLE.dossiers.filter((d) => d.isFreePilot);
    assert.equal(freePilots.length, 6);
    const extended = RESEARCH_BUNDLE.dossiers.filter((d) => !d.isFreePilot);
    assert.equal(extended.length, 1);
    assert.equal(extended[0]!.id, 'dos-onhb-caldeirao-1936');

    // Every dossier editorial synthesis stays honestly flagged abstractOnly: true
    for (const dos of RESEARCH_BUNDLE.dossiers) {
      assert.equal(dos.documents.length, 2);
      for (const doc of dos.documents) {
        assert.equal(doc.abstractOnly, true);
        assert.ok(doc.highlightSegments.length >= 2);
      }
      const maxRubric = dos.rubric.reduce((sum, r) => sum + r.maxPoints, 0);
      assert.equal(maxRubric, 35);
    }
  });

  it('links Iceberg portals in pilot course nodes to real dossiers', () => {
    const dossierIds = new Set(RESEARCH_BUNDLE.dossiers.map((d) => d.id));
    const withPortal = CEARA_PILOT_COURSE.nodes.filter((n) => n.icebergPortal);
    assert.ok(withPortal.length >= 6);
    for (const node of withPortal) {
      assert.ok(
        dossierIds.has(node.icebergPortal!.dossierId),
        `Portal ${node.id} aponta para dossiê inexistente ${node.icebergPortal!.dossierId}`,
      );
      assert.ok((node.examTags ?? []).length >= 1);
    }
  });

  it('evaluates dossier submissions deterministically across all 4 steps and voice modes', () => {
    const dossier = RESEARCH_BUNDLE.dossiers.find((d) => d.id === 'dos-social-jangadeiros')!;
    const relevantIds = dossier.documents
      .flatMap((d) => d.highlightSegments)
      .filter((s) => s.isRelevantEvidence)
      .map((s) => s.id);

    const strongEval = evaluateResearchDossier(dossier, {
      selectedOptionStep1: dossier.step1ExternalCritique.correctOptionId,
      selectedSegmentIds: relevantIds,
      selectedOptionStep3: dossier.step3Comparison.correctOptionId,
      opinionText:
        'No contexto do tráfico interprovincial de 1881 a 1884 em Fortaleza, o bloqueio dos jangadeiros (Dragão do Mar) e a ata da Sociedade Libertadora revelam múltiplos sujeitos populares e intenção militante com silêncios de memória.',
      voiceMode: 'historiador',
    });

    assert.equal(strongEval.step1Correct, true);
    assert.equal(strongEval.step2Score, 25);
    assert.equal(strongEval.step3Correct, true);
    assert.equal(strongEval.step4Score, 35);
    assert.equal(strongEval.totalScore, 100);
    assert.equal(strongEval.passed, true);
    assert.equal(strongEval.socraticQuestion, dossier.socraticHints.historiador);

    const weakEval = evaluateResearchDossier(dossier, {
      selectedOptionStep1: 'a',
      selectedSegmentIds: [],
      selectedOptionStep3: 'c',
      opinionText: 'Foi legal.',
      voiceMode: 'escolar',
    });
    assert.equal(weakEval.passed, false);
    assert.equal(weakEval.totalScore, 0);
    assert.equal(weakEval.socraticQuestion, dossier.socraticHints.escolar);
  });

  it('blocks keyword stuffing, accepts semantic synonyms, and attaches missingHint for unmet rubric criteria', () => {
    const dossier = RESEARCH_BUNDLE.dossiers.find((d) => d.id === 'dos-social-jangadeiros')!;
    const relevantIds = dossier.documents
      .flatMap((d) => d.highlightSegments)
      .filter((s) => s.isRelevantEvidence)
      .map((s) => s.id);

    // Repeated keywords without lexical diversity or sentence structure must score 0 on Step 4
    const stuffingEval = evaluateResearchDossier(dossier, {
      selectedOptionStep1: dossier.step1ExternalCritique.correctOptionId,
      selectedSegmentIds: relevantIds,
      selectedOptionStep3: dossier.step3Comparison.correctOptionId,
      opinionText:
        'fortaleza jangadeiro silencio memoria protagonismo fortaleza jangadeiro silencio memoria protagonismo fortaleza jangadeiro silencio memoria protagonismo fortaleza jangadeiro silencio memoria protagonismo',
      voiceMode: 'escolar',
    });
    assert.equal(stuffingEval.step4Score, 0);
    assert.ok(stuffingEval.textualityWarning && stuffingEval.textualityWarning.length > 0);
    assert.ok(stuffingEval.rubricBreakdown.every((r) => !r.met && Boolean(r.missingHint)));

    // Well-structured text using synonyms ("silenciamento", "atuacao", "camadas populares", "comercio interno")
    const synonymEval = evaluateResearchDossier(dossier, {
      selectedOptionStep1: dossier.step1ExternalCritique.correctOptionId,
      selectedSegmentIds: relevantIds,
      selectedOptionStep3: dossier.step3Comparison.correctOptionId,
      opinionText:
        'No periodo de 1881 a 1884 em Fortaleza, o comercio interno de escravizados enfrentou a recusa dos jangadeiros e o registro da Sociedade Libertadora. Isso revela interesses politicos com silenciamento da atuacao de camadas populares e disputa de narrativas.',
      voiceMode: 'vestibular',
    });
    assert.equal(synonymEval.textualityWarning, undefined);
    assert.equal(synonymEval.step4Score, 35);
    assert.equal(synonymEval.totalScore, 100);
  });

  it('selects daily archive card deterministically for a given date', () => {
    const c1 = getDailyArchiveCardForDate(RESEARCH_BUNDLE, '2026-12-26');
    const c2 = getDailyArchiveCardForDate(RESEARCH_BUNDLE, '2026-12-26');
    assert.equal(c1.id, c2.id);
    assert.ok(c1.abstractOnly);
  });
});
