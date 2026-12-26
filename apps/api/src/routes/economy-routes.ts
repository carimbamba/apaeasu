import type {
  FamilyInviteRequest,
  MockCheckoutRequest,
  PurchaseShopItemRequest,
  SubscriptionPreviewRequest,
} from '@ape-acu/shared';
import { requireBearer } from '../services/auth-service.ts';
import {
  getShopItemsForUser,
  manageFamilyInvite,
  mockCheckoutSubscription,
  previewSubscription,
  purchaseShopItem,
} from '../services/economy-service.ts';
import { executeIdempotent, HttpError } from '../services/errors.ts';
import { sendJson, type RouteContext } from './route-utils.ts';

export function handleEconomyRoutes(ctx: RouteContext): boolean {
  const { db, req, res, method, path, body, idempotencyKey, nowMs } = ctx;

  // 17. GET /api/v1/shop/items
  if (method === 'GET' && path === '/api/v1/shop/items') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = getShopItemsForUser(db, auth.userId, nowMs);
    sendJson(res, 200, result);
    return true;
  }

  // 18. POST /api/v1/shop/purchase
  if (method === 'POST' && path === '/api/v1/shop/purchase') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const idRes = executeIdempotent(db, auth.userId, idempotencyKey, 'reward', 200, () =>
      purchaseShopItem(db, auth.userId, body as unknown as PurchaseShopItemRequest, nowMs),
    );
    sendJson(res, idRes.statusCode, idRes.body);
    return true;
  }

  // 19. POST /api/v1/subscriptions/preview
  if (method === 'POST' && path === '/api/v1/subscriptions/preview') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = previewSubscription(
      db,
      auth.userId,
      body as unknown as SubscriptionPreviewRequest,
    );
    sendJson(res, 200, result);
    return true;
  }

  // 20. POST /api/v1/subscriptions/mock-checkout
  if (method === 'POST' && path === '/api/v1/subscriptions/mock-checkout') {
    if (process.env.APE_ACU_ALLOW_MOCK_BILLING === 'false') {
      throw new HttpError(
        403,
        'MOCK_BILLING_DISABLED',
        'Checkout simulado desativado em produção. Utilize o webhook assinado de cobrança.',
      );
    }
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const idRes = executeIdempotent(db, auth.userId, idempotencyKey, 'mock-checkout', 201, () =>
      mockCheckoutSubscription(db, auth.userId, body as unknown as MockCheckoutRequest, nowMs),
    );
    sendJson(res, idRes.statusCode, idRes.body);
    return true;
  }

  // 21. POST /api/v1/subscriptions/family/invite
  if (method === 'POST' && path === '/api/v1/subscriptions/family/invite') {
    const auth = requireBearer(db, req.headers.authorization, nowMs);
    const result = manageFamilyInvite(db, auth.userId, body as unknown as FamilyInviteRequest);
    sendJson(res, 200, result);
    return true;
  }

  return false;
}
