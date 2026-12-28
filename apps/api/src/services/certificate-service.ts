import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  CEARA_PILOT_COURSE,
  RESEARCH_BUNDLE,
  type CertificateScope,
  type CertificateVerificationResponse,
  type IssueCertificateRequest,
  type VerifiableCertificate,
} from '@ape-acu/shared';
import { runInTransaction } from '../db/client.ts';
import { HttpError } from './errors.ts';
import { getUserRowOrThrow } from './user-mapper.ts';

const DEV_CERT_SECRET = 'ape-acu-local-cert-secret';

function getCertSecret(): string {
  const configured = process.env.APE_ACU_CERT_SECRET?.trim();
  if (configured && configured.length > 0) {
    if (
      process.env.NODE_ENV === 'production' &&
      (configured.length < 32 || configured === DEV_CERT_SECRET)
    ) {
      throw new Error(
        '[SEC-01] APE_ACU_CERT_SECRET em produção deve ter ao menos 32 caracteres e não pode usar o valor padrão de desenvolvimento.',
      );
    }
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('[SEC-01] APE_ACU_CERT_SECRET obrigatório em NODE_ENV=production.');
  }
  return DEV_CERT_SECRET;
}

export function computeCertificateHmac(fields: {
  verificationCode: string;
  userId: string;
  scope: CertificateScope;
  targetId: string;
  issuedAt: string;
}): string {
  const payload = `${fields.verificationCode}|${fields.userId}|${fields.scope}|${fields.targetId}|${fields.issuedAt}`;
  return crypto.createHmac('sha256', getCertSecret()).update(payload).digest('hex');
}

interface CertificateRow {
  id: string;
  verification_code: string;
  user_id: string;
  holder_name: string;
  scope: CertificateScope;
  target_id: string;
  title: string;
  subtitle: string;
  bncc_codes_json: string;
  verification_hash: string;
  metadata_json: string;
  issued_at: string;
}

