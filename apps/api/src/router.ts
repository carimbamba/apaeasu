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

async function parseJsonBodyWithRaw(
  req: IncomingMessage,
): Promise<{ body: Record<string, unknown>; rawBody: string }> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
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
  },
) {
  const staticDir =
    options?.staticDir && hasStaticWebBuild(options.staticDir) ? options.staticDir : undefined;
  const checkRateLimit = createRateLimiter(options?.rateLimits);

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const method = (req.method ?? 'GET').toUpperCase();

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
          ? await parseJsonBodyWithRaw(req)
          : { body: {}, rawBody: '' };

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
      const message = err instanceof Error ? err.message : 'Erro interno do servidor.';
      sendJson(
        res,
        500,
        {
          error: 'INTERNAL_SERVER_ERROR',
          message,
        },
        req,
      );
    }
  };
}
