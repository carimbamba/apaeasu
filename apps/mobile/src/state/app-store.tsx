import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  CEARA_PILOT_COURSE,
  ECONOMY_CONSTANTS,
  computeHeartsRegen,
  type BillingCycle,
  type ConfigResponse,
  type CoursePathResponse,
  type CourseSummary,
  type CreateSessionRequest,
  type CreateSessionResponse,
  type CompleteSessionRequest,
  type CompleteSessionResponse,
  type DailyArchiveTodayResponse,
  type DossierEvaluationResult,
  type DossierSubmissionRequest,
  type EntitlementState,
  type ExperimentRecord,
  type HeartsState,
  type InventoryItem,
  type JandaiaVoiceMode,
  type JumpUnitResponse,
  type LoginAuthRequest,
  type NotificationItem,
  type PatchUserRequest,
  type RegisterAuthRequest,
  type ResearchDossier,
  type ResearchOverviewResponse,
  type StageId,
  type StreakData,
  type SubscriptionTier,
  type TrialAuthRequest,
  type UserAchievementState,
  type UserDataExportResponse,
  type UserProfile,
  type XpSummaryDay,
} from '@ape-acu/shared';
import { createStorageAdapter, type LocalStorageAdapter } from '../storage/adapter';
import { ApiError, apiClient, generateUuid } from '../services/api-client';
import { SyncManager, type SyncFlushSummary } from '../services/sync-manager';
import { TelemetryService } from '../services/telemetry';
import { getPalette, type ThemePalette } from '../theme/tokens';

const KV_TOKEN = 'auth_token';
const KV_OFFLINE_SIM = 'simulated_offline';
const KV_USER_SNAPSHOT = 'user_snapshot';
const KV_AD_COUNTERS = 'simulated_ad_counters';

export interface AdCounters {
  bannerShowCount: number;
  bannerLastShowMs: number | null;
  practicePromoShowCount: number;
  practicePromoLastShowMs: number | null;
}

const DEFAULT_AD_COUNTERS: AdCounters = {
  bannerShowCount: 0,
  bannerLastShowMs: null,
  practicePromoShowCount: 0,
  practicePromoLastShowMs: null,
};

export interface ActiveSessionDraft {
  session: CreateSessionResponse['session'];
  offlineMode: boolean;
}

