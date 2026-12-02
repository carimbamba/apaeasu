import * as SQLite from 'expo-sqlite';
import type { CoursePathResponse } from '@ape-acu/shared';
import type { LocalStorageAdapter, QueuedSyncOperation } from './types';

export type { LocalStorageAdapter, QueuedSyncOperation } from './types';

/**
 * Native storage adapter using expo-sqlite with safe in-memory fallback.
 */
export function createStorageAdapter(): LocalStorageAdapter {
  let db: SQLite.SQLiteDatabase | null = null;
  let initPromise: Promise<void> | null = null;
  const memKv = new Map<string, string>();
  const memPaths = new Map<string, CoursePathResponse>();
  const memQueue = new Map<string, QueuedSyncOperation>();

  const ensureDb = async (): Promise<SQLite.SQLiteDatabase | null> => {
    if (db) return db;
    if (!initPromise) {
      initPromise = (async () => {
        try {
          const opened = await SQLite.openDatabaseAsync('ape_acu_offline.db');
          await opened.execAsync(`
            CREATE TABLE IF NOT EXISTS kv_store (
              key TEXT PRIMARY KEY NOT NULL,
              value_json TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS prefetched_paths (
              course_id TEXT PRIMARY KEY NOT NULL,
              payload_json TEXT NOT NULL,
              updated_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS submittable_requests (
              idempotency_key TEXT PRIMARY KEY NOT NULL,
              type TEXT NOT NULL,
              payload_json TEXT NOT NULL,
              attempts INTEGER NOT NULL DEFAULT 0,
              next_retry_at_ms INTEGER NOT NULL,
              created_at_ms INTEGER NOT NULL,
              last_error TEXT
            );
          `);
          db = opened;
        } catch {
          db = null;
        }
      })();
    }
    await initPromise;
    return db;
  };

  return {
    async init() {
      await ensureDb();
    },

    async getKV<T = unknown>(key: string): Promise<T | null> {
      const database = await ensureDb();
      if (database) {
        const row = await database.getFirstAsync<{ value_json: string }>(
          'SELECT value_json FROM kv_store WHERE key = ?',
          key,
        );
        if (!row) return null;
        try {
          return JSON.parse(row.value_json) as T;
        } catch {
          return null;
        }
      }
      const raw = memKv.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    },

    async setKV<T = unknown>(key: string, value: T): Promise<void> {
      const serialized = JSON.stringify(value);
      memKv.set(key, serialized);
      const database = await ensureDb();
      if (database) {
        await database.runAsync(
          'INSERT INTO kv_store (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json',
          key,
          serialized,
        );
      }
    },

    async removeKV(key: string): Promise<void> {
      memKv.delete(key);
      const database = await ensureDb();
      if (database) {
        await database.runAsync('DELETE FROM kv_store WHERE key = ?', key);
      }
    },

    async getPrefetchedPath(courseId: string): Promise<CoursePathResponse | null> {
      const database = await ensureDb();
      if (database) {
        const row = await database.getFirstAsync<{ payload_json: string }>(
          'SELECT payload_json FROM prefetched_paths WHERE course_id = ?',
          courseId,
        );
        if (row) {
          try {
            return JSON.parse(row.payload_json) as CoursePathResponse;
          } catch {
            return null;
          }
        }
      }
      return memPaths.get(courseId) ?? null;
    },

    async savePrefetchedPath(courseId: string, data: CoursePathResponse): Promise<void> {
      memPaths.set(courseId, data);
      const database = await ensureDb();
      if (database) {
        await database.runAsync(
          'INSERT INTO prefetched_paths (course_id, payload_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(course_id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at',
          courseId,
          JSON.stringify(data),
          Date.now(),
        );
      }
    },

    async getQueue(): Promise<QueuedSyncOperation[]> {
      const database = await ensureDb();
      if (database) {
        const rows = await database.getAllAsync<{
          idempotency_key: string;
          type: QueuedSyncOperation['type'];
          payload_json: string;
          attempts: number;
          next_retry_at_ms: number;
          created_at_ms: number;
          last_error: string | null;
        }>('SELECT * FROM submittable_requests ORDER BY created_at_ms ASC');
        return rows.map((r) => ({
          idempotencyKey: r.idempotency_key,
          type: r.type,
          payload: JSON.parse(r.payload_json) as Record<string, unknown>,
          attempts: r.attempts,
          nextRetryAtMs: r.next_retry_at_ms,
          createdAtMs: r.created_at_ms,
          lastError: r.last_error ?? undefined,
        }));
      }
      return Array.from(memQueue.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
    },

    async enqueueOperation(op: QueuedSyncOperation): Promise<void> {
      memQueue.set(op.idempotencyKey, op);
      const database = await ensureDb();
      if (database) {
        await database.runAsync(
          `INSERT INTO submittable_requests (idempotency_key, type, payload_json, attempts, next_retry_at_ms, created_at_ms, last_error)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(idempotency_key) DO UPDATE SET
             attempts = excluded.attempts,
             next_retry_at_ms = excluded.next_retry_at_ms,
             last_error = excluded.last_error`,
          op.idempotencyKey,
          op.type,
          JSON.stringify(op.payload),
          op.attempts,
          op.nextRetryAtMs,
          op.createdAtMs,
          op.lastError ?? null,
        );
      }
    },

    async updateQueuedOperation(op: QueuedSyncOperation): Promise<void> {
      await this.enqueueOperation(op);
    },

    async removeQueuedOperation(idempotencyKey: string): Promise<void> {
      memQueue.delete(idempotencyKey);
      const database = await ensureDb();
      if (database) {
        await database.runAsync(
          'DELETE FROM submittable_requests WHERE idempotency_key = ?',
          idempotencyKey,
        );
      }
    },

    async clearAll(): Promise<void> {
      memKv.clear();
      memPaths.clear();
      memQueue.clear();
      const database = await ensureDb();
      if (database) {
        await database.execAsync(`
          DELETE FROM kv_store;
          DELETE FROM prefetched_paths;
          DELETE FROM submittable_requests;
        `);
      }
    },
  };
}
