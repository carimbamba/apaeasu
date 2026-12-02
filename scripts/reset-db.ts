import fs from 'node:fs';
import { DEFAULT_DB_PATH, openDatabase } from '../apps/api/src/db/client.ts';
import { seedDatabase } from '../apps/api/src/db/seed.ts';

const dbPath = process.env.APE_ACU_DB_PATH ?? DEFAULT_DB_PATH;

for (const suffix of ['', '-wal', '-shm']) {
  const target = `${dbPath}${suffix}`;
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
  }
}

const db = openDatabase(dbPath);
try {
  const result = seedDatabase(db);
  console.log('[ape-acu/reset-db] Banco SQLite recriado do zero:', {
    dbPath,
    ...result,
  });
} finally {
  db.close();
}
