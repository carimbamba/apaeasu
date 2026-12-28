import type {
  ActivateSchoolMembershipRequest,
  AuthResponse,
  CertificateVerificationResponse,
  CompleteSessionRequest,
  CompleteSessionResponse,
  ConfigResponse,
  CoursePathResponse,
  CourseSummary,
  CreateSessionRequest,
  CreateSessionResponse,
  CreateTeamRequest,
  DailyArchiveTodayResponse,
  DossierEvaluationResult,
  DossierSubmissionRequest,
  ExperimentRecord,
  FamilyInviteRequest,
  FamilyInviteResponse,
  GlossaryResponse,
  HealthResponse,
  HeartsState,
  IssueCertificateRequest,
  JandaiaVoiceMode,
  JoinTeamRequest,
  JumpUnitResponse,
  LeaderboardCurrentResponse,
  LeagueReactionCode,
  LoginAuthRequest,
  MockCheckoutRequest,
  MockCheckoutResponse,
  NotificationsResponse,
  OnhbTeam,
  PatchUserRequest,
  PurchaseShopItemRequest,
  PurchaseShopItemResponse,
  QuestBatchProgressRequest,
  QuestBatchProgressResponse,
  QuestsResponse,
  RegisterAuthRequest,
  RemoveHeartRequest,
  ResearchDossier,
  ResearchOverviewResponse,
  SchoolMembershipRole,
  ShopItemsResponse,
  SocialFeedResponse,
  SocialFollowRequest,
  SubscriptionPreviewRequest,
  SubscriptionPreviewResponse,
  SyncBatchRequest,
  SyncBatchResponse,
  TeacherDashboardResponse,
  TelemetryBatchRequest,
  TrialAuthRequest,
  UserDataExportResponse,
  UserHydrationResponse,
  UserMistakeRecord,
  UserProfile,
  VerifiableCertificate,
} from '@ape-acu/shared';

const DEFAULT_API_BASE_URL = 'http://127.0.0.1:3001';
export const SESSION_COMPLETE_TIMEOUT_MS = 10_000;
export const DEFAULT_REQUEST_TIMEOUT_MS = 12_000;
export const MAX_BACKOFF_DELAY_MS = 240_000;
export const BASE_BACKOFF_DELAY_MS = 250;

export function getApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  const browserWindow =
    typeof window !== 'undefined' && typeof window.location !== 'undefined' ? window : undefined;
  const browserOrigin =
    browserWindow?.location?.origin && browserWindow.location.origin !== 'null'
      ? browserWindow.location.origin.replace(/\/+$/, '')
      : '';

  if (envUrl && envUrl.length > 0) {
    if (envUrl === 'same-origin' || envUrl === '/') {
      return browserOrigin;
    }
    return envUrl.replace(/\/+$/, '');
  }

  if (browserWindow && browserOrigin.length > 0) {
    const { hostname, port } = browserWindow.location;
    const isLocalExpoDevPort =
      (hostname === 'localhost' || hostname === '127.0.0.1') &&
      (port === '8081' || port === '19006' || port === '4173');
    if (isLocalExpoDevPort) {
      return DEFAULT_API_BASE_URL;
    }
    return browserOrigin;
  }

  return DEFAULT_API_BASE_URL;
}

/**
 * Generates an RFC 4122 UUID v4 for Idempotency-Key and local session identifiers.
 */
export function generateUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Exponential backoff with jitter (250ms * 2^(k-1) * (0.75 + 2 * random * 0.25)), capped at 240000ms.
 */
