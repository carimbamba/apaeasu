import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_DB_PATH = path.resolve(__dirname, '../../ape-acu.sqlite');
export const SCHEMA_SQL_PATH = path.resolve(__dirname, './schema.sql');

export type StoragePersistence = 'memory' | 'ephemeral_tmp' | 'local_disk';

export interface StorageBackendInfo {
  db: 'sqlite';
  storageReadyFor: 'turso_libsql' | 'sqlite_local';
  storagePersistence: StoragePersistence;
}

const dbPathRegistry = new WeakMap<DatabaseSync, string>();
const txDepthRegistry = new WeakMap<DatabaseSync, number>();

export function getStoragePersistence(
  dbPath: string = process.env.APE_ACU_DB_PATH ?? DEFAULT_DB_PATH,
): StoragePersistence {
  if (dbPath === ':memory:') return 'memory';
  const resolved = path.resolve(dbPath);
  const tmpRoots = ['/tmp', path.resolve(os.tmpdir())];
  for (const root of tmpRoots) {
    if (resolved === root || resolved.startsWith(root + path.sep)) {
      return 'ephemeral_tmp';
    }
  }
  return 'local_disk';
}

export function getStorageBackendInfo(dbOrPath?: DatabaseSync | string): StorageBackendInfo {
  const hasRemoteLibsqlEnv = Boolean(
    process.env.TURSO_DATABASE_URL?.trim() || process.env.APE_ACU_DB_URL?.trim(),
  );
  const resolvedPath =
    typeof dbOrPath === 'string'
      ? dbOrPath
      : dbOrPath
        ? dbPathRegistry.get(dbOrPath)
        : undefined;
  return {
    db: 'sqlite',
    storageReadyFor: hasRemoteLibsqlEnv ? 'turso_libsql' : 'sqlite_local',
    storagePersistence: getStoragePersistence(resolvedPath),
  };
}

function runIdempotentMigrations(db: DatabaseSync): void {
  const cols = db.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>;
  const existing = new Set(cols.map((c) => c.name));
  if (!existing.has('age_group')) {
    db.exec(
      `ALTER TABLE users ADD COLUMN age_group TEXT NOT NULL DEFAULT 'adult_18_plus' CHECK (age_group IN ('under_12','teen_12_17','adult_18_plus'));`,
    );
  }
  if (!existing.has('jandaia_voice_mode')) {
    db.exec(
      `ALTER TABLE users ADD COLUMN jandaia_voice_mode TEXT NOT NULL DEFAULT 'escolar' CHECK (jandaia_voice_mode IN ('escolar','vestibular','historiador'));`,
    );
  }
}

export function openDatabase(dbPath: string = process.env.APE_ACU_DB_PATH ?? DEFAULT_DB_PATH): DatabaseSync {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  dbPathRegistry.set(db, dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
  }
  const schemaSql = fs.readFileSync(SCHEMA_SQL_PATH, 'utf8');
  db.exec(schemaSql);
  runIdempotentMigrations(db);
  return db;
}

/**
 * Executes fn inside an atomic SQLite transaction.
 * Supports nesting safely via SAVEPOINT so service-level transactions can compose inside executeIdempotent.
 */
export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  const depth = txDepthRegistry.get(db) ?? 0;
  const savepointName = `sp_${depth}`;
  if (depth === 0) {
    db.exec('BEGIN IMMEDIATE;');
  } else {
    db.exec(`SAVEPOINT ${savepointName};`);
  }
  txDepthRegistry.set(db, depth + 1);
  try {
    const result = fn();
    if (depth === 0) {
      db.exec('COMMIT;');
    } else {
      db.exec(`RELEASE SAVEPOINT ${savepointName};`);
    }
    return result;
  } catch (err) {
    if (depth === 0) {
      db.exec('ROLLBACK;');
    } else {
      db.exec(`ROLLBACK TO SAVEPOINT ${savepointName};`);
      db.exec(`RELEASE SAVEPOINT ${savepointName};`);
    }
    throw err;
  } finally {
    txDepthRegistry.set(db, depth);
  }
}
