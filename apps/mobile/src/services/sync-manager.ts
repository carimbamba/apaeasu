import type {
  CoursePathResponse,
  SyncOperationType,
  UserProfile,
} from '@ape-acu/shared';
import type { LocalStorageAdapter, QueuedSyncOperation } from '../storage/adapter';
import { ApiError, apiClient, computeBackoffDelayMs, generateUuid } from './api-client';

export interface SyncFlushSummary {
  flushedCount: number;
  remainingCount: number;
  reconciledUser: UserProfile | null;
  errors: string[];
}

export class SyncManager {
  private storage: LocalStorageAdapter;
  private flushing = false;

  constructor(storage: LocalStorageAdapter) {
    this.storage = storage;
  }

  async enqueue(
    type: SyncOperationType,
    payload: Record<string, unknown>,
    idempotencyKey: string = generateUuid(),
    lastError?: string,
  ): Promise<QueuedSyncOperation> {
    const nowMs = Date.now();
    const op: QueuedSyncOperation = {
      idempotencyKey,
      type,
      payload,
      attempts: 0,
      nextRetryAtMs: nowMs,
      createdAtMs: nowMs,
      lastError,
    };
    await this.storage.enqueueOperation(op);
    return op;
  }

  async getPendingCount(): Promise<number> {
    const queue = await this.storage.getQueue();
    return queue.length;
  }

  async getPendingQueue(): Promise<QueuedSyncOperation[]> {
    return this.storage.getQueue();
  }

  /**
   * Prefetches course path with up to 8 levels ahead and caches locally for Modo Sertão Offline.
   */
  async prefetchCoursePath(
    token: string,
    courseId: string,
    prefetchAhead = 8,
    simulatedOffline = false,
  ): Promise<CoursePathResponse | null> {
    try {
      const pathData = await apiClient.getCoursePath(
        token,
        courseId,
        Math.max(1, Math.min(8, prefetchAhead)),
        simulatedOffline,
      );
      await this.storage.savePrefetchedPath(courseId, pathData);
      return pathData;
    } catch {
      return this.storage.getPrefetchedPath(courseId);
    }
  }

  async getCachedCoursePath(courseId: string): Promise<CoursePathResponse | null> {
    return this.storage.getPrefetchedPath(courseId);
  }

  /**
   * Optimistically updates the cached path after completing an offline session.
   */
  async applyOptimisticNodeCompletion(courseId: string, nodeId: string | null): Promise<CoursePathResponse | null> {
    if (!nodeId) return this.storage.getPrefetchedPath(courseId);
    const cached = await this.storage.getPrefetchedPath(courseId);
    if (!cached) return null;

    const nodes = cached.nodes.map((n) => ({ ...n }));
    const idx = nodes.findIndex((n) => n.id === nodeId);
    if (idx !== -1) {
      const current = nodes[idx]!;
      const nextFinished = current.finishedSessions + 1;
      const done = nextFinished >= current.totalSessions || current.nodeType === 'chest' || current.nodeType === 'unit_review';
      current.finishedSessions = nextFinished;
      current.state = current.state === 'legendary' ? 'legendary' : done ? 'passed' : 'active';
      current.crowns = done ? Math.max(current.crowns, 1) : current.crowns;
      current.strength = Math.min(1, Number((nextFinished / Math.max(1, current.totalSessions)).toFixed(2)));
      current.lastPracticedAt = new Date().toISOString();

      if (done && idx + 1 < nodes.length) {
        const nextNode = nodes[idx + 1]!;
        if (nextNode.state === 'locked') {
          nextNode.state = nextNode.nodeType === 'unit_test' ? 'unit_test' : 'active';
        }
      }
    }

    const updated: CoursePathResponse = { ...cached, nodes };
    await this.storage.savePrefetchedPath(courseId, updated);
    return updated;
  }

  /**
   * Drains due operations from `submittable_requests` via POST /api/v1/sync/batch.
   */
  async flushQueue(
    token: string,
    simulatedOffline = false,
    forceDue = false,
  ): Promise<SyncFlushSummary> {
    if (simulatedOffline || this.flushing) {
      const q = await this.storage.getQueue();
      return { flushedCount: 0, remainingCount: q.length, reconciledUser: null, errors: [] };
    }

    this.flushing = true;
    try {
      const queue = await this.storage.getQueue();
      if (queue.length === 0) {
        return { flushedCount: 0, remainingCount: 0, reconciledUser: null, errors: [] };
      }

      const nowMs = Date.now();
      const dueOps = forceDue ? queue : queue.filter((op) => op.nextRetryAtMs <= nowMs);
      if (dueOps.length === 0) {
        return { flushedCount: 0, remainingCount: queue.length, reconciledUser: null, errors: [] };
      }

      const response = await apiClient.syncBatch(
        token,
        {
          operations: dueOps.map((op) => ({
            idempotencyKey: op.idempotencyKey,
            type: op.type,
            payload: op.payload,
          })),
        },
        false,
      );

      let flushedCount = 0;
      const errors: string[] = [];

      for (const res of response.results) {
        const op = dueOps.find((d) => d.idempotencyKey === res.idempotencyKey);
        if (!op) continue;

        if ((res.status >= 200 && res.status < 300) || res.status === 409) {
          await this.storage.removeQueuedOperation(op.idempotencyKey);
          flushedCount += 1;
        } else if (res.status >= 400 && res.status < 500) {
          // Definitive 4xx error (do not loop forever)
          await this.storage.removeQueuedOperation(op.idempotencyKey);
          const msg =
            typeof res.body === 'object' && res.body !== null && 'message' in res.body
              ? String((res.body as { message: unknown }).message)
              : `Erro definitivo (${res.status})`;
          errors.push(msg);
        } else {
          const nextAttempts = op.attempts + 1;
          await this.storage.updateQueuedOperation({
            ...op,
            attempts: nextAttempts,
            nextRetryAtMs: Date.now() + computeBackoffDelayMs(nextAttempts),
            lastError: `HTTP ${res.status}`,
          });
        }
      }

      const remaining = await this.storage.getQueue();
      return {
        flushedCount,
        remainingCount: remaining.length,
        reconciledUser: response.reconciledUser,
        errors,
      };
    } catch (err) {
      const queue = await this.storage.getQueue();
      const msg = err instanceof ApiError ? err.message : 'Falha de rede na sincronização.';
      for (const op of queue) {
        const nextAttempts = op.attempts + 1;
        await this.storage.updateQueuedOperation({
          ...op,
          attempts: nextAttempts,
          nextRetryAtMs: Date.now() + computeBackoffDelayMs(nextAttempts),
          lastError: msg,
        });
      }
      return {
        flushedCount: 0,
        remainingCount: queue.length,
        reconciledUser: null,
        errors: [msg],
      };
    } finally {
      this.flushing = false;
    }
  }
}