export function computeBackoffDelayMs(attempt: number): number {
  const k = Math.max(1, attempt);
  const jitter = 0.75 + 2 * Math.random() * 0.25;
  const raw = BASE_BACKOFF_DELAY_MS * Math.pow(2, k - 1) * jitter;
  return Math.min(MAX_BACKOFF_DELAY_MS, Math.round(raw));
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  isNetworkError: boolean;
  retryable: boolean;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    details?: unknown;
    isNetworkError?: boolean;
    retryable?: boolean;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
    this.isNetworkError = Boolean(params.isNetworkError);
    this.retryable = params.retryable ?? (this.isNetworkError || params.status >= 500 || params.status === 202);
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  idempotencyKey?: string;
  timeoutMs?: number;
  maxRetries?: number;
  simulatedOffline?: boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestJson<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  if (opts.simulatedOffline) {
    throw new ApiError({
      status: 0,
      code: 'OFFLINE_SIMULATED',
      message: 'Modo Sertão Offline ativado: requisição adiada para sincronização.',
      isNetworkError: true,
      retryable: true,
    });
  }

  const method = opts.method ?? 'GET';
  const url = `${getApiBaseUrl()}${path}`;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const maxRetries = opts.maxRetries ?? 0;

  let lastErr: ApiError | null = null;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
      if (opts.body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
      if (opts.token) {
        headers.Authorization = `Bearer ${opts.token}`;
      }
      if (opts.idempotencyKey) {
        headers['Idempotency-Key'] = opts.idempotencyKey;
      }

      const response = await fetch(url, {
        method,
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timer);

      const text = await response.text();
      const parsed = text.trim() ? (JSON.parse(text) as Record<string, unknown>) : {};

      if (response.status === 202 && method === 'PUT' && path.startsWith('/api/v1/sessions/')) {
        throw new ApiError({
          status: 202,
          code: 'SESSION_PROCESSING',
          message: 'Sessão em processamento no servidor.',
          retryable: true,
        });
      }

      if (!response.ok) {
        const noRetry = response.headers.get('no-retry') === 'true';
        const code = typeof parsed.error === 'string' ? parsed.error : `HTTP_${response.status}`;
        const message =
          typeof parsed.message === 'string'
            ? parsed.message
            : `Erro na requisição (${response.status}).`;
        throw new ApiError({
          status: response.status,
          code,
          message,
          details: parsed.details,
          retryable: !noRetry && response.status >= 500,
        });
      }

      return parsed as T;
    } catch (err) {
      clearTimeout(timer);
      const apiErr =
        err instanceof ApiError
          ? err
          : new ApiError({
              status: 0,
              code: err instanceof Error && err.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR',
              message:
                err instanceof Error && err.name === 'AbortError'
                  ? 'Tempo limite excedido ao contatar o servidor local.'
                  : 'Não foi possível conectar à API local do Ape-Açu.',
              isNetworkError: true,
              retryable: true,
            });

      lastErr = apiErr;
      if (!apiErr.retryable || attempt > maxRetries) {
        throw apiErr;
      }
      await sleep(computeBackoffDelayMs(attempt));
    }
  }

  throw lastErr ?? new ApiError({ status: 0, code: 'UNKNOWN', message: 'Erro desconhecido.', retryable: false });
}