interface AppContextValue {
  initialized: boolean;
  loading: boolean;
  authToken: string | null;
  user: UserProfile | null;
  heartsState: HeartsState | null;
  entitlements: EntitlementState | null;
  inventory: InventoryItem[];
  streakData: StreakData | null;
  xpSummaries7d: XpSummaryDay[];
  experiments: Record<string, ExperimentRecord>;
  achievements: UserAchievementState[];
  activeBoostExpiresAt: string | null;
  config: ConfigResponse | null;
  courses: CourseSummary[];
  coursePath: CoursePathResponse | null;
  notifications: NotificationItem[];
  unreadCount: number;
  simulatedOffline: boolean;
  pendingSyncCount: number;
  lastSyncSummary: string | null;
  statusBanner: string | null;
  adCounters: AdCounters;
  activeSessionDraft: ActiveSessionDraft | null;
  quickRefVisible: boolean;
  palette: ThemePalette;
  clearStatusBanner: () => void;
  setActiveSessionDraft: (draft: ActiveSessionDraft | null) => void;
  setQuickRefVisible: (visible: boolean) => void;
  jumpToUnit: (unitIndex: number) => Promise<JumpUnitResponse>;
  exportUserData: () => Promise<UserDataExportResponse>;
  deleteAccount: () => Promise<void>;
  getResearchOverview: () => Promise<ResearchOverviewResponse>;
  completeResearchFoundation: (
    moduleId: string,
    selectedOptionId: string,
    voiceMode?: JandaiaVoiceMode,
  ) => Promise<{ moduleId: string; correct: boolean; xpAwarded: number; feedback: string; completed: boolean }>;
  getResearchDossier: (dossierId: string) => Promise<{ dossier: ResearchDossier; lastEvaluation: DossierEvaluationResult | null }>;
  submitResearchDossier: (
    dossierId: string,
    body: DossierSubmissionRequest,
  ) => Promise<{ submissionId: string; evaluation: DossierEvaluationResult; xpAwarded: number; smtAwarded: number }>;
  getDailyArchive: () => Promise<DailyArchiveTodayResponse>;
  answerDailyArchive: (selectedOptionId: string) => Promise<{ dateKey: string; cardId: string; correct: boolean; xpAwarded: number; explanation: string }>;
  startTrial: (req: TrialAuthRequest) => Promise<void>;
  register: (req: RegisterAuthRequest) => Promise<void>;
  login: (req: LoginAuthRequest) => Promise<void>;
  logout: () => Promise<void>;
  refreshAll: () => Promise<void>;
  refreshPath: (courseId?: string) => Promise<void>;
  updateProfile: (patch: PatchUserRequest) => Promise<void>;
  startLessonSession: (req: CreateSessionRequest) => Promise<ActiveSessionDraft>;
  removeHeartInSession: (sessionId: string, challengeId: string) => Promise<void>;
  completeLessonSession: (
    sessionId: string,
    nodeId: string | null,
    req: CompleteSessionRequest,
  ) => Promise<{ response: CompleteSessionResponse | null; queuedOffline: boolean }>;
  toggleSimulatedOffline: (next?: boolean) => Promise<void>;
  flushOfflineQueue: (forceDue?: boolean) => Promise<SyncFlushSummary>;
  ackNotifications: (ids: string[]) => Promise<void>;
  purchaseShopItem: (itemId: string, quantity?: number, recipientBotId?: string) => Promise<void>;
  activateMockPlan: (
    tier: Exclude<SubscriptionTier, 'free'>,
    billingCycle: BillingCycle,
    couponCode?: string,
  ) => Promise<void>;
  treatExperiment: (name: string, condition?: string, context?: string) => Promise<void>;
  recordAdShown: (adId: 'house_banner_acervo' | 'house_practice_promo' | 'house_immersive_trial') => Promise<void>;
  trackTelemetry: (eventType: string, attributes?: Record<string, unknown>) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const storageRef = useRef<LocalStorageAdapter | null>(null);
  const syncRef = useRef<SyncManager | null>(null);
  const telemetryRef = useRef<TelemetryService | null>(null);

  if (!storageRef.current) {
    storageRef.current = createStorageAdapter();
    syncRef.current = new SyncManager(storageRef.current);
    telemetryRef.current = new TelemetryService(storageRef.current);
  }

  const storage = storageRef.current;
  const syncManager = syncRef.current!;
  const telemetry = telemetryRef.current!;

