import type { CoursePathResponse } from '@ape-acu/shared';
import type { LocalStorageAdapter, QueuedSyncOperation } from './types';

export type { LocalStorageAdapter, QueuedSyncOperation } from './types';

const IDB_NAME = 'ape_acu_offline';
const IDB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_PATHS = 'prefetched_paths';
const STORE_QUEUE = 'submittable_requests';
const LS_PREFIX = 'ape_acu:';

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function hasLocalStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
      if (!db.objectStoreNames.contains(STORE_PATHS)) {
        db.createObjectStore(STORE_PATHS);
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'idempotencyKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Falha ao abrir IndexedDB.'));
  });
}

/**
 * Web storage adapter backed by IndexedDB (`ape_acu_offline`) with localStorage and memory fallback.
 */
export function createStorageAdapter(): LocalStorageAdapter {
  let dbPromise: Promise<IDBDatabase> | null = null;
  const memKv = new Map<string, string>();
  const memPaths = new Map<string, CoursePathResponse>();
  const memQueue = new Map<string, QueuedSyncOperation>();

  const getDb = async (): Promise<IDBDatabase | null> => {
    if (!hasIndexedDb()) return null;
    if (!dbPromise) {
      dbPromise = openOfflineDb().catch(() => {
        dbPromise = null;
        throw new Error('IndexedDB indisponível');
      });
    }
    try {
      return await dbPromise;
    } catch {
      return null;
    }
  };

  const withStore = async <T>(
    storeName: string,
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T | null> => {
    const db = await getDb();
    if (!db) return null;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = fn(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Erro IndexedDB'));
    });
  };

  const readFallback = (key: string): string | null => {
    if (hasLocalStorage()) {
      const val = localStorage.getItem(LS_PREFIX + key);
      if (val !== null) return val;
    }
    return memKv.get(key) ?? null;
  };

  const writeFallback = (key: string, val: string): void => {
    memKv.set(key, val);
    if (hasLocalStorage()) {
      try {
        localStorage.setItem(LS_PREFIX + key, val);
      } catch {
        // Ignore quota exceeded on fallback
      }
    }
  };

  const deleteFallback = (key: string): void => {
    memKv.delete(key);
    if (hasLocalStorage()) {
      try {
        localStorage.removeItem(LS_PREFIX + key);
      } catch {
        // Ignore
      }
    }
  };

  return {
    async init() {
      await getDb();
    },

    async getKV<T = unknown>(key: string): Promise<T | null> {
      try {
        const res = await withStore<string | undefined>(STORE_KV, 'readonly', (s) => s.get(key));
        if (typeof res === 'string') {
          return JSON.parse(res) as T;
        }
      } catch {
        // Fall back below
      }
      const raw = readFallback(`kv:${key}`);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    },

    async setKV<T = unknown>(key: string, value: T): Promise<void> {
      const serialized = JSON.stringify(value);
      writeFallback(`kv:${key}`, serialized);
      try {
        await withStore(STORE_KV, 'readwrite', (s) => s.put(serialized, key));
      } catch {
        // Fallback already persisted
      }
    },

    async removeKV(key: string): Promise<void> {
      deleteFallback(`kv:${key}`);
      try {
        await withStore(STORE_KV, 'readwrite', (s) => s.delete(key));
      } catch {
        // Ignore
      }
    },

    async getPrefetchedPath(courseId: string): Promise<CoursePathResponse | null> {
      try {
        const res = await withStore<CoursePathResponse | undefined>(STORE_PATHS, 'readonly', (s) =>
          s.get(courseId),
        );
        if (res) return res;
      } catch {
        // Fallback
      }
      const cached = memPaths.get(courseId);
      if (cached) return cached;
      const raw = readFallback(`path:${courseId}`);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as CoursePathResponse;
      } catch {
        return null;
      }
    },

    async savePrefetchedPath(courseId: string, data: CoursePathResponse): Promise<void> {
      memPaths.set(courseId, data);
      writeFallback(`path:${courseId}`, JSON.stringify(data));
      try {
        await withStore(STORE_PATHS, 'readwrite', (s) => s.put(data, courseId));
      } catch {
        // Fallback already persisted
      }
    },

    async getQueue(): Promise<QueuedSyncOperation[]> {
      try {
        const res = await withStore<QueuedSyncOperation[]>(STORE_QUEUE, 'readonly', (s) => s.getAll());
        if (Array.isArray(res)) {
          return res.sort((a, b) => a.createdAtMs - b.createdAtMs);
        }
      } catch {
        // Fallback
      }
      const raw = readFallback('queue:all');
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as QueuedSyncOperation[];
          return parsed.sort((a, b) => a.createdAtMs - b.createdAtMs);
        } catch {
          // Ignore
        }
      }
      return Array.from(memQueue.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
    },

    async enqueueOperation(op: QueuedSyncOperation): Promise<void> {
      memQueue.set(op.idempotencyKey, op);
      writeFallback('queue:all', JSON.stringify(Array.from(memQueue.values())));
      try {
        await withStore(STORE_QUEUE, 'readwrite', (s) => s.put(op));
      } catch {
        // Fallback already persisted
      }
    },

    async updateQueuedOperation(op: QueuedSyncOperation): Promise<void> {
      memQueue.set(op.idempotencyKey, op);
      writeFallback('queue:all', JSON.stringify(Array.from(memQueue.values())));
      try {
        await withStore(STORE_QUEUE, 'readwrite', (s) => s.put(op));
      } catch {
        // Fallback already persisted
      }
    },

    async removeQueuedOperation(idempotencyKey: string): Promise<void> {
      memQueue.delete(idempotencyKey);
      writeFallback('queue:all', JSON.stringify(Array.from(memQueue.values())));
      try {
        await withStore(STORE_QUEUE, 'readwrite', (s) => s.delete(idempotencyKey));
      } catch {
        // Ignore
      }
    },

    async clearAll(): Promise<void> {
      memKv.clear();
      memPaths.clear();
      memQueue.clear();
      if (hasLocalStorage()) {
        const keysToDelete: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(LS_PREFIX)) {
            keysToDelete.push(k);
          }
        }
        keysToDelete.forEach((k) => localStorage.removeItem(k));
      }
      try {
        await withStore(STORE_KV, 'readwrite', (s) => s.clear());
        await withStore(STORE_PATHS, 'readwrite', (s) => s.clear());
        await withStore(STORE_QUEUE, 'readwrite', (s) => s.clear());
      } catch {
        // Ignore
      }
    },
  };
}