export const apiClient = {
  getHealth(simulatedOffline = false): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/api/v1/health', { simulatedOffline });
  },

  startTrial(body: TrialAuthRequest, simulatedOffline = false): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/api/v1/auth/trial', {
      method: 'POST',
      body,
      simulatedOffline,
    });
  },

  register(
    body: RegisterAuthRequest,
    simulatedOffline = false,
    token?: string | null,
  ): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/api/v1/auth/register', {
      method: 'POST',
      body,
      token,
      simulatedOffline,
    });
  },

  logoutAll(token: string, simulatedOffline = false): Promise<{ ok: true; revokedCount: number }> {
    return requestJson<{ ok: true; revokedCount: number }>('/api/v1/auth/logout-all', {
      method: 'POST',
      token,
      simulatedOffline,
    });
  },

  login(body: LoginAuthRequest, simulatedOffline = false): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/api/v1/auth/login', {
      method: 'POST',
      body,
      simulatedOffline,
    });
  },

  logout(token: string, simulatedOffline = false): Promise<{ ok: true }> {
    return requestJson<{ ok: true }>('/api/v1/auth/logout', {
      method: 'POST',
      token,
      simulatedOffline,
    });
  },

  getMe(token: string, simulatedOffline = false): Promise<UserHydrationResponse> {
    return requestJson<UserHydrationResponse>('/api/v1/users/me', {
      token,
      simulatedOffline,
    });
  },

  patchMe(
    token: string,
    body: PatchUserRequest,
    simulatedOffline = false,
  ): Promise<{ user: UserProfile; heartsState: HeartsState }> {
    return requestJson<{ user: UserProfile; heartsState: HeartsState }>('/api/v1/users/me', {
      method: 'PATCH',
      token,
      body,
      simulatedOffline,
    });
  },

  getConfig(simulatedOffline = false): Promise<ConfigResponse> {
    return requestJson<ConfigResponse>('/api/v1/config', { simulatedOffline });
  },

  treatExperiment(
    token: string,
    name: string,
    body: { condition?: string; context?: string },
    idempotencyKey: string = generateUuid(),
    simulatedOffline = false,
  ): Promise<{ experiment: ExperimentRecord; treated: true }> {
    return requestJson<{ experiment: ExperimentRecord; treated: true }>(
      `/api/v1/experiments/${encodeURIComponent(name)}`,
      {
        method: 'PATCH',
        token,
        body,
        idempotencyKey,
        simulatedOffline,
      },
    );
  },

  getCourses(stage?: string, simulatedOffline = false): Promise<{ courses: CourseSummary[] }> {
    const query = stage ? `?stage=${encodeURIComponent(stage)}` : '';
    return requestJson<{ courses: CourseSummary[] }>(`/api/v1/courses${query}`, { simulatedOffline });
  },

  getCoursePath(
    token: string,
    courseId: string,
    prefetchAhead = 8,
    simulatedOffline = false,
  ): Promise<CoursePathResponse> {
    return requestJson<CoursePathResponse>(
      `/api/v1/courses/${encodeURIComponent(courseId)}/path?prefetchAhead=${prefetchAhead}`,
      { token, simulatedOffline },
    );
  },

  createSession(
    token: string,
    body: CreateSessionRequest,
    simulatedOffline = false,
  ): Promise<CreateSessionResponse> {
    return requestJson<CreateSessionResponse>('/api/v1/sessions', {
      method: 'POST',
      token,
      body,
      simulatedOffline,
    });
  },

  completeSession(
    token: string,
    sessionId: string,
    body: CompleteSessionRequest,
    idempotencyKey: string = generateUuid(),
    simulatedOffline = false,
  ): Promise<CompleteSessionResponse> {
    return requestJson<CompleteSessionResponse>(`/api/v1/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'PUT',
      token,
      body,
      idempotencyKey,
      timeoutMs: SESSION_COMPLETE_TIMEOUT_MS,
      maxRetries: 1,
      simulatedOffline,
    });
  },

  removeHeart(
    token: string,
    body: RemoveHeartRequest,
    idempotencyKey: string = generateUuid(),
    simulatedOffline = false,
  ): Promise<HeartsState> {
    return requestJson<HeartsState>('/api/v1/users/me/remove-heart', {
      method: 'PUT',
      token,
      body,
      idempotencyKey,
      simulatedOffline,
    });
  },

  getMistakes(
    token: string,
    limit = 10,
    simulatedOffline = false,
  ): Promise<{ mistakes: UserMistakeRecord[]; totalOpen: number }> {
    return requestJson<{ mistakes: UserMistakeRecord[]; totalOpen: number }>(
      `/api/v1/users/me/mistakes?limit=${limit}`,
      { token, simulatedOffline },
    );
  },

  resolveMistakes(
    token: string,
    challengeIds: string[],
    simulatedOffline = false,
  ): Promise<{ resolvedCount: number; remainingCount: number }> {
    return requestJson<{ resolvedCount: number; remainingCount: number }>(
      '/api/v1/users/me/mistakes/resolve',
      {
        method: 'POST',
        token,
        body: { challengeIds },
        simulatedOffline,
      },
    );
  },

  getShopItems(token: string, simulatedOffline = false): Promise<ShopItemsResponse> {
    return requestJson<ShopItemsResponse>('/api/v1/shop/items', { token, simulatedOffline });
  },

  purchaseShopItem(
    token: string,
    body: PurchaseShopItemRequest,
    idempotencyKey: string = generateUuid(),
    simulatedOffline = false,
  ): Promise<PurchaseShopItemResponse> {
    return requestJson<PurchaseShopItemResponse>('/api/v1/shop/purchase', {
      method: 'POST',
      token,
      body,
      idempotencyKey,
      simulatedOffline,
    });
  },

  previewSubscription(
    token: string,
    body: SubscriptionPreviewRequest,
    simulatedOffline = false,
  ): Promise<SubscriptionPreviewResponse> {
    return requestJson<SubscriptionPreviewResponse>('/api/v1/subscriptions/preview', {
      method: 'POST',
      token,
      body,
      simulatedOffline,
    });
  },

  mockCheckout(
    token: string,
    body: MockCheckoutRequest,
    idempotencyKey: string = generateUuid(),
    simulatedOffline = false,
  ): Promise<MockCheckoutResponse> {
    return requestJson<MockCheckoutResponse>('/api/v1/subscriptions/mock-checkout', {
      method: 'POST',
      token,
      body,
      idempotencyKey,
      simulatedOffline,
    });
  },

  manageFamilyInvite(
    token: string,
    body: FamilyInviteRequest,
    simulatedOffline = false,
  ): Promise<FamilyInviteResponse> {
    return requestJson<FamilyInviteResponse>('/api/v1/subscriptions/family/invite', {
      method: 'POST',
      token,
      body,
      simulatedOffline,
    });
  },

  getQuests(token: string, simulatedOffline = false): Promise<QuestsResponse> {
    return requestJson<QuestsResponse>('/api/v1/quests', { token, simulatedOffline });
  },

  postQuestProgressBatch(
    token: string,
    body: QuestBatchProgressRequest,
    idempotencyKey: string = generateUuid(),
    simulatedOffline = false,
  ): Promise<QuestBatchProgressResponse> {
    return requestJson<QuestBatchProgressResponse>('/api/v1/quests/progress/batch', {
      method: 'POST',
      token,
      body,
      idempotencyKey,
      simulatedOffline,
    });
  },

  getLeaderboard(token: string, simulatedOffline = false): Promise<LeaderboardCurrentResponse> {
    return requestJson<LeaderboardCurrentResponse>('/api/v1/leaderboards/current', {
      token,
      simulatedOffline,
    });
  },

  setLeaderboardReaction(
    token: string,
    reactionCode: LeagueReactionCode,
    simulatedOffline = false,
  ): Promise<{ ok: true; reactionCode: LeagueReactionCode }> {
    return requestJson<{ ok: true; reactionCode: LeagueReactionCode }>(
      '/api/v1/leaderboards/current/reaction',
      {
        method: 'PATCH',
        token,
        body: { reactionCode },
        simulatedOffline,
      },
    );
  },

  getSocialFeed(token: string, simulatedOffline = false): Promise<SocialFeedResponse> {
    return requestJson<SocialFeedResponse>('/api/v1/social/feed', { token, simulatedOffline });
  },

  postSocialAction(
    token: string,
    body: SocialFollowRequest,
    simulatedOffline = false,
  ): Promise<{ ok: true; updatedItem: unknown }> {
    return requestJson<{ ok: true; updatedItem: unknown }>('/api/v1/social/follow', {
      method: 'POST',
      token,
      body,
      simulatedOffline,
    });
  },

  getNotifications(token: string, simulatedOffline = false): Promise<NotificationsResponse> {
    return requestJson<NotificationsResponse>('/api/v1/notifications', {
      token,
      simulatedOffline,
    });
  },

  ackNotifications(
    token: string,
    notificationIds: string[],
    simulatedOffline = false,
  ): Promise<{ acknowledgedCount: number }> {
    return requestJson<{ acknowledgedCount: number }>('/api/v1/notifications/ack', {
      method: 'POST',
      token,
      body: { notificationIds },
      simulatedOffline,
    });
  },

  sendTelemetryBatch(
    body: TelemetryBatchRequest,
    token?: string | null,
    simulatedOffline = false,
  ): Promise<{ accepted: number }> {
    return requestJson<{ accepted: number }>('/api/v1/telemetry/batch', {
      method: 'POST',
      token,
      body,
      simulatedOffline,
    });
  },

  syncBatch(
    token: string,
    body: SyncBatchRequest,
    simulatedOffline = false,
  ): Promise<SyncBatchResponse> {
    return requestJson<SyncBatchResponse>('/api/v1/sync/batch', {
      method: 'POST',
      token,
      body,
      simulatedOffline,
    });
  },

  getGlossary(
    params?: { q?: string; claimId?: string; unit?: number },
    simulatedOffline = false,
  ): Promise<GlossaryResponse> {
    const search = new URLSearchParams();
    if (params?.q) search.set('q', params.q);
    if (params?.claimId) search.set('claimId', params.claimId);
    if (params?.unit !== undefined) search.set('unit', String(params.unit));
    const qs = search.toString();
    return requestJson<GlossaryResponse>(`/api/v1/glossary${qs ? `?${qs}` : ''}`, {
      simulatedOffline,
    });
  },

  jumpToUnit(
    token: string,
    courseId: string,
    unitIndex: number,
    simulatedOffline = false,
  ): Promise<JumpUnitResponse> {
    return requestJson<JumpUnitResponse>(
      `/api/v1/courses/${encodeURIComponent(courseId)}/jump-unit`,
      { method: 'POST', token, body: { unitIndex }, simulatedOffline },
    );
  },

  exportUserData(token: string, simulatedOffline = false): Promise<UserDataExportResponse> {
    return requestJson<UserDataExportResponse>('/api/v1/users/me/export', {
      token,
      simulatedOffline,
    });
  },

  deleteAccount(token: string, simulatedOffline = false): Promise<{ deleted: true }> {
    return requestJson<{ deleted: true }>('/api/v1/users/me', {
      method: 'DELETE',
      token,
      simulatedOffline,
    });
  },

  getResearchOverview(token: string, simulatedOffline = false): Promise<ResearchOverviewResponse> {
    return requestJson<ResearchOverviewResponse>('/api/v1/research/overview', {
      token,
      simulatedOffline,
    });
  },

  completeResearchFoundation(
    token: string,
    moduleId: string,
    selectedOptionId: string,
    voiceMode: JandaiaVoiceMode,
    simulatedOffline = false,
  ): Promise<{ moduleId: string; correct: boolean; xpAwarded: number; feedback: string; completed: boolean }> {
    return requestJson(`/api/v1/research/foundations/${encodeURIComponent(moduleId)}/complete`, {
      method: 'POST',
      token,
      body: { selectedOptionId, voiceMode },
      simulatedOffline,
    });
  },

  getResearchDossier(
    token: string,
    dossierId: string,
    simulatedOffline = false,
  ): Promise<{ dossier: ResearchDossier; lastEvaluation: DossierEvaluationResult | null }> {
    return requestJson(`/api/v1/research/dossiers/${encodeURIComponent(dossierId)}`, {
      token,
      simulatedOffline,
    });
  },

  submitResearchDossier(
    token: string,
    dossierId: string,
    body: DossierSubmissionRequest,
    simulatedOffline = false,
  ): Promise<{ submissionId: string; evaluation: DossierEvaluationResult; xpAwarded: number; smtAwarded: number }> {
    return requestJson(`/api/v1/research/dossiers/${encodeURIComponent(dossierId)}/submit`, {
      method: 'POST',
      token,
      body,
      simulatedOffline,
    });
  },

  getDailyArchive(token: string, simulatedOffline = false): Promise<DailyArchiveTodayResponse> {
    return requestJson<DailyArchiveTodayResponse>('/api/v1/archive/today', {
      token,
      simulatedOffline,
    });
  },

  answerDailyArchive(
    token: string,
    selectedOptionId: string,
    simulatedOffline = false,
  ): Promise<{ dateKey: string; cardId: string; correct: boolean; xpAwarded: number; explanation: string }> {
    return requestJson('/api/v1/archive/today/answer', {
      method: 'POST',
      token,
      body: { selectedOptionId },
      simulatedOffline,
    });
  },

  getCertificates(token: string, simulatedOffline = false): Promise<{ certificates: VerifiableCertificate[] }> {
    return requestJson('/api/v1/certificates', { token, simulatedOffline });
  },

  issueCertificate(
    token: string,
    body: IssueCertificateRequest,
    simulatedOffline = false,
  ): Promise<{ certificate: VerifiableCertificate; created: boolean }> {
    return requestJson('/api/v1/certificates/issue', {
      method: 'POST',
      token,
      body,
      simulatedOffline,
    });
  },

  verifyCertificate(code: string, simulatedOffline = false): Promise<CertificateVerificationResponse> {
    return requestJson(`/api/v1/certificates/verify/${encodeURIComponent(code)}`, {
      simulatedOffline,
    });
  },

  getCertificateHtmlUrl(code: string): string {
    return `${getApiBaseUrl()}/api/v1/certificates/verify/${encodeURIComponent(code)}/html`;
  },

  getTeams(token: string, simulatedOffline = false): Promise<{ teams: OnhbTeam[] }> {
    return requestJson('/api/v1/teams', { token, simulatedOffline });
  },

  createTeam(token: string, body: CreateTeamRequest, simulatedOffline = false): Promise<{ team: OnhbTeam }> {
    return requestJson('/api/v1/teams', { method: 'POST', token, body, simulatedOffline });
  },

  joinTeam(token: string, body: JoinTeamRequest, simulatedOffline = false): Promise<{ team: OnhbTeam }> {
    return requestJson('/api/v1/teams/join', { method: 'POST', token, body, simulatedOffline });
  },

  activateSchoolMembership(
    token: string,
    body: ActivateSchoolMembershipRequest,
    simulatedOffline = false,
  ): Promise<{ schoolCode: string; role: SchoolMembershipRole; verified: true; schoolsMode: true }> {
    return requestJson('/api/v1/schools/membership', {
      method: 'POST',
      token,
      body,
      simulatedOffline,
    });
  },

  getTeacherDashboard(token: string, simulatedOffline = false): Promise<TeacherDashboardResponse> {
    return requestJson('/api/v1/teacher/dashboard', { token, simulatedOffline });
  },
};
