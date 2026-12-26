import type { IncomingMessage } from 'node:http';

export type RateLimitGroup = 'auth' | 'research_submit' | 'default';

interface Bucket {
  timestamps: number[];
}

const LIMITS: Record<RateLimitGroup, { max: number; windowMs: number }> = {
  auth: { max: 30, windowMs: 60_000 },
  research_submit: { max: 30, windowMs: 60_000 },
  default: { max: 300, windowMs: 60_000 },
};

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0]!.trim();
  }
  return req.socket?.remoteAddress ?? 'local';
}

export function resolveRateLimitGroup(method: string, path: string): RateLimitGroup {
  if (path.startsWith('/api/v1/auth/')) {
    return 'auth';
  }
  if (method === 'POST' && path.startsWith('/api/v1/research/dossiers/') && path.endsWith('/submit')) {
    return 'research_submit';
  }
  return 'default';
}

export function createRateLimiter(overrides?: Partial<Record<RateLimitGroup, { max: number; windowMs: number }>>) {
  const buckets = new Map<string, Bucket>();

  return function check(req: IncomingMessage, method: string, path: string, nowMs: number): RateLimitResult {
    if (process.env.APE_ACU_DISABLE_RATE_LIMIT === '1' || !path.startsWith('/api/')) {
      return { allowed: true, retryAfterSeconds: 0, remaining: 999 };
    }

    const group = resolveRateLimitGroup(method, path);
    const rule = overrides?.[group] ?? LIMITS[group];
    const key = `${getClientIp(req)}:${group}`;
    const cutoff = nowMs - rule.windowMs;

    const bucket = buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= rule.max) {
      const oldest = bucket.timestamps[0] ?? nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + rule.windowMs - nowMs) / 1000));
      buckets.set(key, bucket);
      return { allowed: false, retryAfterSeconds, remaining: 0 };
    }

    bucket.timestamps.push(nowMs);
    buckets.set(key, bucket);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, rule.max - bucket.timestamps.length),
    };
  };
}
