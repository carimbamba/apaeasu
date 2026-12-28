import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import { handleAuthRoutes } from './routes/auth-routes.ts';
import { handleEconomyRoutes } from './routes/economy-routes.ts';
import { handleEngagementRoutes } from './routes/engagement-routes.ts';
import { handleLearningRoutes } from './routes/learning-routes.ts';
import { handlePhaseERoutes } from './routes/phase-e-routes.ts';
import { handleResearchRoutes } from './routes/research-routes.ts';
import { handleSeoPublicRoutes } from './routes/seo-public-routes.ts';
import { getCorsHeaders, sendJson, type RouteContext } from './routes/route-utils.ts';
import { handleSystemRoutes } from './routes/system-routes.ts';
import { HttpError } from './services/errors.ts';
import { createRateLimiter, type RateLimitGroup } from './services/rate-limit.ts';
import { hasStaticWebBuild, tryServeStaticWeb } from './static-web.ts';

const DEFAULT_MAX_BODY_BYTES = 64 * 1024;
const LARGE_MAX_BODY_BYTES = 256 * 1024;

function resolveMaxBodyBytes(path: string): number {
  if (
    path === '/api/v1/sync/batch' ||
    path === '/api/v1/telemetry/batch' ||
    (path.startsWith('/api/v1/research/dossiers/') && path.endsWith('/submit'))
  ) {
    return LARGE_MAX_BODY_BYTES;
  }
  return DEFAULT_MAX_BODY_BYTES;
}

async function parseJsonBodyWithRaw(
  req: IncomingMessage,
  maxBytes: number = DEFAULT_MAX_BODY_BYTES,
): Promise<{ body: Record<string, unknown>; rawBody: string }> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      throw new HttpError(
        413,
        'PAYLOAD_TOO_LARGE',
        'Corpo da requisição excede o limite permitido.',
      );
    }
    chunks.push(buf);
  }
  const rawBody = Buffer.concat(chunks).toString('utf8');
  const trimmed = rawBody.trim();
  if (!trimmed) return { body: {}, rawBody };
  try {
    const parsed = JSON.parse(trimmed);
    const body =
      typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
    return { body, rawBody };
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Corpo JSON inválido.');
  }
}

export function createRequestHandler(
  db: DatabaseSync,
  nowProvider: () => number = () => Date.now(),
  options?: {
    staticDir?: string | false;
    rateLimits?: Partial<Record<RateLimitGroup, { max: number; windowMs: number }>>;
    disableRateLimit?: boolean;
    trustProxy?: boolean;
    maxRateLimitBuckets?: number;
    logRequests?: boolean;
  },
) {
  const staticDir =
    options?.staticDir && hasStaticWebBuild(options.staticDir) ? options.staticDir : undefined;
  const checkRateLimit = createRateLimiter(options?.rateLimits, {
    trustProxy: options?.trustProxy,
    maxBuckets: options?.maxRateLimitBuckets,
  });

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const method = (req.method ?? 'GET').toUpperCase();
    const requestId = crypto.randomUUID().slice(0, 8);
    const startMs = Date.now();
    res.setHeader('X-Request-Id', requestId);

    const shouldLog =
      options?.logRequests ?? (process.env.LOG_REQUESTS === '1' || process.env.NODE_ENV === 'production');
    let logPath = '/';
    try {
      logPath = new URL(req.url ?? '/', 'http://localhost').pathname;
    } catch {
      logPath = '/';
    }

    if (shouldLog) {
      res.on('finish', () => {
        console.log(
          JSON.stringify({
            level: res.statusCode >= 500 ? 'error' : 'info',
            ts: new Date().toISOString(),
            requestId,
            method,
            path: logPath,
            status: res.statusCode,
            durationMs: Date.now() - startMs,
          }),
        );
      });
    }

    if (method === 'OPTIONS') {
      res.writeHead(204, getCorsHeaders(req));
      res.end();
      return;
    }

    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const path = url.pathname;
      const nowMs = nowProvider();

      if (!options?.disableRateLimit) {
        const rl = checkRateLimit(req, method, path, nowMs);
        if (!rl.allowed) {
          res.setHeader('Retry-After', String(rl.retryAfterSeconds));
          sendJson(
            res,
            429,
            {
              error: 'RATE_LIMITED',
              message: `Muitas requisições. Tente novamente em ${rl.retryAfterSeconds}s.`,
            },
            req,
          );
          return;
        }
      }

      const { body, rawBody } =
        method === 'POST' || method === 'PUT' || method === 'PATCH'
          ? await parseJsonBodyWithRaw(req, resolveMaxBodyBytes(path))
          : { body: {}, rawBody: '' };

      if (!options?.disableRateLimit && method === 'POST' && path === '/api/v1/auth/login') {
        const idVal = typeof body.identifier === 'string' ? body.identifier : '';
        if (idVal) {
          const idRl = checkRateLimit.checkIdentifier(idVal, nowMs);
          if (!idRl.allowed) {
            res.setHeader('Retry-After', String(idRl.retryAfterSeconds));
            sendJson(
              res,
              429,
              {
                error: 'RATE_LIMITED',
                message: `Muitas tentativas para esta conta. Tente novamente em ${idRl.retryAfterSeconds}s.`,
              },
              req,
            );
            return;
          }
        }
      }

      const headerKey = req.headers['idempotency-key'];
      const idempotencyKey = Array.isArray(headerKey) ? headerKey[0] : headerKey;

      const ctx: RouteContext = {
        db,
        req,
        res,
        url,
        method,
        path,
        body,
        rawBody,
        idempotencyKey,
        nowMs,
      };

      const handled =
        handleSeoPublicRoutes(ctx) ||
        handleSystemRoutes(ctx) ||
        handleAuthRoutes(ctx) ||
        handleLearningRoutes(ctx) ||
        handleResearchRoutes(ctx) ||
        handlePhaseERoutes(ctx) ||
        handleEconomyRoutes(ctx) ||
        handleEngagementRoutes(ctx);

      if (!handled) {
        if (
          staticDir &&
          !(path === '/api' || path.startsWith('/api/')) &&
          tryServeStaticWeb(req, res, path, staticDir)
        ) {
          return;
        }
        sendJson(
          res,
          404,
          {
            error: 'ROUTE_NOT_FOUND',
            message: `Rota não encontrada: ${method} ${path}`,
          },
          req,
        );
      }
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(
          res,
          err.status,
          {
            error: err.code,
            message: err.message,
            details: err.details,
          },
          req,
        );
        return;
      }
      console.error(
        JSON.stringify({
          level: 'error',
          ts: new Date().toISOString(),
          requestId,
          method,
          path: logPath,
          msg: 'Unhandled internal error',
          error: err instanceof Error ? err.message : String(err),
        }),
      );
      const isProd = process.env.NODE_ENV === 'production';
      const message =
        isProd ? 'Erro interno do servidor.' : err instanceof Error ? err.message : 'Erro interno do servidor.';
      sendJson(
        res,
        500,
        {
          error: 'INTERNAL_SERVER_ERROR',
          message,
          requestId,
        },
        req,
      );
    }
  };
}
