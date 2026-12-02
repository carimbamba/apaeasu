import { DEFAULT_DB_PATH, openDatabase } from '../apps/api/src/db/client.ts';
import { seedDatabase } from '../apps/api/src/db/seed.ts';

const dbPath = process.env.APE_ACU_DB_PATH ?? DEFAULT_DB_PATH;
const db = openDatabase(dbPath);
try {
  const result = seedDatabase(db);
  console.log('[ape-acu/seed] Banco SQLite populado com sucesso:', {
    dbPath,
    ...result,
  });
} finally {
  db.close();
}
