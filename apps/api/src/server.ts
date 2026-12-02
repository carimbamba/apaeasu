import http from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase } from './db/client.ts';
import { seedDatabase } from './db/seed.ts';
import { createRequestHandler } from './router.ts';
import { hasStaticWebBuild, resolveDefaultWebDistDir } from './static-web.ts';

export function createApiServer(options?: {
  db?: DatabaseSync;
  dbPath?: string;
  nowProvider?: () => number;
  autoSeed?: boolean;
  staticDir?: string | false;
}) {
  const db = options?.db ?? openDatabase(options?.dbPath);
  if (options?.autoSeed !== false) {
    seedDatabase(db);
  }
  const resolvedStaticDir =
    options?.staticDir === false
      ? false
      : (options?.staticDir ?? process.env.WEB_DIST_DIR ?? resolveDefaultWebDistDir());

  const handler = createRequestHandler(db, options?.nowProvider, {
    staticDir: resolvedStaticDir,
  });
  const server = http.createServer(handler);
  return { server, db, staticDir: resolvedStaticDir };
}

const isMainModule =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('server.ts');

if (isMainModule) {
  const port = Number(process.env.PORT ?? 3001);
  const host = process.env.HOST ?? '0.0.0.0';
  const { server, db, staticDir } = createApiServer();

  server.listen(port, host, () => {
    const webStatus =
      typeof staticDir === 'string' && hasStaticWebBuild(staticDir)
        ? `Web SPA ativo (${staticDir})`
        : 'Web SPA inativo (execute "npm run build:web" para servir a interface pela mesma origem)';
    console.log(
      `[ape-acu/api] Servidor escutando em http://${host}:${port}/api/v1/health | ${webStatus}`,
    );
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
