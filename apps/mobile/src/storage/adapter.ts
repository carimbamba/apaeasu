import type { CoursePathResponse } from '@ape-acu/shared';
import type { LocalStorageAdapter, QueuedSyncOperation } from './types';

export type { LocalStorageAdapter, QueuedSyncOperation } from './types';

/**
 * Fallback in-memory storage adapter (also acts as base module for TypeScript resolution;
 * Metro resolves adapter.web.ts on Web and adapter.native.ts on iOS/Android).
 */
export function createStorageAdapter(): LocalStorageAdapter {
  const kv = new Map<string, string>();
  const paths = new Map<string, CoursePathResponse>();
  const queue = new Map<string, QueuedSyncOperation>();

  return {
    async init() {
      // No-op in memory
    },
    async getKV<T = unknown>(key: string): Promise<T | null> {
      const raw = kv.get(key);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    },
    async setKV<T = unknown>(key: string, value: T): Promise<void> {
      kv.set(key, JSON.stringify(value));
    },
    async removeKV(key: string): Promise<void> {
      kv.delete(key);
    },
    async getPrefetchedPath(courseId: string): Promise<CoursePathResponse | null> {
      return paths.get(courseId) ?? null;
    },
    async savePrefetchedPath(courseId: string, data: CoursePathResponse): Promise<void> {
      paths.set(courseId, data);
    },
    async getQueue(): Promise<QueuedSyncOperation[]> {
      return Array.from(queue.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
    },
    async enqueueOperation(op: QueuedSyncOperation): Promise<void> {
      queue.set(op.idempotencyKey, op);
    },
    async updateQueuedOperation(op: QueuedSyncOperation): Promise<void> {
      queue.set(op.idempotencyKey, op);
    },
    async removeQueuedOperation(idempotencyKey: string): Promise<void> {
      queue.delete(idempotencyKey);
    },
    async clearAll(): Promise<void> {
      kv.clear();
      paths.clear();
      queue.clear();
    },
  };
}