function mapCertificateRow(row: CertificateRow): VerifiableCertificate {
  return {
    id: row.id,
    verificationCode: row.verification_code,
    userId: row.user_id,
    holderName: row.holder_name,
    scope: row.scope,
    targetId: row.target_id,
    title: row.title,
    subtitle: row.subtitle,
    bnccCodes: JSON.parse(row.bncc_codes_json) as string[],
    verificationHash: row.verification_hash,
    metadata: JSON.parse(row.metadata_json) as Record<string, unknown>,
    issuedAt: row.issued_at,
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDatePtBr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()}`;
}

export function listUserCertificates(db: DatabaseSync, userId: string): VerifiableCertificate[] {
  getUserRowOrThrow(db, userId);
  const rows = db
    .prepare(
      `SELECT vc.*, u.display_name AS holder_name
       FROM verifiable_certificates vc
       JOIN users u ON u.id = vc.user_id
       WHERE vc.user_id = ?
       ORDER BY vc.issued_at DESC`,
    )
    .all(userId) as unknown as CertificateRow[];
  return rows.map(mapCertificateRow);
}

export function issueCertificate(
  db: DatabaseSync,
  userId: string,
  req: IssueCertificateRequest,
  nowMs: number = Date.now(),
): { certificate: VerifiableCertificate; created: boolean } {
  return runInTransaction(db, () => {
  const user = getUserRowOrThrow(db, userId);
  const scope = req.scope;
  const targetId = String(req.targetId ?? '').trim();

  if (!targetId) {
    throw new HttpError(400, 'INVALID_TARGET', 'targetId é obrigatório para emitir certificado.');
  }

  // Idempotent return if already issued
  const existing = db
    .prepare(
      `SELECT vc.*, u.display_name AS holder_name
       FROM verifiable_certificates vc
       JOIN users u ON u.id = vc.user_id
       WHERE vc.user_id = ? AND vc.scope = ? AND vc.target_id = ?`,
    )
    .get(userId, scope, targetId) as CertificateRow | undefined;

  if (existing) {
    return { certificate: mapCertificateRow(existing), created: false };
  }

  let title = '';
  let subtitle = '';
  let bnccCodes: string[] = [];
  let metadata: Record<string, unknown> = {};

  if (scope === 'content_unit') {
    const unitIndex = Number(targetId);
    if (!Number.isInteger(unitIndex) || unitIndex < 1) {
      throw new HttpError(400, 'INVALID_UNIT', 'Unidade inválida para certificação.');
    }

    const unitNodes = db
      .prepare(
        `SELECT cn.id, cn.unit_title, cn.node_type, cn.bncc_codes_json, unp.state
         FROM curriculum_nodes cn
         LEFT JOIN user_node_progress unp ON unp.node_id = cn.id AND unp.user_id = ?
         WHERE cn.course_id = ? AND cn.unit_index = ? AND cn.node_type != 'chest'`,
      )
      .all(userId, user.current_course_id, unitIndex) as Array<{
      id: string;
      unit_title: string;
      node_type: string;
      bncc_codes_json: string;
      state: string | null;
    }>;

    if (unitNodes.length === 0) {
      throw new HttpError(404, 'UNIT_NOT_FOUND', `Unidade ${unitIndex} não encontrada.`);
    }

    const passedNodes = unitNodes.filter((n) => n.state === 'passed' || n.state === 'legendary');
    const reviewOrTestPassed = unitNodes.some(
      (n) =>
        (n.node_type === 'unit_test' || n.node_type === 'unit_review') &&
        (n.state === 'passed' || n.state === 'legendary'),
    );
    const ratio = passedNodes.length / unitNodes.length;

    if (!reviewOrTestPassed && ratio < 0.5) {
      throw new HttpError(
        403,
        'CERTIFICATE_NOT_ELIGIBLE',
        `Conclua ao menos 50% da Unidade ${unitIndex} ou aprove o Teste/Revisão da Unidade para emitir o certificado.`,
      );
    }

    const bnccSet = new Set<string>();
    for (const n of unitNodes) {
      for (const code of JSON.parse(n.bncc_codes_json) as string[]) {
        bnccSet.add(code);
      }
    }
    bnccCodes = Array.from(bnccSet);
    title = `Unidade ${unitIndex}: ${unitNodes[0]!.unit_title}`;
    subtitle = `Ambiente Conteúdo • ${CEARA_PILOT_COURSE.course.title}`;
    metadata = {
      passedNodes: passedNodes.length,
      totalNodes: unitNodes.length,
      completionPercent: Math.round(ratio * 100),
    };
  } else if (scope === 'research_foundations') {
    const requiredIds = RESEARCH_BUNDLE.foundationModules.map((m) => m.id);
    const doneRows = db
      .prepare(
        `SELECT module_id FROM research_foundation_progress
         WHERE user_id = ? AND completed = 1`,
      )
      .all(userId) as Array<{ module_id: string }>;
    const doneSet = new Set(doneRows.map((r) => r.module_id));
    const missing = requiredIds.filter((id) => !doneSet.has(id));

    if (missing.length > 0) {
      throw new HttpError(
        403,
        'CERTIFICATE_NOT_ELIGIBLE',
        `Conclua os 4 módulos da Caixa de Ferramentas do Historiador para emitir este certificado (faltam ${missing.length}).`,
      );
    }

    bnccCodes = ['EF06HI02', 'EM13CHS101', 'EM13CHS102'];
    title = 'Caixa de Ferramentas do Historiador';
    subtitle = 'Ambiente Pesquisa • Fundamentos Metodológicos (Bloch, Le Goff, Koselleck, Ginzburg, Farge)';
    metadata = { modulesCompleted: requiredIds.length };
  } else if (scope === 'research_dossier') {
    const dossier = RESEARCH_BUNDLE.dossiers.find((d) => d.id === targetId);
    if (!dossier) {
      throw new HttpError(404, 'DOSSIER_NOT_FOUND', `Dossiê não encontrado: ${targetId}`);
    }

    const bestSub = db
      .prepare(
        `SELECT MAX(score) AS best_score FROM research_dossier_submissions
         WHERE user_id = ? AND dossier_id = ? AND passed = 1`,
      )
      .get(userId, targetId) as { best_score: number | null };

    if (!bestSub || bestSub.best_score === null) {
      throw new HttpError(
        403,
        'CERTIFICATE_NOT_ELIGIBLE',
        'Aprofunde e aprove este dossiê na Mesa de Análise Documental antes de emitir o certificado.',
      );
    }

    bnccCodes = dossier.linkedBnccCodes;
    title = dossier.title;
    subtitle = `Ambiente Pesquisa • Dossiê Documental (${dossier.periodBr})`;
    metadata = { bestScore: bestSub.best_score, areaId: dossier.areaId };
  } else {
    throw new HttpError(400, 'INVALID_SCOPE', 'Escopo de certificado inválido.');
  }

  const nowIso = new Date(nowMs).toISOString();
  const year = new Date(nowMs).getUTCFullYear();
  const randHex = crypto.randomBytes(4).toString('hex').toUpperCase();
  const verificationCode = `APE-${year}-${randHex}`;
  const id = `cert_${crypto.randomUUID()}`;
  const verificationHash = computeCertificateHmac({
    verificationCode,
    userId,
    scope,
    targetId,
    issuedAt: nowIso,
  });

  db.prepare(
    `INSERT INTO verifiable_certificates
     (id, verification_code, user_id, scope, target_id, title, subtitle, bncc_codes_json, verification_hash, metadata_json, issued_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    verificationCode,
    userId,
    scope,
    targetId,
    title,
    subtitle,
    JSON.stringify(bnccCodes),
    verificationHash,
    JSON.stringify(metadata),
    nowIso,
  );

  const inserted = db
    .prepare(
      `SELECT vc.*, u.display_name AS holder_name
       FROM verifiable_certificates vc
       JOIN users u ON u.id = vc.user_id
       WHERE vc.id = ?`,
    )
    .get(id) as unknown as CertificateRow;

  return { certificate: mapCertificateRow(inserted), created: true };
  });
}

