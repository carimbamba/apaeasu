import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import {
  RESEARCH_BUNDLE,
  type AuthResponse,
  type BillingWebhookResponse,
  type CertificateVerificationResponse,
  type OnhbTeam,
  type TeacherDashboardResponse,
  type VerifiableCertificate,
} from '@ape-acu/shared';
import { openDatabase } from '../../apps/api/src/db/client.ts';
import { seedDatabase } from '../../apps/api/src/db/seed.ts';
import { createRequestHandler } from '../../apps/api/src/router.ts';
import { signBillingPayload } from '../../apps/api/src/services/billing-webhook-service.ts';

let db: DatabaseSync;
let server: http.Server;
let baseUrl: string;

async function api<T>(
  method: string,
  path: string,
  opts?: { token?: string; body?: unknown; headers?: Record<string, string> },
): Promise<{ status: number; data: T; rawText: string; contentType: string | null }> {
  const headers: Record<string, string> = { ...(opts?.headers ?? {}) };
  if (opts?.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (opts?.token) headers.Authorization = `Bearer ${opts.token}`;
  const bodyStr =
    typeof opts?.body === 'string'
      ? opts.body
      : opts?.body !== undefined
        ? JSON.stringify(opts.body)
        : undefined;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: bodyStr,
  });
  const rawText = await res.text();
  const contentType = res.headers.get('content-type');
  const data =
    contentType?.includes('application/json') && rawText
      ? (JSON.parse(rawText) as T)
      : ({} as T);
  return { status: res.status, data, rawText, contentType };
}

async function createTrial(stagePreference: 'EM_1_3' | 'EF2_8' = 'EM_1_3'): Promise<AuthResponse> {
  const res = await api<AuthResponse>('POST', '/api/v1/auth/trial', {
    body: { stagePreference, courseId: 'ceara-em-piloto', xpGoal: 20 },
  });
  assert.equal(res.status, 201);
  return res.data;
}

