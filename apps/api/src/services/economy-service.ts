import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  BOTS_CATALOG,
  ECONOMY_CONSTANTS,
  SHOP_CATALOG,
  XP_CONSTANTS,
  decrementOneHeart,
  getEffectiveItemPriceSmt,
  hasPlusEntitlement,
  type BillingCycle,
  type FamilyInviteRequest,
  type FamilyInviteResponse,
  type MockCheckoutRequest,
  type MockCheckoutResponse,
  type PurchaseShopItemRequest,
  type PurchaseShopItemResponse,
  type RemoveHeartRequest,
  type ShopCatalogItem,
  type ShopItemsResponse,
  type SubscriptionPreviewRequest,
  type SubscriptionPreviewResponse,
} from '@ape-acu/shared';
import { HttpError } from './errors.ts';
import { repairUserStreak } from './streak-xp-service.ts';
import {
  buildEntitlementState,
  buildHeartsState,
  buildStreakData,
  getUserExperimentsMap,
  getUserInventory,
  getUserRowOrThrow,
  mapUserRow,
  syncUserHeartsAndSubscription,
} from './user-mapper.ts';

export function removeUserHeart(
  db: DatabaseSync,
  userId: string,
  req: RemoveHeartRequest,
  nowMs: number = Date.now(),
): {
  hearts: number;
  maxHearts: number;
  nextHeartRefillAt: string | null;
  secondsPerHeartSegment: number;
} {
  const row = syncUserHeartsAndSubscription(db, userId, nowMs);
  const user = mapUserRow(row);
  const hasPlus = hasPlusEntitlement(user.subscriptionTier);
  const unlimited = (hasPlus && !user.unlimitedHeartsShieldOff) || user.schoolsMode;

  if (unlimited) {
    return {
      hearts: user.hearts,
      maxHearts: user.maxHearts,
      nextHeartRefillAt: user.nextHeartRefillAt,
      secondsPerHeartSegment: user.secondsPerHeartSegment,
    };
  }

  const next = decrementOneHeart({
    hearts: user.hearts,
    maxHearts: user.maxHearts,
    nextHeartRefillAt: user.nextHeartRefillAt,
    nowMs,
    secondsPerHeartSegment: user.secondsPerHeartSegment,
  });

  db.prepare(`UPDATE users SET hearts = ?, next_heart_refill_at = ? WHERE id = ?`).run(
    next.hearts,
    next.nextHeartRefillAt,
    userId,
  );

  if (req.sessionId) {
    db.prepare(
      `UPDATE lesson_sessions SET hearts_left = ? WHERE id = ? AND user_id = ? AND hearts_type = 'userHearts' AND status = 'started'`,
    ).run(next.hearts, req.sessionId, userId);
  }

  return {
    hearts: next.hearts,
    maxHearts: user.maxHearts,
    nextHeartRefillAt: next.nextHeartRefillAt,
    secondsPerHeartSegment: user.secondsPerHeartSegment,
  };
}

export function getShopItemsForUser(
  db: DatabaseSync,
  userId: string,
  nowMs: number = Date.now(),
): ShopItemsResponse {
  const user = mapUserRow(syncUserHeartsAndSubscription(db, userId, nowMs));
  const hasPlus = hasPlusEntitlement(user.subscriptionTier);
  const inventory = getUserInventory(db, userId);
  const streakData = buildStreakData(db, user, inventory, nowMs);

  const items: ShopCatalogItem[] = SHOP_CATALOG.items.map((item) => {
    const effectivePriceSmt = getEffectiveItemPriceSmt(item.itemId, user.sessionCount, hasPlus);
    let available = true;
    if (item.itemId.startsWith('health_refill') && user.hearts >= user.maxHearts) {
      available = false;
    }
    if (
      item.itemId === 'streak_freeze' &&
      streakData.freezeCount >= ECONOMY_CONSTANTS.MAX_STREAK_FREEZES
    ) {
      available = false;
    }
    if (item.itemId === 'streak_repair_gems' && !streakData.repairOffer.eligible) {
      available = false;
    }
    return {
      ...item,
      effectivePriceSmt,
      available,
    };
  });

  return {
    currency: 'SMT',
    gemsSmt: user.gemsSmt,
    items,
    eligibility: {
      freeHeartRefill: user.sessionCount < 3 && user.hearts < user.maxHearts,
      canBuyStreakFreeze: streakData.freezeCount < ECONOMY_CONSTANTS.MAX_STREAK_FREEZES,
      canRepairStreak: streakData.repairOffer.eligible,
    },
  };
}