export function verifyCertificatePublic(
  db: DatabaseSync,
  rawCode: string,
  nowMs: number = Date.now(),
): CertificateVerificationResponse {
  const code = rawCode.trim().toUpperCase();
  const verifiedAt = new Date(nowMs).toISOString();
  const row = db
    .prepare(
      `SELECT vc.*, u.display_name AS holder_name
       FROM verifiable_certificates vc
       JOIN users u ON u.id = vc.user_id
       WHERE UPPER(vc.verification_code) = ?`,
    )
    .get(code) as CertificateRow | undefined;

  if (!row) {
    return { valid: false, verifiedAt, certificate: null };
  }

  const expectedHash = computeCertificateHmac({
    verificationCode: row.verification_code,
    userId: row.user_id,
    scope: row.scope,
    targetId: row.target_id,
    issuedAt: row.issued_at,
  });
  const storedBuf = Buffer.from(row.verification_hash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  const valid = storedBuf.length === expectedBuf.length && crypto.timingSafeEqual(storedBuf, expectedBuf);

  return {
    valid,
    verifiedAt,
    certificate: valid ? mapCertificateRow(row) : null,
  };
}

export function renderCertificatePrintableHtml(cert: VerifiableCertificate): string {
  const bnccList = cert.bnccCodes.length > 0 ? cert.bnccCodes.map((c) => escapeHtml(c)).join(' · ') : 'BNCC História';
  const shortHash = escapeHtml(cert.verificationHash.slice(0, 20));
  const issuedBr = escapeHtml(formatDatePtBr(cert.issuedAt));
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Certificado Ape-Açu — ${escapeHtml(cert.verificationCode)}</title>
<style>
  @page { size: A4 landscape; margin: 16mm; }
  body { font-family: system-ui, -apple-system, sans-serif; background: #FAF6EE; color: #1B231E; margin: 0; padding: 24px; }
  .sheet { max-width: 960px; margin: 0 auto; background: #FFFFFF; border: 6px double #134B6B; border-radius: 16px; padding: 40px 48px; box-sizing: border-box; }
  .brand { font-size: 13px; letter-spacing: 2px; text-transform: uppercase; color: #167956; font-weight: 800; }
  h1 { font-size: 30px; margin: 12px 0 8px; color: #134B6B; }
  .holder { font-size: 26px; font-weight: 800; margin: 18px 0 6px; border-bottom: 2px solid #DFD5C0; padding-bottom: 8px; display: inline-block; }
  .title { font-size: 20px; font-weight: 700; margin: 12px 0 4px; }
  .subtitle { font-size: 14px; color: #3E4C43; margin: 0 0 18px; }
  .meta { font-size: 12px; color: #3E4C43; line-height: 1.7; background: #F5EFE2; padding: 14px 18px; border-radius: 10px; }
  .actions { margin-top: 20px; text-align: right; }
  button { background: #134B6B; color: #FFFFFF; border: none; border-radius: 8px; padding: 10px 18px; font-weight: 700; cursor: pointer; }
  @media print { body { background: #FFFFFF; padding: 0; } .actions { display: none; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="brand">Ape-Açu • Plataforma de História do Ceará &amp; BNCC</div>
    <h1>Certificado Verificável de Conclusão</h1>
    <p>Certificamos que</p>
    <div class="holder">${escapeHtml(cert.holderName)}</div>
    <p>concluiu com êxito a etapa educacional:</p>
    <div class="title">${escapeHtml(cert.title)}</div>
    <p class="subtitle">${escapeHtml(cert.subtitle)}</p>
    <div class="meta">
      <strong>Código de Verificação Pública:</strong> ${escapeHtml(cert.verificationCode)}<br />
      <strong>Data de Emissão:</strong> ${issuedBr}<br />
      <strong>Habilidades BNCC associadas:</strong> ${bnccList}<br />
      <strong>Assinatura HMAC-SHA256 (prefixo):</strong> <code>${shortHash}…</code><br />
      <em>Nota: documento educacional emitido pela plataforma Ape-Açu com integridade verificável via API pública.</em>
    </div>
    <div class="actions">
      <button onclick="window.print()">Imprimir / Salvar em PDF</button>
    </div>
  </div>
</body>
</html>`;
}
