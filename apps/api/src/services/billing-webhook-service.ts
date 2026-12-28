import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type {
  BillingWebhookPayload,
  BillingWebhookResponse,
  SubscriptionTier,
} from '@ape-acu/shared';
import { runInTransaction } from '../db/client.ts';
import { HttpError } from './errors.ts';
import { getUserRowOrThrow } from './user-mapper.ts';

const DEV_WEBHOOK_SECRET = 'ape-acu-dev-webhook-secret';

function getWebhookSecret(): string {
  const configured = process.env.APE_ACU_WEBHOOK_SECRET?.trim();
  if (configured && configured.length > 0) {
    if (
      process.env.NODE_ENV === 'production' &&
      (configured.length < 32 || configured === DEV_WEBHOOK_SECRET)
    ) {
      throw new Error(
        '[SEC-01] APE_ACU_WEBHOOK_SECRET em produção deve ter ao menos 32 caracteres e não pode usar o valor padrão de desenvolvimento.',
      );
    }
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('[SEC-01] APE_ACU_WEBHOOK_SECRET obrigatório em NODE_ENV=production.');
  }
  return DEV_WEBHOOK_SECRET;
}

export function signBillingPayload(rawBody: string, secret: string = getWebhookSecret()): string {
  return `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}

function verifySignature(rawBody: string, signatureHeader: string | undefined): boolean {
  if (!signatureHeader || !signatureHeader.trim()) return false;
  const providedHex = signatureHeader.trim().startsWith('sha256=')
    ? signatureHeader.trim().slice('sha256='.length)
    : signatureHeader.trim();
  const expectedHex = crypto
    .createHmac('sha256', getWebhookSecret())
    .update(rawBody)
    .digest('hex');

  const providedBuf = Buffer.from(providedHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (providedBuf.length === 0 || providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

const VALID_TIERS = new Set<SubscriptionTier>([
  'free',
  'acervo',
  'acervo_family',
  'pesquisador',
  'immersive_trial',
  'schools',
]);

export function processBillingWebhook(
  db: DatabaseSync,
  rawBody: string,
  signatureHeader: string | undefined,
  payload: BillingWebhookPayload,
  nowMs: number = Date.now(),
): BillingWebhookResponse {
  if (!verifySignature(rawBody, signatureHeader)) {
    throw new HttpError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Assinatura HMAC do webhook inválida.');
  }

  const eventId = String(payload.eventId ?? '').trim();
  const userId = String(payload.userId ?? '').trim();
  if (!eventId || !userId || !payload.eventType || !payload.provider) {
    throw new HttpError(400, 'INVALID_WEBHOOK_PAYLOAD', 'Payload de webhook incompleto.');
  }

  // ARC-02: Atomic lookup + mutation + idempotency ledger write
  return runInTransaction(db, () => {
    const existing = db
      .prepare(`SELECT event_id, tier, processed_at FROM billing_webhook_ledger WHERE event_id = ?`)
      .get(eventId) as { event_id: string; tier: SubscriptionTier | null; processed_at: string } | undefined;

    if (existing) {
      return {
        status: 'duplicate',
        eventId: existing.event_id,
        tier: existing.tier ?? 'free',
        processedAt: existing.processed_at,
      };
    }

    getUserRowOrThrow(db, userId);
    const processedAt = new Date(nowMs).toISOString();
    let nextTier: SubscriptionTier = 'free';

    if (payload.eventType === 'subscription.activated') {
      const rawTier = String(payload.tier ?? 'acervo');
      if (!VALID_TIERS.has(rawTier as SubscriptionTier) || rawTier === 'free') {
        throw new HttpError(400, 'INVALID_TIER', 'Tier inválido para ativação.');
      }
      nextTier = rawTier as SubscriptionTier;
      const expiresAt = payload.expiresAt ?? new Date(nowMs + 30 * 86_400_000).toISOString();

      db.prepare(
        `UPDATE users
         SET subscription_tier = ?,
             subscription_expires_at = ?,
             schools_mode = CASE WHEN ? = 'schools' THEN 1 ELSE schools_mode END
         WHERE id = ?`,
      ).run(nextTier, expiresAt, nextTier, userId);

      if (nextTier === 'schools' && payload.schoolCode?.trim()) {
        db.prepare(
          `INSERT INTO school_memberships (user_id, school_code, role, verified, created_at)
           VALUES (?, ?, 'student', 1, ?)
           ON CONFLICT(user_id, school_code) DO UPDATE SET verified = 1`,
        ).run(userId, payload.schoolCode.trim().toUpperCase(), processedAt);
      }
    } else if (
      payload.eventType === 'subscription.canceled' ||
      payload.eventType === 'subscription.expired'
    ) {
      nextTier = 'free';
      db.prepare(
        `UPDATE users SET subscription_tier = 'free', subscription_expires_at = NULL WHERE id = ?`,
      ).run(userId);
    } else {
      throw new HttpError(400, 'UNSUPPORTED_WEBHOOK_EVENT', `Evento não suportado: ${String(payload.eventType)}`);
    }

    db.prepare(
      `INSERT INTO billing_webhook_ledger
       (event_id, provider, event_type, user_id, tier, payload_json, signature_verified, processed_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    ).run(eventId, payload.provider, payload.eventType, userId, nextTier, rawBody, processedAt);

    return {
      status: 'processed',
      eventId,
      tier: nextTier,
      processedAt,
    };
  });
}
