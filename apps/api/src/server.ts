import http from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase } from './db/client.ts';
import { seedDatabase } from './db/seed.ts';
import { createRequestHandler } from './router.ts';

export function createApiServer(options?: {
  db?: DatabaseSync;
  dbPath?: string;
  nowProvider?: () => number;
  autoSeed?: boolean;
}) {
  const db = options?.db ?? openDatabase(options?.dbPath);
  if (options?.autoSeed !== false) {
    seedDatabase(db);
  }
  const handler = createRequestHandler(db, options?.nowProvider);
  const server = http.createServer(handler);
  return { server, db };
}

const isMainModule =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('server.ts');

if (isMainModule) {
  const port = Number(process.env.PORT ?? 3001);
  const host = process.env.HOST ?? '127.0.0.1';
  const { server, db } = createApiServer();

  server.listen(port, host, () => {
    console.log(`[ape-acu/api] Servidor mock escutando em http://${host}:${port}/api/v1/health`);
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
