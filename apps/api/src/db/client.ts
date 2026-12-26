import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_DB_PATH = path.resolve(__dirname, '../../ape-acu.sqlite');
export const SCHEMA_SQL_PATH = path.resolve(__dirname, './schema.sql');

export interface StorageBackendInfo {
  db: 'sqlite';
  storageReadyFor: 'turso_libsql' | 'sqlite_local';
}

export function getStorageBackendInfo(): StorageBackendInfo {
  const hasRemoteLibsqlEnv = Boolean(
    process.env.TURSO_DATABASE_URL?.trim() || process.env.APE_ACU_DB_URL?.trim(),
  );
  return {
    db: 'sqlite',
    storageReadyFor: hasRemoteLibsqlEnv ? 'turso_libsql' : 'sqlite_local',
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
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  const schemaSql = fs.readFileSync(SCHEMA_SQL_PATH, 'utf8');
  db.exec(schemaSql);
  runIdempotentMigrations(db);
  return db;
}

export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
