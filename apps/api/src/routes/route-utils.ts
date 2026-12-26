import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';

export interface RouteContext {
  db: DatabaseSync;
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  method: string;
  path: string;
  body: Record<string, unknown>;
  rawBody: string;
  idempotencyKey: string | undefined;
  nowMs: number;
}

export type RouteHandler = (ctx: RouteContext, params: Record<string, string>) => boolean | Promise<boolean>;

export function getCorsHeaders(req?: IncomingMessage): Record<string, string> {
  const raw = process.env.CORS_ORIGIN?.trim();
  let allowOrigin = '*';
  let varyOrigin = false;

  if (raw && raw !== '*') {
    const allowed = raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (allowed.length > 0) {
      const reqOrigin = req?.headers.origin;
      allowOrigin = reqOrigin && allowed.includes(reqOrigin) ? reqOrigin : allowed[0]!;
      varyOrigin = true;
    }
  }

  const headers: Record<string, string> = {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, Idempotency-Key, X-CSRF-Token, X-ApeAcu-Signature',
  };

  if (varyOrigin) {
    headers['Vary'] = 'Origin';
  }

  return headers;
}

export function sendJson(res: ServerResponse, statusCode: number, data: unknown, req?: IncomingMessage): void {
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...getCorsHeaders(req),
  });
  res.end(payload);
}
