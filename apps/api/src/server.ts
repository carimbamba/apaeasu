import http from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import { getStorageBackendInfo, openDatabase } from './db/client.ts';
import { seedDatabase } from './db/seed.ts';
import { createRequestHandler } from './router.ts';
import { purgeExpiredSessions } from './services/auth-service.ts';
import { hasStaticWebBuild, resolveDefaultWebDistDir } from './static-web.ts';

export function assertProductionSecurityConfig(): void {
  if (process.env.NODE_ENV !== 'production') return;
  const webhookSecret = process.env.APE_ACU_WEBHOOK_SECRET?.trim() ?? '';
  const certSecret = process.env.APE_ACU_CERT_SECRET?.trim() ?? '';
  if (webhookSecret.length < 32 || webhookSecret === 'ape-acu-dev-webhook-secret') {
    throw new Error(
      '[SEC-01] Configuração inválida em produção: defina APE_ACU_WEBHOOK_SECRET com >= 32 caracteres.',
    );
  }
  if (certSecret.length < 32 || certSecret === 'ape-acu-local-cert-secret') {
    throw new Error(
      '[SEC-01] Configuração inválida em produção: defina APE_ACU_CERT_SECRET com >= 32 caracteres.',
    );
  }
}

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
  purgeExpiredSessions(db, options?.nowProvider ? options.nowProvider() : Date.now());
  const cleanupTimer = setInterval(() => {
    try {
      purgeExpiredSessions(db, options?.nowProvider ? options.nowProvider() : Date.now());
    } catch {
      // ignore if db closed
    }
  }, 3_600_000);
  cleanupTimer.unref();

  const resolvedStaticDir =
    options?.staticDir === false
      ? false
      : (options?.staticDir ?? process.env.WEB_DIST_DIR ?? resolveDefaultWebDistDir());

  const handler = createRequestHandler(db, options?.nowProvider, {
    staticDir: resolvedStaticDir,
  });
  const server = http.createServer(handler);
  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;
  server.keepAliveTimeout = 5_000;
  server.on('close', () => clearInterval(cleanupTimer));
  return { server, db, staticDir: resolvedStaticDir };
}

const isMainModule =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('server.ts');

if (isMainModule) {
  assertProductionSecurityConfig();
  const port = Number(process.env.PORT ?? 3001);
  const host = process.env.HOST ?? '0.0.0.0';
  const { server, db, staticDir } = createApiServer();

  const storageInfo = getStorageBackendInfo(db);
  if (process.env.NODE_ENV === 'production' && storageInfo.storagePersistence === 'ephemeral_tmp') {
    console.warn(
      JSON.stringify({
        level: 'warn',
        ts: new Date().toISOString(),
        event: 'ephemeral_storage_warning',
        storagePersistence: storageInfo.storagePersistence,
        msg: 'SQLite em diretório temporário efêmero (/tmp). Dados e certificados serão perdidos em redeploys/hibernação.',
      }),
    );
  }

  server.listen(port, host, () => {
    const webStatus =
      typeof staticDir === 'string' && hasStaticWebBuild(staticDir)
        ? `Web SPA ativo (${staticDir})`
        : 'Web SPA inativo (execute "npm run build:web" para servir a interface pela mesma origem)';
    console.log(
      JSON.stringify({
        level: 'info',
        ts: new Date().toISOString(),
        event: 'server_started',
        host,
        port,
        storagePersistence: storageInfo.storagePersistence,
        webStatus,
      }),
    );
  });

  let shuttingDown = false;
  const shutdown = (signal: NodeJS.Signals) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(
      JSON.stringify({
        level: 'info',
        ts: new Date().toISOString(),
        event: 'shutdown_started',
        signal,
      }),
    );

    const forceTimer = setTimeout(() => {
      console.error(
        JSON.stringify({
          level: 'error',
          ts: new Date().toISOString(),
          event: 'shutdown_timeout',
          signal,
        }),
      );
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.closeIdleConnections?.();
    server.close(() => {
      clearTimeout(forceTimer);
      try {
        db.close();
      } catch {
        // ignore if already closed
      }
      console.log(
        JSON.stringify({
          level: 'info',
          ts: new Date().toISOString(),
          event: 'shutdown_complete',
          signal,
        }),
      );
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
