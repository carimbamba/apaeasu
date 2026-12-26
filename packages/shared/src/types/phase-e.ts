import type { SubscriptionTier } from './user';

export type CertificateScope = 'content_unit' | 'research_foundations' | 'research_dossier';

export interface VerifiableCertificate {
  id: string;
  verificationCode: string;
  userId: string;
  holderName: string;
  scope: CertificateScope;
  targetId: string;
  title: string;
  subtitle: string;
  bnccCodes: string[];
  verificationHash: string;
  metadata: Record<string, unknown>;
  issuedAt: string;
}

export interface IssueCertificateRequest {
  scope: CertificateScope;
  targetId: string;
}

export interface CertificateVerificationResponse {
  valid: boolean;
  verifiedAt: string;
  certificate: VerifiableCertificate | null;
}

export type OnhbTeamRole = 'student' | 'advisor';

export interface OnhbTeamMember {
  userId: string;
  displayName: string;
  role: OnhbTeamRole;
  joinedAt: string;
}

export interface OnhbTeam {
  id: string;
  name: string;
  inviteCode: string;
  schoolName: string | null;
  createdByUserId: string;
  collectiveTarget: number;
  collectiveDossiersCompleted: number;
  seasonLevel: number;
  studentCount: number;
  advisorCount: number;
  members: OnhbTeamMember[];
  createdAt: string;
}

export interface CreateTeamRequest {
  name: string;
  schoolName?: string;
  role?: OnhbTeamRole;
  collectiveTarget?: number;
}

export interface JoinTeamRequest {
  inviteCode: string;
  role: OnhbTeamRole;
}

export type BillingWebhookProvider = 'stripe' | 'asaas' | 'mercadopago' | 'sandbox';

export type BillingWebhookEventType =
  | 'subscription.activated'
  | 'subscription.canceled'
  | 'subscription.expired';

export interface BillingWebhookPayload {
  eventId: string;
  provider: BillingWebhookProvider;
  eventType: BillingWebhookEventType;
  userId: string;
  tier?: Exclude<SubscriptionTier, 'free'>;
  expiresAt?: string;
  schoolCode?: string;
}

export interface BillingWebhookResponse {
  status: 'processed' | 'duplicate';
  eventId: string;
  tier: SubscriptionTier;
  processedAt: string;
}

export type SchoolMembershipRole = 'student' | 'teacher' | 'admin';

export interface ActivateSchoolMembershipRequest {
  schoolCode: string;
  role: SchoolMembershipRole;
}

export interface TeacherBnccMetric {
  code: string;
  stage: string;
  description: string;
  masteredStudents: number;
  totalStudents: number;
  coveragePercent: number;
}

export interface TeacherDashboardResponse {
  schoolCode: string;
  totalStudents: number;
  activeLast7d: number;
  bnccCoverage: TeacherBnccMetric[];
  researchStats: {
    foundationCompletions: number;
    dossierSubmissions: number;
    dossiersPassed: number;
    averageScore: number | null;
  };
  teamsCount: number;
  certificatesIssued: number;
}
