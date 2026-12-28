import type { IncomingMessage } from 'node:http';

export type RateLimitGroup = 'auth' | 'research_submit' | 'default';

interface Bucket {
  timestamps: number[];
  lastSeenMs: number;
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

/**
 * Resolves client IP safely against X-Forwarded-For spoofing (SEC-05).
 * Only reads X-Forwarded-For when TRUST_PROXY=1, and uses the LAST entry appended
 * by the trusted reverse proxy (never the client-supplied first entry).
 */
export function getClientIp(req: IncomingMessage, trustProxy?: boolean): string {
  const shouldTrustProxy = trustProxy ?? process.env.TRUST_PROXY === '1';
  if (shouldTrustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
      const parts = forwarded
        .split(',')
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
      if (parts.length > 0) {
        return parts[parts.length - 1]!;
      }
    }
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

export function createRateLimiter(
  overrides?: Partial<Record<RateLimitGroup, { max: number; windowMs: number }>>,
  options?: { trustProxy?: boolean; maxBuckets?: number; sweepIntervalMs?: number },
) {
  const buckets = new Map<string, Bucket>();
  const maxBuckets = options?.maxBuckets ?? 10_000;
  const sweepIntervalMs = options?.sweepIntervalMs ?? 60_000;
  let lastSweepMs = 0;

  function sweep(nowMs: number, maxWindowMs: number): void {
    const cutoff = nowMs - maxWindowMs;
    for (const [k, b] of buckets.entries()) {
      b.timestamps = b.timestamps.filter((ts) => ts > cutoff);
      if (b.timestamps.length === 0 && b.lastSeenMs <= cutoff) {
        buckets.delete(k);
      }
    }
    lastSweepMs = nowMs;
  }

  function consume(key: string, rule: { max: number; windowMs: number }, nowMs: number): RateLimitResult {
    if (nowMs - lastSweepMs >= sweepIntervalMs) {
      sweep(nowMs, Math.max(LIMITS.default.windowMs, rule.windowMs));
    }

    if (!buckets.has(key) && buckets.size >= maxBuckets) {
      sweep(nowMs, Math.max(LIMITS.default.windowMs, rule.windowMs));
      while (buckets.size >= maxBuckets) {
        const oldestKey = buckets.keys().next().value;
        if (!oldestKey) break;
        buckets.delete(oldestKey);
      }
    }

    const cutoff = nowMs - rule.windowMs;
    const bucket = buckets.get(key) ?? { timestamps: [], lastSeenMs: nowMs };
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);
    bucket.lastSeenMs = nowMs;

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
  }

  function check(req: IncomingMessage, method: string, path: string, nowMs: number): RateLimitResult {
    if (process.env.APE_ACU_DISABLE_RATE_LIMIT === '1' || !path.startsWith('/api/')) {
      return { allowed: true, retryAfterSeconds: 0, remaining: 999 };
    }

    const group = resolveRateLimitGroup(method, path);
    const rule = overrides?.[group] ?? LIMITS[group];
    const key = `${getClientIp(req, options?.trustProxy)}:${group}`;
    return consume(key, rule, nowMs);
  }

  check.checkIdentifier = (identifier: string, nowMs: number): RateLimitResult => {
    if (process.env.APE_ACU_DISABLE_RATE_LIMIT === '1') {
      return { allowed: true, retryAfterSeconds: 0, remaining: 999 };
    }
    const norm = identifier.trim().toLowerCase();
    if (!norm) return { allowed: true, retryAfterSeconds: 0, remaining: 999 };
    const rule = overrides?.auth ?? LIMITS.auth;
    return consume(`login-id:${norm}`, rule, nowMs);
  };

  check.bucketCount = () => buckets.size;

  return check;
}
