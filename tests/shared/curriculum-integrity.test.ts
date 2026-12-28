import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateCurriculumIntegrity } from '../../scripts/validate-curriculum.ts';

describe('Curriculum integrity against docs/glossario-historia-ceara.json', () => {
  it('validates 4 units, 38 nodes, 45 claims, 12 primary sources, 37 BNCC codes, 8 types, 13 achievements, 29 bots and originality', () => {
    const result = validateCurriculumIntegrity();
    assert.deepEqual(result.errors, []);
    assert.equal(result.ok, true);
    assert.equal(result.summary.units, 4);
    assert.equal(result.summary.nodes, 38);
    assert.equal(result.summary.claims, 45);
    assert.equal(result.summary.primarySources, 12);
    assert.equal(result.summary.bnccSkills, 37);
    assert.equal(result.summary.challengeTypes, 8);
    assert.equal(result.summary.achievements, 13);
    assert.equal(result.summary.leagueBots, 29);
  });
});
