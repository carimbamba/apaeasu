import type { CoursePathResponse, SyncOperation } from '@ape-acu/shared';

export interface QueuedSyncOperation extends SyncOperation {
  attempts: number;
  nextRetryAtMs: number;
  createdAtMs: number;
  lastError?: string;
}

export interface LocalStorageAdapter {
  init(): Promise<void>;
  getKV<T = unknown>(key: string): Promise<T | null>;
  setKV<T = unknown>(key: string, value: T): Promise<void>;
  removeKV(key: string): Promise<void>;
  getPrefetchedPath(courseId: string): Promise<CoursePathResponse | null>;
  savePrefetchedPath(courseId: string, data: CoursePathResponse): Promise<void>;
  getQueue(): Promise<QueuedSyncOperation[]>;
  enqueueOperation(op: QueuedSyncOperation): Promise<void>;
  updateQueuedOperation(op: QueuedSyncOperation): Promise<void>;
  removeQueuedOperation(idempotencyKey: string): Promise<void>;
  clearAll(): Promise<void>;
}
