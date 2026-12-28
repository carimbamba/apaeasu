import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_DB_PATH } from '../apps/api/src/db/client.ts';

function main(): void {
  const sourcePath = path.resolve(process.env.APE_ACU_DB_PATH ?? DEFAULT_DB_PATH);
  if (!fs.existsSync(sourcePath)) {
    console.error(`[ape-acu/backup] Banco de origem não encontrado: ${sourcePath}`);
    process.exit(1);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const defaultDest = path.resolve(path.dirname(sourcePath), `backups/ape-acu-${stamp}.sqlite`);
  const destPath = path.resolve(process.argv[2] ?? defaultDest);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });

  const db = new DatabaseSync(sourcePath);
  try {
    db.exec('PRAGMA busy_timeout = 5000;');
    const escapedDest = destPath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escapedDest}';`);
    const stat = fs.statSync(destPath);
    console.log(
      JSON.stringify({
        ok: true,
        sourcePath,
        destPath,
        sizeBytes: stat.size,
      }),
    );
  } finally {
    db.close();
  }
}

main();
