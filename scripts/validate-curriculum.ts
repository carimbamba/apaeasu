import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ACHIEVEMENTS_CATALOG,
  BOTS_CATALOG,
  CEARA_PILOT_COURSE,
  LEAGUE_TIERS,
  SHOP_CATALOG,
  TAXONOMY_MANIFEST,
  type ChallengeType,
} from '@ape-acu/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const GLOSSARIO_PATH = path.join(ROOT_DIR, 'docs/glossario-historia-ceara.json');

interface GlossarioFile {
  bncc_skills: Array<{ code: string; stage: string; description: string }>;
  terms: Array<{ termo: string; grafia_oficial: string; periodo: string; definicao_concisa: string; claim_ids: string[] }>;
  key_dates: Array<{ data_br: string; evento: string; claim_ids: string[] }>;
  proper_nouns: Array<{ nome: string; categoria: string; grafia_oficial: string; claim_ids: string[] }>;
}

const VALID_DATE_PATTERN = /^(\d{2}\/\d{2}\/\d{4}|\d{2}\/\d{4}|\d{4}(–\d{4})?)$/;

export function validateCurriculumIntegrity(): {
  ok: boolean;
  errors: string[];
  summary: Record<string, number>;
} {
  const errors: string[] = [];
  const glossario = JSON.parse(fs.readFileSync(GLOSSARIO_PATH, 'utf8')) as GlossarioFile;

  // 1. Validate 45 claims CL-001..CL-045 (original CL-001..CL-030 + Airton de Farias 4-unit expansion CL-031..CL-045)
  const expectedClaims = Array.from({ length: 45 }, (_, i) => `CL-${String(i + 1).padStart(3, '0')}`);
  const claimMap = new Map(CEARA_PILOT_COURSE.claims.map((c) => [c.id, c]));
  for (const id of expectedClaims) {
    const claim = claimMap.get(id);
    if (!claim) {
      errors.push(`Claim ausente em CEARA_PILOT_COURSE.claims: ${id}`);
    } else {
      if (claim.abstractOnly !== claim.flags.includes('ABSTRACT-ONLY')) {
        errors.push(`Inconsistência abstractOnly vs flags em ${id}`);
      }
      if (claim.singleSource !== claim.flags.includes('SINGLE-SOURCE')) {
        errors.push(`Inconsistência singleSource vs flags em ${id}`);
      }
    }
  }
  if (CEARA_PILOT_COURSE.claims.length !== 45) {
    errors.push(`Esperados 45 claims, encontrados ${CEARA_PILOT_COURSE.claims.length}`);
  }

  // 2. Validate 12 primary sources PS-01..PS-12
  const expectedSources = Array.from({ length: 12 }, (_, i) => `PS-${String(i + 1).padStart(2, '0')}`);
  const sourceMap = new Map(CEARA_PILOT_COURSE.primarySources.map((s) => [s.id, s]));
  for (const id of expectedSources) {
    if (!sourceMap.has(id)) {
      errors.push(`Fonte primária ausente: ${id}`);
    }
  }
  if (CEARA_PILOT_COURSE.primarySources.length !== 12) {
    errors.push(`Esperadas 12 fontes primárias, encontradas ${CEARA_PILOT_COURSE.primarySources.length}`);
  }
  for (const abstractId of ['PS-02', 'PS-07', 'PS-09', 'PS-10', 'PS-11', 'PS-12']) {
    if (!sourceMap.get(abstractId)?.abstractOnly) {
      errors.push(`${abstractId} deve estar marcada com abstractOnly = true`);
    }
  }
  for (const singleId of ['PS-01', 'PS-04']) {
    if (!sourceMap.get(singleId)?.singleSource) {
      errors.push(`${singleId} deve estar marcada com singleSource = true`);
    }
  }

  // 2b. Validate all 4 units are present in sections and nodes
  const unitSet = new Set(CEARA_PILOT_COURSE.nodes.map((n) => n.unitIndex));
  for (const u of [1, 2, 3, 4]) {
    if (!unitSet.has(u)) {
      errors.push(`Unidade ${u} ausente em CEARA_PILOT_COURSE.nodes`);
    }
  }

  // 3. Validate 37 BNCC codes against glossario-historia-ceara.json
  const taxBnccMap = new Map(TAXONOMY_MANIFEST.bnccSkills.map((s) => [s.code, s]));
  for (const gSkill of glossario.bncc_skills) {
    const tSkill = taxBnccMap.get(gSkill.code);
    if (!tSkill) {
      errors.push(`Habilidade BNCC ausente em taxonomy.json: ${gSkill.code}`);
    } else if (tSkill.description !== gSkill.description) {
      errors.push(`Descrição divergente da BNCC para ${gSkill.code}`);
    }
  }
  if (TAXONOMY_MANIFEST.bnccSkills.length !== 37) {
    errors.push(`Esperados 37 códigos BNCC em taxonomy.json, encontrados ${TAXONOMY_MANIFEST.bnccSkills.length}`);
  }

  // 4. Validate nodes and challenges coverage
  const nodeIds = new Set(CEARA_PILOT_COURSE.nodes.map((n) => n.id));
  const coveredClaims = new Set<string>();
  const coveredSources = new Set<string>();
  const coveredBncc = new Set<string>();
  const coveredTypes = new Set<ChallengeType>();

  for (const ch of CEARA_PILOT_COURSE.challenges) {
    if (!nodeIds.has(ch.nodeId)) {
      errors.push(`Exercício ${ch.id} referencia nodeId inexistente: ${ch.nodeId}`);
    }
    if (!claimMap.has(ch.claimId)) {
      errors.push(`Exercício ${ch.id} referencia claimId inválido: ${ch.claimId}`);
    }
    if (!taxBnccMap.has(ch.bnccCode)) {
      errors.push(`Exercício ${ch.id} referencia bnccCode não catalogado: ${ch.bnccCode}`);
    }
    coveredClaims.add(ch.claimId);
    coveredBncc.add(ch.bnccCode);
    coveredTypes.add(ch.challengeType);
    if (ch.sourceId && ch.sourceId.startsWith('PS-')) {
      if (!sourceMap.has(ch.sourceId)) {
        errors.push(`Exercício ${ch.id} referencia sourceId inválido: ${ch.sourceId}`);
      }
      coveredSources.add(ch.sourceId);
    }
    if (ch.challengeType === 'CHRONOLOGY_ORDER') {
      for (const item of ch.payload.items) {
        if (!VALID_DATE_PATTERN.test(item.dateBr)) {
          errors.push(`Data fora do padrão brasileiro em ${ch.id}: ${item.dateBr}`);
        }
      }
    }
  }

  for (const cl of expectedClaims) {
    if (!coveredClaims.has(cl)) {
      errors.push(`Claim ${cl} sem nenhum exercício associado em challenges`);
    }
  }
  for (const ps of expectedSources) {
    if (!coveredSources.has(ps)) {
      errors.push(`Fonte primária ${ps} sem nenhum exercício associado em challenges`);
    }
  }
  for (const gSkill of glossario.bncc_skills) {
    if (!coveredBncc.has(gSkill.code)) {
      errors.push(`Habilidade BNCC ${gSkill.code} não exercitada em challenges`);
    }
  }
  if (coveredTypes.size !== 8) {
    errors.push(`Esperados 8 tipos de exercício, encontrados ${coveredTypes.size}`);
  }

  // 5. Validate glossaryTerms, keyDates, properNouns against glossario-historia-ceara.json
  const termSet = new Set(CEARA_PILOT_COURSE.glossaryTerms.map((t) => t.grafia_oficial));
  for (const t of glossario.terms) {
    if (!termSet.has(t.grafia_oficial)) {
      errors.push(`Termo do glossário ausente: ${t.grafia_oficial}`);
    }
  }
  const dateSet = new Set(CEARA_PILOT_COURSE.keyDates.map((d) => d.data_br));
  for (const d of glossario.key_dates) {
    if (!VALID_DATE_PATTERN.test(d.data_br)) {
      errors.push(`Data-chave fora do padrão brasileiro: ${d.data_br}`);
    }
    if (!dateSet.has(d.data_br)) {
      errors.push(`Data-chave ausente no curso piloto: ${d.data_br}`);
    }
  }
  const nounSet = new Set(CEARA_PILOT_COURSE.properNouns.map((p) => p.grafia_oficial));
  for (const p of glossario.proper_nouns) {
    if (!nounSet.has(p.grafia_oficial)) {
      errors.push(`Nome próprio oficial ausente: ${p.grafia_oficial}`);
    }
  }

  // 6. Validate catalog invariants (13 achievements, 29 league bots, 10 league tiers, zero forbidden strings)
  if (ACHIEVEMENTS_CATALOG.length !== 13) {
    errors.push(`Esperadas 13 conquistas, encontradas ${ACHIEVEMENTS_CATALOG.length}`);
  }
  if (BOTS_CATALOG.leagueBots.length !== 29) {
    errors.push(`Esperados 29 bots de liga, encontrados ${BOTS_CATALOG.leagueBots.length}`);
  }
  if (LEAGUE_TIERS.length !== 10) {
    errors.push(`Esperadas 10 ligas, encontradas ${LEAGUE_TIERS.length}`);
  }
  if (SHOP_CATALOG.items.length < 9) {
    errors.push(`Itens de loja insuficientes: ${SHOP_CATALOG.items.length}`);
  }

  const forbiddenBrands = [
    Buffer.from('ZHVvbGluZ28=', 'base64').toString('utf8'),
    Buffer.from('bGluZ290', 'base64').toString('utf8'),
  ];
  const forbiddenRegex = new RegExp(`\\b(${forbiddenBrands.join('|')}s?)\\b`, 'i');
  const serialized = JSON.stringify({ CEARA_PILOT_COURSE, TAXONOMY_MANIFEST, ACHIEVEMENTS_CATALOG, BOTS_CATALOG, SHOP_CATALOG });
  if (forbiddenRegex.test(serialized)) {
    errors.push('Encontrada menção proibida de marca externa no catálogo curricular.');
  }

  return {
    ok: errors.length === 0,
    errors,
    summary: {
      units: unitSet.size,
      nodes: CEARA_PILOT_COURSE.nodes.length,
      challenges: CEARA_PILOT_COURSE.challenges.length,
      challengeTypes: coveredTypes.size,
      claims: CEARA_PILOT_COURSE.claims.length,
      primarySources: CEARA_PILOT_COURSE.primarySources.length,
      bnccSkills: TAXONOMY_MANIFEST.bnccSkills.length,
      glossaryTerms: CEARA_PILOT_COURSE.glossaryTerms.length,
      keyDates: CEARA_PILOT_COURSE.keyDates.length,
      properNouns: CEARA_PILOT_COURSE.properNouns.length,
      achievements: ACHIEVEMENTS_CATALOG.length,
      leagueBots: BOTS_CATALOG.leagueBots.length,
    },
  };
}

const isMainModule =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('validate-curriculum.ts');

if (isMainModule) {
  const result = validateCurriculumIntegrity();
  if (!result.ok) {
    console.error('[ape-acu/validate-curriculum] FALHOU:', result.errors);
    process.exit(1);
  }
  console.log('[ape-acu/validate-curriculum] APROVADO (100% íntegro):', result.summary);
}
