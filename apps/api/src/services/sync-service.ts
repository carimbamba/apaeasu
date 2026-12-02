import type { DatabaseSync } from 'node:sqlite';
import type {
  CompleteSessionRequest,
  PurchaseShopItemRequest,
  QuestBatchProgressRequest,
  RemoveHeartRequest,
  SyncBatchRequest,
  SyncBatchResponse,
} from '@ape-acu/shared';
import { treatExperiment } from './config-telemetry-service.ts';
import { purchaseShopItem, removeUserHeart } from './economy-service.ts';
import { HttpError, executeIdempotent } from './errors.ts';
import { applyQuestProgressBatch } from './progression-service.ts';
import { completeSession } from './session-service.ts';
import { getUserRowOrThrow, mapUserRow } from './user-mapper.ts';

export function processSyncBatch(
  db: DatabaseSync,
  userId: string,
  req: SyncBatchRequest,
  nowMs: number = Date.now(),
): { statusCode: 200 | 207; body: SyncBatchResponse } {
  const operations = Array.isArray(req.operations) ? req.operations : [];
  const results: SyncBatchResponse['results'] = [];
  let hasFailures = false;

  for (const op of operations) {
    try {
      const idRes = executeIdempotent(
        db,
        userId,
        op.idempotencyKey,
        op.type,
        200,
        () => {
          const p = op.payload ?? {};
          switch (op.type) {
            case 'session': {
              const sessionId = String(p.sessionId ?? '');
              if (!sessionId) {
                throw new HttpError(400, 'MISSING_SESSION_ID', 'sessionId ausente na operação offline.');
              }
              return completeSession(
                db,
                userId,
                sessionId,
                p as unknown as CompleteSessionRequest,
                nowMs,
              );
            }
            case 'goals-progress':
              return applyQuestProgressBatch(
                db,
                userId,
                p as unknown as QuestBatchProgressRequest,
                nowMs,
              );
            case 'remove-heart':
              return removeUserHeart(
                db,
                userId,
                p as unknown as RemoveHeartRequest,
                nowMs,
              );
            case 'reward':
              return purchaseShopItem(
                db,
                userId,
                p as unknown as PurchaseShopItemRequest,
                nowMs,
              );
            case 'experiment-treatment': {
              const name = String(p.name ?? '');
              if (!name) {
                throw new HttpError(400, 'MISSING_EXPERIMENT_NAME', 'name ausente na operação.');
              }
              return treatExperiment(
                db,
                userId,
                name,
                {
                  condition: p.condition ? String(p.condition) : undefined,
                  context: p.context ? String(p.context) : undefined,
                },
                nowMs,
              );
            }
            default:
              throw new HttpError(400, 'UNKNOWN_SYNC_OPERATION', `Tipo inválido: ${String(op.type)}`);
          }
        },
      );

      results.push({
        idempotencyKey: op.idempotencyKey,
        status: idRes.statusCode,
        body: idRes.body,
      });
    } catch (err) {
      hasFailures = true;
      if (err instanceof HttpError) {
        results.push({
          idempotencyKey: op.idempotencyKey,
          status: err.status,
          body: { error: err.code, message: err.message },
        });
      } else {
        results.push({
          idempotencyKey: op.idempotencyKey,
          status: 500,
          body: { error: 'INTERNAL_ERROR', message: 'Erro inesperado ao sincronizar operação.' },
        });
      }
    }
  }

  const reconciledUser = mapUserRow(getUserRowOrThrow(db, userId));
  return {
    statusCode: hasFailures ? 207 : 200,
    body: {
      results,
      reconciledUser,
    },
  };
}