export function purchaseShopItem(
  db: DatabaseSync,
  userId: string,
  req: PurchaseShopItemRequest,
  nowMs: number = Date.now(),
): PurchaseShopItemResponse {
  const quantity = Math.trunc(req.quantity ?? 1);
  if (quantity < 1 || quantity > 5) {
    throw new HttpError(400, 'INVALID_QUANTITY', 'Quantidade deve estar entre 1 e 5.');
  }

  const catalogItem = SHOP_CATALOG.items.find((i) => i.itemId === req.itemId);
  if (!catalogItem) {
    throw new HttpError(400, 'UNKNOWN_ITEM', `Item desconhecido: ${req.itemId}`);
  }

  const userRow = syncUserHeartsAndSubscription(db, userId, nowMs);
  let user = mapUserRow(userRow);
  const hasPlus = hasPlusEntitlement(user.subscriptionTier);
  const unitPrice = getEffectiveItemPriceSmt(req.itemId, user.sessionCount, hasPlus);
  const totalPriceSmt = unitPrice * quantity;
  const nowIso = new Date(nowMs).toISOString();

  if (user.gemsSmt < totalPriceSmt) {
    throw new HttpError(
      402,
      'INSUFFICIENT_SMT',
      `Saldo insuficiente de Sementes (SMT). Necessário: ${totalPriceSmt} SMT, disponível: ${user.gemsSmt} SMT.`,
    );
  }

  // Validate item-specific constraints before debiting
  if (req.itemId === 'streak_freeze') {
    const existingFreeze = getUserInventory(db, userId)
      .filter((i) => i.itemId === 'streak_freeze')
      .reduce((acc, i) => acc + i.quantity, 0);
    if (existingFreeze + quantity > ECONOMY_CONSTANTS.MAX_STREAK_FREEZES) {
      throw new HttpError(
        400,
        'MAX_STOCK_REACHED',
        `Estoque máximo de Congelamento de Ofensiva é ${ECONOMY_CONSTANTS.MAX_STREAK_FREEZES}.`,
      );
    }
    db.prepare(
      `INSERT INTO user_inventory (user_id, item_id, quantity, purchased_at, expires_at, metadata_json)
       VALUES (?, 'streak_freeze', ?, ?, NULL, NULL)`,
    ).run(userId, quantity, nowIso);
  } else if (req.itemId === 'health_refill' || req.itemId === 'health_refill_reactive') {
    if (user.hearts >= user.maxHearts) {
      throw new HttpError(400, 'HEARTS_ALREADY_FULL', 'Seus corações já estão completos.');
    }
    db.prepare(`UPDATE users SET hearts = max_hearts, next_heart_refill_at = NULL WHERE id = ?`).run(
      userId,
    );
  } else if (req.itemId.startsWith('health_refill_partial_')) {
    const k = Number(req.itemId.slice(-1));
    if (user.hearts + k > user.maxHearts) {
      throw new HttpError(
        400,
        'HEARTS_EXCEED_MAX',
        `Recarga parcial excede o máximo de ${user.maxHearts} corações.`,
      );
    }
    const nextHearts = Math.min(user.maxHearts, user.hearts + k);
    db.prepare(
      `UPDATE users SET hearts = ?, next_heart_refill_at = CASE WHEN ? >= max_hearts THEN NULL ELSE next_heart_refill_at END WHERE id = ?`,
    ).run(nextHearts, nextHearts, userId);
  } else if (req.itemId === 'xp_boost_15' || req.itemId === 'general_xp_boost') {
    const durationMs =
      req.itemId === 'xp_boost_15'
        ? XP_CONSTANTS.XP_BOOST_15_DURATION_MS
        : XP_CONSTANTS.GENERAL_XP_BOOST_DURATION_MS;
    // Non-stackable: extends or activates from max(now, currentExpires)
    const activeRow = db
      .prepare(
        `SELECT id, expires_at FROM user_inventory
         WHERE user_id = ? AND item_id IN ('xp_boost_15', 'general_xp_boost') AND expires_at > ?
         ORDER BY expires_at DESC LIMIT 1`,
      )
      .get(userId, nowIso) as { id: number; expires_at: string } | undefined;

    const baseMs = activeRow ? Math.max(nowMs, Date.parse(activeRow.expires_at)) : nowMs;
    const expiresAt = new Date(baseMs + durationMs).toISOString();
    if (activeRow) {
      db.prepare(`UPDATE user_inventory SET item_id = ?, expires_at = ? WHERE id = ?`).run(
        req.itemId,
        expiresAt,
        activeRow.id,
      );
    } else {
      db.prepare(
        `INSERT INTO user_inventory (user_id, item_id, quantity, purchased_at, expires_at, metadata_json)
         VALUES (?, ?, 1, ?, ?, NULL)`,
      ).run(userId, req.itemId, nowIso, expiresAt);
    }
  } else if (req.itemId === 'xp_boost_15_gift') {
    if (!req.recipientBotId) {
      throw new HttpError(400, 'MISSING_RECIPIENT', 'Informe recipientBotId para enviar o presente.');
    }
    const bot = BOTS_CATALOG.socialBots.find((b) => b.botId === req.recipientBotId);
    if (!bot) {
      throw new HttpError(404, 'BOT_NOT_FOUND', 'Parceiro bot não encontrado.');
    }
    db.prepare(
      `INSERT INTO social_feed_events (id, user_id, actor_id, actor_name, event_type, summary_text, kudos_count, user_gave_kudos, created_at)
       VALUES (?, ?, ?, ?, 'xp_gift', ?, 1, 1, ?)`,
    ).run(
      `feed-gift-${crypto.randomUUID()}`,
      userId,
      userId,
      user.displayName,
      `Você enviou um presente de Impulso 2x para ${bot.displayName}!`,
      nowIso,
    );
  } else if (req.itemId === 'streak_repair_gems') {
    repairUserStreak(db, userId, nowMs);
  } else if (req.itemId === 'legendary_attempt') {
    db.prepare(
      `INSERT INTO user_inventory (user_id, item_id, quantity, purchased_at, expires_at, metadata_json)
       VALUES (?, 'legendary_attempt', ?, ?, NULL, NULL)`,
    ).run(userId, quantity, nowIso);
  }

  // Debit SMT and record transaction
  db.prepare(`UPDATE users SET gems_smt = gems_smt - ? WHERE id = ?`).run(totalPriceSmt, userId);

  const txId = `tx_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO shop_transactions (id, user_id, item_id, quantity, total_price_smt, recipient_bot_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(txId, userId, req.itemId, quantity, totalPriceSmt, req.recipientBotId ?? null, nowIso);

  user = mapUserRow(getUserRowOrThrow(db, userId));
  const inventory = getUserInventory(db, userId);

  return {
    transaction: {
      id: txId,
      itemId: req.itemId,
      quantity,
      totalPriceSmt,
      recipientBotId: req.recipientBotId ?? null,
      createdAt: nowIso,
    },
    gemsSmt: user.gemsSmt,
    inventory,
    heartsState: buildHeartsState(user, nowMs),
    streakData: buildStreakData(db, user, inventory, nowMs),
  };
}

export function previewSubscription(
  db: DatabaseSync,
  userId: string,
  req: SubscriptionPreviewRequest,
): SubscriptionPreviewResponse {
  const plan = SHOP_CATALOG.plans.find((p) => p.tier === req.tier);
  if (!plan) {
    throw new HttpError(400, 'INVALID_PLAN', 'Plano fictício inválido.');
  }
  const user = mapUserRow(getUserRowOrThrow(db, userId));
  const coupon = req.couponCode
    ? SHOP_CATALOG.coupons[req.couponCode.trim().toUpperCase()]
    : undefined;
  if (req.couponCode && !coupon) {
    throw new HttpError(400, 'INVALID_COUPON', 'Cupom fictício inválido (use CEARA2026 ou ESCOLA100).');
  }

  const mockPriceLabel =
    req.billingCycle === 'annual' ? plan.annualMockPriceLabel : plan.monthlyMockPriceLabel;

  return {
    tier: req.tier,
    billingCycle: req.billingCycle,
    mockPriceLabel,
    discountLabel: coupon ? `${coupon.label} (${coupon.discountPercent}% fictício)` : null,
    benefits: plan.benefits,
    eligible: !user.schoolsMode || req.tier === 'schools',
  };
}

function getSubscriptionDurationMs(billingCycle: BillingCycle): number {
  switch (billingCycle) {
    case 'trial_3d':
      return 3 * 86_400_000;
    case 'trial_14d':
      return 14 * 86_400_000;
    case 'monthly':
      return 30 * 86_400_000;
    case 'annual':
    case 'prepaid':
      return 365 * 86_400_000;
  }
}

export function mockCheckoutSubscription(
  db: DatabaseSync,
  userId: string,
  req: MockCheckoutRequest,
  nowMs: number = Date.now(),
): MockCheckoutResponse {
  const plan = SHOP_CATALOG.plans.find((p) => p.tier === req.tier);
  if (!plan) {
    throw new HttpError(400, 'INVALID_PLAN', 'Plano fictício inválido.');
  }
  const couponCode = req.couponCode ? req.couponCode.trim().toUpperCase() : null;
  if (couponCode && !SHOP_CATALOG.coupons[couponCode]) {
    throw new HttpError(400, 'INVALID_COUPON', 'Cupom fictício inválido.');
  }

  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + getSubscriptionDurationMs(req.billingCycle)).toISOString();
  const subId = `sub_${crypto.randomUUID()}`;
  const familyInviteToken =
    req.tier === 'acervo_family' ? `FAM-${crypto.randomUUID().slice(0, 8).toUpperCase()}` : null;

  db.prepare(
    `UPDATE mock_subscriptions SET status = 'canceled' WHERE owner_user_id = ? AND status = 'active'`,
  ).run(userId);

  db.prepare(
    `INSERT INTO mock_subscriptions
     (id, owner_user_id, tier, billing_cycle, status, family_invite_token, secondary_members_json, coupon_code, started_at, expires_at)
     VALUES (?, ?, ?, ?, 'active', ?, '[]', ?, ?, ?)`,
  ).run(subId, userId, req.tier, req.billingCycle, familyInviteToken, couponCode, nowIso, expiresAt);

  db.prepare(
    `UPDATE users SET
       subscription_tier = ?,
       subscription_expires_at = ?,
       schools_mode = CASE WHEN ? = 'schools' THEN 1 ELSE schools_mode END
     WHERE id = ?`,
  ).run(req.tier, expiresAt, req.tier, userId);

  const updatedUser = mapUserRow(syncUserHeartsAndSubscription(db, userId, nowMs));
  const experiments = getUserExperimentsMap(db, userId);
  const practiceHubPreviewEnabled =
    experiments.practice_hub_preview_enabled?.condition !== 'disabled';

  return {
    subscription: {
      id: subId,
      tier: req.tier,
      billingCycle: req.billingCycle,
      status: 'active',
      familyInviteToken,
      couponCode,
      startedAt: nowIso,
      expiresAt,
    },
    entitlements: buildEntitlementState(updatedUser, practiceHubPreviewEnabled),
    heartsState: buildHeartsState(updatedUser, nowMs),
  };
}

export function manageFamilyInvite(
  db: DatabaseSync,
  userId: string,
  req: FamilyInviteRequest,
): FamilyInviteResponse {
  const user = mapUserRow(getUserRowOrThrow(db, userId));

  if (req.action === 'create') {
    const sub = db
      .prepare(
        `SELECT * FROM mock_subscriptions
         WHERE owner_user_id = ? AND tier = 'acervo_family' AND status = 'active'
         ORDER BY started_at DESC LIMIT 1`,
      )
      .get(userId) as
      | {
          id: string;
          tier: 'acervo_family';
          family_invite_token: string | null;
          secondary_members_json: string;
          status: string;
        }
      | undefined;

    if (!sub) {
      throw new HttpError(
        404,
        'FAMILY_PLAN_NOT_FOUND',
        'Ative primeiro o plano fictício Ape-Açu Acervo Família.',
      );
    }

    const token = sub.family_invite_token ?? `FAM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const secondary = JSON.parse(sub.secondary_members_json) as Array<{
      id: string;
      displayName: string;
    }>;

    // Optionally add a local bot when tokenOrBotId matches a socialBot
    const bot = BOTS_CATALOG.socialBots.find((b) => b.botId === req.tokenOrBotId);
    if (bot && !secondary.some((m) => m.id === bot.botId) && secondary.length < 5) {
      secondary.push({ id: bot.botId, displayName: bot.displayName });
    }

    db.prepare(
      `UPDATE mock_subscriptions SET family_invite_token = ?, secondary_members_json = ? WHERE id = ?`,
    ).run(token, JSON.stringify(secondary), sub.id);

    return {
      familyPlan: {
        id: sub.id,
        tier: sub.tier,
        familyInviteToken: token,
        status: sub.status,
      },
      members: [
        { id: user.id, displayName: user.displayName, role: 'owner' },
        ...secondary.map((m) => ({ ...m, role: 'member' as const })),
      ],
    };
  }

  if (req.action === 'accept') {
    const sub = db
      .prepare(
        `SELECT * FROM mock_subscriptions WHERE family_invite_token = ? AND status = 'active'`,
      )
      .get(req.tokenOrBotId.trim()) as
      | {
          id: string;
          owner_user_id: string;
          tier: 'acervo_family';
          family_invite_token: string;
          secondary_members_json: string;
          status: string;
          expires_at: string;
        }
      | undefined;

    if (!sub) {
      throw new HttpError(404, 'INVITE_TOKEN_NOT_FOUND', 'Código de convite familiar não encontrado.');
    }

    const secondary = JSON.parse(sub.secondary_members_json) as Array<{
      id: string;
      displayName: string;
    }>;
    if (!secondary.some((m) => m.id === user.id) && sub.owner_user_id !== user.id) {
      if (secondary.length >= 5) {
        throw new HttpError(400, 'FAMILY_PLAN_FULL', 'Plano família já atingiu o limite de 6 membros.');
      }
      secondary.push({ id: user.id, displayName: user.displayName });
      db.prepare(`UPDATE mock_subscriptions SET secondary_members_json = ? WHERE id = ?`).run(
        JSON.stringify(secondary),
        sub.id,
      );
      db.prepare(
        `UPDATE users SET subscription_tier = 'acervo_family', subscription_expires_at = ? WHERE id = ?`,
      ).run(sub.expires_at, userId);
    }

    const owner = getUserRowOrThrow(db, sub.owner_user_id);
    return {
      familyPlan: {
        id: sub.id,
        tier: sub.tier,
        familyInviteToken: sub.family_invite_token,
        status: sub.status,
      },
      members: [
        { id: owner.id, displayName: owner.display_name, role: 'owner' },
        ...secondary.map((m) => ({ ...m, role: 'member' as const })),
      ],
    };
  }

  throw new HttpError(400, 'INVALID_FAMILY_ACTION', 'Ação inválida (use create ou accept).');
}