before(async () => {
  db = openDatabase(':memory:');
  seedDatabase(db);
  server = http.createServer(
    createRequestHandler(db, () => Date.now(), {
      staticDir: false,
      disableRateLimit: true,
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  db.close();
});

describe('Fase E: Certificados, Equipes ONHB, Painel Docente & Webhook Assinado', () => {
  it('gates certificate issuance until eligible, issues idempotently, and verifies publicly in JSON + HTML A4', async () => {
    const user = await createTrial();

    const denied = await api<{ error: string }>('POST', '/api/v1/certificates/issue', {
      token: user.token,
      body: { scope: 'research_dossier', targetId: 'dos-social-jangadeiros' },
    });
    assert.equal(denied.status, 403);
    assert.equal(denied.data.error, 'CERTIFICATE_NOT_ELIGIBLE');

    // Approve the free pilot dossier
    const pilot = RESEARCH_BUNDLE.dossiers.find((d) => d.id === 'dos-social-jangadeiros')!;
    const relevantIds = pilot.documents
      .flatMap((d) => d.highlightSegments)
      .filter((s) => s.isRelevantEvidence)
      .map((s) => s.id);
    const submitRes = await api('POST', `/api/v1/research/dossiers/${pilot.id}/submit`, {
      token: user.token,
      body: {
        selectedOptionStep1: pilot.step1ExternalCritique.correctOptionId,
        selectedSegmentIds: relevantIds,
        selectedOptionStep3: pilot.step3Comparison.correctOptionId,
        opinionText:
          'No contexto do tráfico interprovincial de 1881 a 1884 em Fortaleza, o bloqueio dos jangadeiros e a ata da Sociedade Libertadora mostram intencionalidade militante, silêncios de memória e protagonismo popular múltiplo.',
        voiceMode: 'historiador',
      },
    });
    assert.equal(submitRes.status, 200);

    const issued = await api<{ certificate: VerifiableCertificate; created: boolean }>(
      'POST',
      '/api/v1/certificates/issue',
      {
        token: user.token,
        body: { scope: 'research_dossier', targetId: pilot.id },
      },
    );
    assert.equal(issued.status, 201);
    assert.equal(issued.data.created, true);
    assert.ok(issued.data.certificate.verificationCode.startsWith('APE-'));

    // Re-issue is idempotent
    const reissued = await api<{ certificate: VerifiableCertificate; created: boolean }>(
      'POST',
      '/api/v1/certificates/issue',
      {
        token: user.token,
        body: { scope: 'research_dossier', targetId: pilot.id },
      },
    );
    assert.equal(reissued.status, 200);
    assert.equal(reissued.data.created, false);
    assert.equal(reissued.data.certificate.verificationCode, issued.data.certificate.verificationCode);

    // Public JSON verification
    const verifyOk = await api<CertificateVerificationResponse>(
      'GET',
      `/api/v1/certificates/verify/${issued.data.certificate.verificationCode}`,
    );
    assert.equal(verifyOk.status, 200);
    assert.equal(verifyOk.data.valid, true);
    assert.equal(verifyOk.data.certificate?.title, pilot.title);

    // Public A4 HTML view
    const htmlRes = await api(
      'GET',
      `/api/v1/certificates/verify/${issued.data.certificate.verificationCode}/html`,
    );
    assert.equal(htmlRes.status, 200);
    assert.ok(htmlRes.contentType?.includes('text/html'));
    assert.ok(htmlRes.rawText.includes(issued.data.certificate.verificationCode));

    // Invalid code
    const verifyBad = await api<CertificateVerificationResponse>(
      'GET',
      '/api/v1/certificates/verify/APE-2026-00000000',
    );
    assert.equal(verifyBad.status, 200);
    assert.equal(verifyBad.data.valid, false);
    assert.equal(verifyBad.data.certificate, null);
  });

  it('enforces ONHB team limits (max 3 students + 1 advisor) and tracks collective dossiers', async () => {
    const advisor = await createTrial();
    const s1 = await createTrial();
    const s2 = await createTrial();
    const s3 = await createTrial();
    const s4 = await createTrial();
    const advisor2 = await createTrial();

    const created = await api<{ team: OnhbTeam }>('POST', '/api/v1/teams', {
      token: advisor.token,
      body: { name: 'Cariri na Fonte', schoolName: 'EEFM Fortaleza', role: 'advisor' },
    });
    assert.equal(created.status, 201);
    const code = created.data.team.inviteCode;
    assert.ok(code.startsWith('ONHB-'));

    // 3 students join
    for (const s of [s1, s2, s3]) {
      const joined = await api<{ team: OnhbTeam }>('POST', '/api/v1/teams/join', {
        token: s.token,
        body: { inviteCode: code, role: 'student' },
      });
      assert.equal(joined.status, 200);
    }

    // 4th student blocked
    const extraStudent = await api<{ error: string }>('POST', '/api/v1/teams/join', {
      token: s4.token,
      body: { inviteCode: code, role: 'student' },
    });
    assert.equal(extraStudent.status, 409);
    assert.equal(extraStudent.data.error, 'TEAM_ROLE_FULL');

    // 2nd advisor blocked
    const extraAdvisor = await api<{ error: string }>('POST', '/api/v1/teams/join', {
      token: advisor2.token,
      body: { inviteCode: code, role: 'advisor' },
    });
    assert.equal(extraAdvisor.status, 409);
    assert.equal(extraAdvisor.data.error, 'TEAM_ROLE_FULL');

    // Collective dossier progress updates when s1 passes a dossier
    const pilot = RESEARCH_BUNDLE.dossiers.find((d) => d.id === 'dos-social-jangadeiros')!;
    const relevantIds = pilot.documents
      .flatMap((d) => d.highlightSegments)
      .filter((seg) => seg.isRelevantEvidence)
      .map((seg) => seg.id);
    await api('POST', `/api/v1/research/dossiers/${pilot.id}/submit`, {
      token: s1.token,
      body: {
        selectedOptionStep1: pilot.step1ExternalCritique.correctOptionId,
        selectedSegmentIds: relevantIds,
        selectedOptionStep3: pilot.step3Comparison.correctOptionId,
        opinionText:
          'No contexto do tráfico interprovincial de 1881 a 1884 em Fortaleza, o bloqueio dos jangadeiros e a ata da Sociedade Libertadora mostram intencionalidade militante, silêncios de memória e protagonismo popular múltiplo.',
        voiceMode: 'escolar',
      },
    });

    const teamsAfter = await api<{ teams: OnhbTeam[] }>('GET', '/api/v1/teams', {
      token: advisor.token,
    });
    assert.equal(teamsAfter.status, 200);
    assert.equal(teamsAfter.data.teams[0]!.collectiveDossiersCompleted, 1);
    assert.equal(teamsAfter.data.teams[0]!.studentCount, 3);
    assert.equal(teamsAfter.data.teams[0]!.advisorCount, 1);
  });

  it('protects teacher dashboard via verified school membership and aggregates BNCC/research stats', async () => {
    const teacherReg = await api<AuthResponse>('POST', '/api/v1/auth/register', {
      body: {
        username: 'prof_ceara_e',
        displayName: 'Prof. Ceará',
        email: 'prof.ceara@escola.ce.gov.br',
        password: 'SenhaDocente!2026',
      },
    });
    assert.equal(teacherReg.status, 201);
    const teacher = teacherReg.data;
    const student = await createTrial();

    const blocked = await api<{ error: string }>('GET', '/api/v1/teacher/dashboard', {
      token: teacher.token,
    });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data.error, 'TEACHER_ROLE_REQUIRED');

    const studentCodeDenied = await api<{ error: string }>('POST', '/api/v1/schools/membership', {
      token: teacher.token,
      body: { schoolCode: 'CEARA-ESCOLA-2026', role: 'teacher' },
    });
    assert.equal(studentCodeDenied.status, 403);
    assert.equal(studentCodeDenied.data.error, 'TEACHER_INVITE_REQUIRED');

    const okTeacher = await api('POST', '/api/v1/schools/membership', {
      token: teacher.token,
      body: { schoolCode: 'DOCENTE-CEARA-2026', role: 'teacher' },
    });
    assert.equal(okTeacher.status, 200);

    await api('POST', '/api/v1/schools/membership', {
      token: student.token,
      body: { schoolCode: 'CEARA-ESCOLA-2026', role: 'student' },
    });

    // Complete 1 foundation module and mark 1 node passed for student
    await api('POST', '/api/v1/research/foundations/mod-bloch-oficio/complete', {
      token: student.token,
      body: { selectedOptionId: 'b', voiceMode: 'escolar' },
    });
    db.prepare(
      `UPDATE user_node_progress SET state = 'passed', finished_sessions = 1 WHERE user_id = ? AND node_id = 'u1-n1-povos-indigenas'`,
    ).run(student.user.id);

    const dash = await api<TeacherDashboardResponse>('GET', '/api/v1/teacher/dashboard', {
      token: teacher.token,
    });
    assert.equal(dash.status, 200);
    assert.equal(dash.data.schoolCode, 'CEARA-ESCOLA-2026');
    assert.equal(dash.data.totalStudents, 1);
    assert.equal(dash.data.researchStats.foundationCompletions, 1);
    assert.ok(dash.data.bnccCoverage.length >= 1);
    assert.equal(dash.data.bnccCoverage[0]!.coveragePercent, 100);
  });

  it('validates HMAC-signed billing webhooks idempotently and gates mock-checkout when disabled', async () => {
    const user = await createTrial();

    // Extended dossier initially locked
    const beforePay = await api('GET', '/api/v1/research/dossiers/dos-onhb-caldeirao-1936', {
      token: user.token,
    });
    assert.equal(beforePay.status, 403);

    const activateRaw = JSON.stringify({
      eventId: 'evt_phase_e_001',
      provider: 'asaas',
      eventType: 'subscription.activated',
      userId: user.user.id,
      tier: 'pesquisador',
    });

    // Invalid signature rejected
    const badSig = await api<{ error: string }>('POST', '/api/v1/billing/webhook', {
      body: activateRaw,
      headers: { 'X-ApeAcu-Signature': 'sha256=deadbeef' },
    });
    assert.equal(badSig.status, 401);
    assert.equal(badSig.data.error, 'INVALID_WEBHOOK_SIGNATURE');

    // Valid signature activates tier
    const sig = signBillingPayload(activateRaw);
    const okHook = await api<BillingWebhookResponse>('POST', '/api/v1/billing/webhook', {
      body: activateRaw,
      headers: { 'X-ApeAcu-Signature': sig },
    });
    assert.equal(okHook.status, 200);
    assert.equal(okHook.data.status, 'processed');
    assert.equal(okHook.data.tier, 'pesquisador');

    // Extended dossier now unlocked
    const afterPay = await api('GET', '/api/v1/research/dossiers/dos-onhb-caldeirao-1936', {
      token: user.token,
    });
    assert.equal(afterPay.status, 200);

    // Duplicate replay is idempotent
    const replay = await api<BillingWebhookResponse>('POST', '/api/v1/billing/webhook', {
      body: activateRaw,
      headers: { 'X-ApeAcu-Signature': sig },
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.data.status, 'duplicate');

    // Cancellation reverts to free
    const cancelRaw = JSON.stringify({
      eventId: 'evt_phase_e_002',
      provider: 'asaas',
      eventType: 'subscription.canceled',
      userId: user.user.id,
    });
    const cancelRes = await api<BillingWebhookResponse>('POST', '/api/v1/billing/webhook', {
      body: cancelRaw,
      headers: { 'X-ApeAcu-Signature': signBillingPayload(cancelRaw) },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data.tier, 'free');

    // Disable mock billing guard
    process.env.APE_ACU_ALLOW_MOCK_BILLING = 'false';
    try {
      const blockedMock = await api<{ error: string }>('POST', '/api/v1/subscriptions/mock-checkout', {
        token: user.token,
        body: { tier: 'pesquisador', billingCycle: 'monthly' },
      });
      assert.equal(blockedMock.status, 403);
      assert.equal(blockedMock.data.error, 'MOCK_BILLING_DISABLED');
    } finally {
      delete process.env.APE_ACU_ALLOW_MOCK_BILLING;
    }
  });
});