  const [initialized, setInitialized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [heartsState, setHeartsState] = useState<HeartsState | null>(null);
  const [entitlements, setEntitlements] = useState<EntitlementState | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [streakData, setStreakData] = useState<StreakData | null>(null);
  const [xpSummaries7d, setXpSummaries7d] = useState<XpSummaryDay[]>([]);
  const [experiments, setExperiments] = useState<Record<string, ExperimentRecord>>({});
  const [achievements, setAchievements] = useState<UserAchievementState[]>([]);
  const [activeBoostExpiresAt, setActiveBoostExpiresAt] = useState<string | null>(null);
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [courses, setCourses] = useState<CourseSummary[]>([CEARA_PILOT_COURSE.course]);
  const [coursePath, setCoursePath] = useState<CoursePathResponse | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [lastSyncSummary, setLastSyncSummary] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [adCounters, setAdCounters] = useState<AdCounters>(DEFAULT_AD_COUNTERS);
  const [activeSessionDraft, setActiveSessionDraft] = useState<ActiveSessionDraft | null>(null);
  const [quickRefVisible, setQuickRefVisible] = useState(false);

  const palette = useMemo(() => getPalette(Boolean(user?.darkMode)), [user?.darkMode]);

  const applyHydration = useCallback(
    async (
      hydration: {
        user: UserProfile;
        heartsState: HeartsState;
        entitlements: EntitlementState;
        inventory: InventoryItem[];
        streakData: StreakData;
        xpSummaries7d: XpSummaryDay[];
        experiments: Record<string, ExperimentRecord>;
        achievements?: UserAchievementState[];
        activeBoostExpiresAt: string | null;
      },
    ) => {
      setUser(hydration.user);
      setHeartsState(hydration.heartsState);
      setEntitlements(hydration.entitlements);
      setInventory(hydration.inventory);
      setStreakData(hydration.streakData);
      setXpSummaries7d(hydration.xpSummaries7d);
      setExperiments(hydration.experiments);
      if (hydration.achievements) setAchievements(hydration.achievements);
      setActiveBoostExpiresAt(hydration.activeBoostExpiresAt);
      await storage.setKV(KV_USER_SNAPSHOT, hydration);
    },
    [storage],
  );

  const loadAuthenticatedState = useCallback(
    async (token: string, offline: boolean) => {
      try {
        const me = await apiClient.getMe(token, offline);
        await applyHydration(me);

        const [pathRes, notifRes] = await Promise.all([
          syncManager.prefetchCoursePath(token, me.user.currentCourseId, 8, offline),
          apiClient.getNotifications(token, offline).catch(() => null),
        ]);

        if (pathRes) setCoursePath(pathRes);
        if (notifRes) {
          setNotifications(notifRes.notifications);
          setUnreadCount(notifRes.unreadCount);
        }
        await telemetry.flush(token, {
          userOptOut: me.user.adsPersonalizedOptOut,
          simulatedOffline: offline,
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          await storage.removeKV(KV_TOKEN);
          setAuthToken(null);
          setUser(null);
          return;
        }
        const snap = await storage.getKV<{
          user: UserProfile;
          heartsState: HeartsState;
          entitlements: EntitlementState;
          inventory: InventoryItem[];
          streakData: StreakData;
          xpSummaries7d: XpSummaryDay[];
          experiments: Record<string, ExperimentRecord>;
          achievements?: UserAchievementState[];
          activeBoostExpiresAt: string | null;
        }>(KV_USER_SNAPSHOT);
        if (snap) {
          setUser(snap.user);
          setHeartsState(snap.heartsState);
          setEntitlements(snap.entitlements);
          setInventory(snap.inventory);
          setStreakData(snap.streakData);
          setXpSummaries7d(snap.xpSummaries7d);
          setExperiments(snap.experiments);
          if (snap.achievements) setAchievements(snap.achievements);
          setActiveBoostExpiresAt(snap.activeBoostExpiresAt);
          const cachedPath = await syncManager.getCachedCoursePath(snap.user.currentCourseId);
          if (cachedPath) setCoursePath(cachedPath);
        }
      }
      setPendingSyncCount(await syncManager.getPendingCount());
    },
    [applyHydration, storage, syncManager, telemetry],
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      await storage.init();
      const [savedToken, savedOffline, savedAdCounters] = await Promise.all([
        storage.getKV<string>(KV_TOKEN),
        storage.getKV<boolean>(KV_OFFLINE_SIM),
        storage.getKV<AdCounters>(KV_AD_COUNTERS),
      ]);

      const offlineFlag = Boolean(savedOffline);
      if (!mounted) return;
      setSimulatedOffline(offlineFlag);
      if (savedAdCounters) setAdCounters(savedAdCounters);
      setPendingSyncCount(await syncManager.getPendingCount());

      if (!offlineFlag) {
        const [cfg, courseRes] = await Promise.all([
          apiClient.getConfig(false).catch(() => null),
          apiClient.getCourses(undefined, false).catch(() => null),
        ]);
        if (!mounted) return;
        if (cfg) setConfig(cfg);
        if (courseRes?.courses?.length) setCourses(courseRes.courses);
      }

      if (savedToken) {
        setAuthToken(savedToken);
        await loadAuthenticatedState(savedToken, offlineFlag);
      }
      if (mounted) setInitialized(true);
    })();
    return () => {
      mounted = false;
    };
  }, [loadAuthenticatedState, storage, syncManager]);

  // Live 1-second heart regeneration countdown tick
  useEffect(() => {
    if (!heartsState || heartsState.unlimitedHeartsAvailable || heartsState.hearts >= heartsState.maxHearts) {
      return;
    }
    const timer = setInterval(() => {
      setHeartsState((prev) => {
        if (!prev || prev.unlimitedHeartsAvailable || prev.hearts >= prev.maxHearts) return prev;
        const regen = computeHeartsRegen({
          hearts: prev.hearts,
          maxHearts: prev.maxHearts,
          nextHeartRefillAt: prev.nextHeartRefillAt,
          nowMs: Date.now(),
          secondsPerHeartSegment: prev.secondsPerHeartSegment,
        });
        return {
          ...prev,
          hearts: regen.hearts,
          nextHeartRefillAt: regen.nextHeartRefillAt,
          secondsUntilNextHeartSegment: regen.secondsUntilNextHeartSegment,
        };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [heartsState?.hearts, heartsState?.maxHearts, heartsState?.nextHeartRefillAt, heartsState?.unlimitedHeartsAvailable]);

  const refreshAll = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    try {
      const [cfg, courseRes] = await Promise.all([
        apiClient.getConfig(simulatedOffline).catch(() => null),
        apiClient.getCourses(undefined, simulatedOffline).catch(() => null),
      ]);
      if (cfg) setConfig(cfg);
      if (courseRes?.courses?.length) setCourses(courseRes.courses);
      await loadAuthenticatedState(authToken, simulatedOffline);
    } finally {
      setLoading(false);
    }
  }, [authToken, loadAuthenticatedState, simulatedOffline]);

  const refreshPath = useCallback(
    async (courseId?: string) => {
      if (!authToken) return;
      const cid = courseId ?? user?.currentCourseId ?? CEARA_PILOT_COURSE.course.id;
      const prefetchLimit = Number(config?.featureFlags?.offline_prefetch_limit ?? 8) || 8;
      const data = await syncManager.prefetchCoursePath(authToken, cid, prefetchLimit, simulatedOffline);
      if (data) setCoursePath(data);
    },
    [authToken, config?.featureFlags?.offline_prefetch_limit, simulatedOffline, syncManager, user?.currentCourseId],
  );

  const startTrial = useCallback(
    async (req: TrialAuthRequest) => {
      setLoading(true);
      try {
        const res = await apiClient.startTrial(req, simulatedOffline);
        await storage.setKV(KV_TOKEN, res.token);
        setAuthToken(res.token);
        await loadAuthenticatedState(res.token, simulatedOffline);
        await telemetry.track('onboarding_trial_started', {
          stagePreference: req.stagePreference,
          xpGoal: req.xpGoal,
        });
      } finally {
        setLoading(false);
      }
    },
    [loadAuthenticatedState, simulatedOffline, storage, telemetry],
  );

  const register = useCallback(
    async (req: RegisterAuthRequest) => {
      setLoading(true);
      try {
        const res = await apiClient.register(req, simulatedOffline, authToken);
        await storage.setKV(KV_TOKEN, res.token);
        setAuthToken(res.token);
        await loadAuthenticatedState(res.token, simulatedOffline);
      } finally {
        setLoading(false);
      }
    },
    [authToken, loadAuthenticatedState, simulatedOffline, storage],
  );

  const login = useCallback(
    async (req: LoginAuthRequest) => {
      setLoading(true);
      try {
        const res = await apiClient.login(req, simulatedOffline);
        await storage.setKV(KV_TOKEN, res.token);
        setAuthToken(res.token);
        await loadAuthenticatedState(res.token, simulatedOffline);
      } finally {
        setLoading(false);
      }
    },
    [loadAuthenticatedState, simulatedOffline, storage],
  );

  const logout = useCallback(async () => {
    if (authToken && !simulatedOffline) {
      await apiClient.logout(authToken, false).catch(() => undefined);
    }
    await storage.clearAll();
    setAuthToken(null);
    setUser(null);
    setHeartsState(null);
    setEntitlements(null);
    setInventory([]);
    setStreakData(null);
    setXpSummaries7d([]);
    setCoursePath(null);
    setNotifications([]);
    setUnreadCount(0);
    setPendingSyncCount(0);
    setSimulatedOffline(false);
  }, [authToken, simulatedOffline, storage]);

  const updateProfile = useCallback(
    async (patch: PatchUserRequest) => {
      if (!authToken) return;
      const res = await apiClient.patchMe(authToken, patch, simulatedOffline);
      setUser(res.user);
      setHeartsState(res.heartsState);
      if (patch.stagePreference) {
        await refreshPath(res.user.currentCourseId);
      }
    },
    [authToken, refreshPath, simulatedOffline],
  );

  const startLessonSession = useCallback(
    async (req: CreateSessionRequest): Promise<ActiveSessionDraft> => {
      if (!authToken) {
        throw new Error('Sessão de usuário não iniciada.');
      }
      try {
        const res = await apiClient.createSession(authToken, req, simulatedOffline);
        const draft: ActiveSessionDraft = { session: res.session, offlineMode: false };
        setActiveSessionDraft(draft);
        return draft;
      } catch (err) {
        const isOfflineErr =
          simulatedOffline || (err instanceof ApiError && err.isNetworkError);
        if (isOfflineErr && req.nodeId) {
          const cached = coursePath ?? (await syncManager.getCachedCoursePath(req.courseId));
          const prefetched = cached?.prefetchedSessions.find((p) => p.nodeId === req.nodeId);
          if (prefetched) {
            const unlimited =
              Boolean(entitlements?.hasPlus && !user?.unlimitedHeartsShieldOff) ||
              Boolean(user?.schoolsMode);
            const draft: ActiveSessionDraft = {
              offlineMode: true,
              session: {
                id: `offline_sess_${generateUuid()}`,
                courseId: req.courseId,
                nodeId: req.nodeId,
                sessionType: req.sessionType,
                heartsType: unlimited ? 'unlimitedHearts' : 'userHearts',
                heartsLeft: unlimited ? 5 : (heartsState?.hearts ?? user?.hearts ?? 5),
                xpPromised: 10,
                challenges: prefetched.challenges,
              },
            };
            setActiveSessionDraft(draft);
            return draft;
          }
        }
        throw err;
      }
    },
    [authToken, coursePath, entitlements?.hasPlus, heartsState?.hearts, simulatedOffline, syncManager, user?.hearts, user?.schoolsMode, user?.unlimitedHeartsShieldOff],
  );

  const removeHeartInSession = useCallback(
    async (sessionId: string, challengeId: string) => {
      if (!authToken) return;
      const payload = { sessionId, challengeId, timestamp: new Date().toISOString() };
      const idempotencyKey = generateUuid();
      try {
        const nextHearts = await apiClient.removeHeart(
          authToken,
          payload,
          idempotencyKey,
          simulatedOffline,
        );
        setHeartsState((prev) =>
          prev
            ? {
                ...prev,
                hearts: nextHearts.hearts,
                maxHearts: nextHearts.maxHearts,
                nextHeartRefillAt: nextHearts.nextHeartRefillAt,
                secondsPerHeartSegment: nextHearts.secondsPerHeartSegment,
              }
            : nextHearts,
        );
        setUser((prev) =>
          prev
            ? {
                ...prev,
                hearts: nextHearts.hearts,
                nextHeartRefillAt: nextHearts.nextHeartRefillAt,
              }
            : prev,
        );
      } catch (err) {
        if (simulatedOffline || (err instanceof ApiError && err.retryable)) {
          await syncManager.enqueue('remove-heart', payload, idempotencyKey, err instanceof Error ? err.message : undefined);
          setPendingSyncCount(await syncManager.getPendingCount());
          setHeartsState((prev) =>
            prev ? { ...prev, hearts: Math.max(0, prev.hearts - 1) } : prev,
          );
        }
      }
    },
    [authToken, simulatedOffline, syncManager],
  );

  const completeLessonSession = useCallback(
    async (
      sessionId: string,
      nodeId: string | null,
      req: CompleteSessionRequest,
    ): Promise<{ response: CompleteSessionResponse | null; queuedOffline: boolean }> => {
      if (!authToken) {
        throw new Error('Sessão de usuário não iniciada.');
      }
      const idempotencyKey = generateUuid();
      try {
        const res = await apiClient.completeSession(
          authToken,
          sessionId,
          req,
          idempotencyKey,
          simulatedOffline,
        );
        await loadAuthenticatedState(authToken, simulatedOffline);
        return { response: res, queuedOffline: false };
      } catch (err) {
        if (simulatedOffline || (err instanceof ApiError && err.retryable)) {
          await syncManager.enqueue(
            'session',
            { sessionId, ...req },
            idempotencyKey,
            err instanceof Error ? err.message : undefined,
          );
          const optimisticPath = await syncManager.applyOptimisticNodeCompletion(
            user?.currentCourseId ?? CEARA_PILOT_COURSE.course.id,
            nodeId,
          );
          if (optimisticPath) setCoursePath(optimisticPath);
          setPendingSyncCount(await syncManager.getPendingCount());
          setStatusBanner(
            'Lição salva na fila offline local. Ela será sincronizada automaticamente ao reconectar.',
          );
          return { response: null, queuedOffline: true };
        }
        throw err;
      }
    },
    [authToken, loadAuthenticatedState, simulatedOffline, syncManager, user?.currentCourseId],
  );

  const flushOfflineQueue = useCallback(
    async (forceDue = false): Promise<SyncFlushSummary> => {
      if (!authToken) {
        return { flushedCount: 0, remainingCount: 0, reconciledUser: null, errors: [] };
      }
      const summary = await syncManager.flushQueue(authToken, simulatedOffline, forceDue);
      setPendingSyncCount(summary.remainingCount);
      if (summary.flushedCount > 0) {
        setLastSyncSummary(`${summary.flushedCount} operação(ões) sincronizada(s) com sucesso.`);
        await loadAuthenticatedState(authToken, simulatedOffline);
      }
      return summary;
    },
    [authToken, loadAuthenticatedState, simulatedOffline, syncManager],
  );

  const toggleSimulatedOffline = useCallback(
    async (next?: boolean) => {
      const target = next ?? !simulatedOffline;
      setSimulatedOffline(target);
      await storage.setKV(KV_OFFLINE_SIM, target);
      if (!target && authToken) {
        await flushOfflineQueue(true);
        await loadAuthenticatedState(authToken, false);
      }
    },
    [authToken, flushOfflineQueue, loadAuthenticatedState, simulatedOffline, storage],
  );

  const ackNotifications = useCallback(
    async (ids: string[]) => {
      if (!authToken || ids.length === 0) return;
      await apiClient.ackNotifications(authToken, ids, simulatedOffline);
      setNotifications((prev) =>
        prev.map((n) => (ids.includes(n.id) ? { ...n, acknowledged: true } : n)),
      );
      setUnreadCount((prev) => Math.max(0, prev - ids.length));
    },
    [authToken, simulatedOffline],
  );

  const purchaseShopItem = useCallback(
    async (itemId: string, quantity = 1, recipientBotId?: string) => {
      if (!authToken) return;
      const payload = { itemId, quantity, recipientBotId };
      const key = generateUuid();
      try {
        const res = await apiClient.purchaseShopItem(authToken, payload, key, simulatedOffline);
        setUser((prev) => (prev ? { ...prev, gemsSmt: res.gemsSmt } : prev));
        setInventory(res.inventory);
        setHeartsState(res.heartsState);
        setStreakData(res.streakData);
      } catch (err) {
        if (simulatedOffline || (err instanceof ApiError && err.retryable)) {
          await syncManager.enqueue('reward', payload, key, err instanceof Error ? err.message : undefined);
          setPendingSyncCount(await syncManager.getPendingCount());
          setStatusBanner('Compra registrada na fila offline e será aplicada ao reconectar.');
          return;
        }
        throw err;
      }
    },
    [authToken, simulatedOffline, syncManager],
  );

  const activateMockPlan = useCallback(
    async (
      tier: Exclude<SubscriptionTier, 'free'>,
      billingCycle: BillingCycle,
      couponCode?: string,
    ) => {
      if (!authToken) return;
      const res = await apiClient.mockCheckout(
        authToken,
        { tier, billingCycle, couponCode },
        generateUuid(),
        simulatedOffline,
      );
      setEntitlements(res.entitlements);
      setHeartsState(res.heartsState);
      await loadAuthenticatedState(authToken, simulatedOffline);
    },
    [authToken, loadAuthenticatedState, simulatedOffline],
  );

  const treatExperiment = useCallback(
    async (name: string, condition?: string, context?: string) => {
      if (!authToken) return;
      const payload = { condition, context };
      const key = generateUuid();
      try {
        const res = await apiClient.treatExperiment(authToken, name, payload, key, simulatedOffline);
        setExperiments((prev) => ({ ...prev, [name]: res.experiment }));
      } catch (err) {
        if (simulatedOffline || (err instanceof ApiError && err.retryable)) {
          await syncManager.enqueue('experiment-treatment', { name, ...payload }, key);
          setPendingSyncCount(await syncManager.getPendingCount());
        } else {
          throw err;
        }
      }
    },
    [authToken, simulatedOffline, syncManager],
  );

  const recordAdShown = useCallback(
    async (adId: 'house_banner_acervo' | 'house_practice_promo' | 'house_immersive_trial') => {
      const nowMs = Date.now();
      const next: AdCounters = {
        ...adCounters,
        bannerShowCount:
          adId === 'house_banner_acervo' ? adCounters.bannerShowCount + 1 : adCounters.bannerShowCount,
        bannerLastShowMs: adId === 'house_banner_acervo' ? nowMs : adCounters.bannerLastShowMs,
        practicePromoShowCount:
          adId === 'house_practice_promo'
            ? adCounters.practicePromoShowCount + 1
            : adCounters.practicePromoShowCount,
        practicePromoLastShowMs:
          adId === 'house_practice_promo' ? nowMs : adCounters.practicePromoLastShowMs,
      };
      setAdCounters(next);
      await storage.setKV(KV_AD_COUNTERS, next);
    },
    [adCounters, storage],
  );

  const trackTelemetry = useCallback(
    async (eventType: string, attributes?: Record<string, unknown>) => {
      await telemetry.track(eventType, attributes, {
        userOptOut: user?.adsPersonalizedOptOut,
      });
    },
    [telemetry, user?.adsPersonalizedOptOut],
  );

  const jumpToUnit = useCallback(
    async (unitIndex: number): Promise<JumpUnitResponse> => {
      if (!authToken || !user) throw new Error('Sessão não autenticada.');
      const res = await apiClient.jumpToUnit(
        authToken,
        user.currentCourseId || CEARA_PILOT_COURSE.course.id,
        unitIndex,
        simulatedOffline,
      );
      await loadAuthenticatedState(authToken, simulatedOffline);
      return res;
    },
    [authToken, loadAuthenticatedState, simulatedOffline, user],
  );

  const exportUserData = useCallback(async (): Promise<UserDataExportResponse> => {
    if (!authToken) throw new Error('Sessão não autenticada.');
    return apiClient.exportUserData(authToken, simulatedOffline);
  }, [authToken, simulatedOffline]);

  const deleteAccount = useCallback(async (): Promise<void> => {
    if (!authToken) return;
    await apiClient.deleteAccount(authToken, simulatedOffline);
    await storage.removeKV(KV_TOKEN);
    await storage.removeKV(KV_USER_SNAPSHOT);
    setAuthToken(null);
    setUser(null);
    setCoursePath(null);
    setActiveSessionDraft(null);
  }, [authToken, simulatedOffline, storage]);

  const getResearchOverview = useCallback(async () => {
    if (!authToken) throw new Error('Sessão não autenticada.');
    return apiClient.getResearchOverview(authToken, simulatedOffline);
  }, [authToken, simulatedOffline]);

  const completeResearchFoundation = useCallback(
    async (moduleId: string, selectedOptionId: string, voiceMode?: JandaiaVoiceMode) => {
      if (!authToken) throw new Error('Sessão não autenticada.');
      const res = await apiClient.completeResearchFoundation(
        authToken,
        moduleId,
        selectedOptionId,
        voiceMode ?? user?.jandaiaVoiceMode ?? 'escolar',
        simulatedOffline,
      );
      if (res.xpAwarded > 0) {
        await loadAuthenticatedState(authToken, simulatedOffline);
      }
      return res;
    },
    [authToken, loadAuthenticatedState, simulatedOffline, user?.jandaiaVoiceMode],
  );

  const getResearchDossier = useCallback(
    async (dossierId: string) => {
      if (!authToken) throw new Error('Sessão não autenticada.');
      return apiClient.getResearchDossier(authToken, dossierId, simulatedOffline);
    },
    [authToken, simulatedOffline],
  );

  const submitResearchDossier = useCallback(
    async (dossierId: string, body: DossierSubmissionRequest) => {
      if (!authToken) throw new Error('Sessão não autenticada.');
      const res = await apiClient.submitResearchDossier(authToken, dossierId, body, simulatedOffline);
      if (res.xpAwarded > 0 || res.smtAwarded > 0) {
        await loadAuthenticatedState(authToken, simulatedOffline);
      }
      return res;
    },
    [authToken, loadAuthenticatedState, simulatedOffline],
  );

  const getDailyArchive = useCallback(async () => {
    if (!authToken) throw new Error('Sessão não autenticada.');
    return apiClient.getDailyArchive(authToken, simulatedOffline);
  }, [authToken, simulatedOffline]);

  const answerDailyArchive = useCallback(
    async (selectedOptionId: string) => {
      if (!authToken) throw new Error('Sessão não autenticada.');
      const res = await apiClient.answerDailyArchive(authToken, selectedOptionId, simulatedOffline);
      if (res.xpAwarded > 0) {
        await loadAuthenticatedState(authToken, simulatedOffline);
      }
      return res;
    },
    [authToken, loadAuthenticatedState, simulatedOffline],
  );

  const value: AppContextValue = {
    initialized,
    loading,
    authToken,
    user,
    heartsState,
    entitlements,
    inventory,
    streakData,
    xpSummaries7d,
    experiments,
    achievements,
    activeBoostExpiresAt,
    config,
    courses,
    coursePath,
    notifications,
    unreadCount,
    simulatedOffline,
    pendingSyncCount,
    lastSyncSummary,
    statusBanner,
    adCounters,
    activeSessionDraft,
    quickRefVisible,
    palette,
    clearStatusBanner: () => setStatusBanner(null),
    setActiveSessionDraft,
    setQuickRefVisible,
    jumpToUnit,
    exportUserData,
    deleteAccount,
    getResearchOverview,
    completeResearchFoundation,
    getResearchDossier,
    submitResearchDossier,
    getDailyArchive,
    answerDailyArchive,
    startTrial,
    register,
    login,
    logout,
    refreshAll,
    refreshPath,
    updateProfile,
    startLessonSession,
    removeHeartInSession,
    completeLessonSession,
    toggleSimulatedOffline,
    flushOfflineQueue,
    ackNotifications,
    purchaseShopItem,
    activateMockPlan,
    treatExperiment,
    recordAdShown,
    trackTelemetry,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppStore deve ser usado dentro de AppProvider.');
  }
  return ctx;
}

export const STAGE_OPTIONS: Array<{ id: StageId; label: string; summary: string }> = [
  { id: 'EF2_6', label: '6º ano (EF II)', summary: 'Glossário ampliado e fundamentos históricos' },
  { id: 'EF2_7', label: '7º ano (EF II)', summary: 'Brasil Colonial, povos originários e sertões' },
  { id: 'EF2_8', label: '8º ano (EF II)', summary: 'Independências, Império e abolicionismo' },
  { id: 'EF2_9', label: '9º ano (EF II)', summary: 'República, direitos humanos e memória' },
  { id: 'EM_1_3', label: 'Ensino Médio (1ª–3ª)', summary: 'Análise crítica integral e historiografia' },
];

export const ECONOMY_HINTS = {
  maxHearts: ECONOMY_CONSTANTS.MAX_HEARTS,
  secondsPerHeart: ECONOMY_CONSTANTS.SECONDS_PER_HEART_SEGMENT,
};
