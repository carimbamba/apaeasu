import type { DatabaseSync } from 'node:sqlite';
import { runInTransaction } from '../db/client.ts';

export class HttpError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface IdempotentResult<T> {
  statusCode: number;
  body: T;
  replayed: boolean;
}

/**
 * Executes a mutating operation inside a SQLite transaction with Idempotency-Key deduplication.
 * If the same idempotencyKey was already processed for the same userId, returns the stored response.
 */
export function executeIdempotent<T>(
  db: DatabaseSync,
  userId: string,
  idempotencyKey: string | undefined | null,
  operationType: string,
  successStatus: number,
  fn: () => T,
): IdempotentResult<T> {
  if (!idempotencyKey || !idempotencyKey.trim()) {
    const body = runInTransaction(db, fn);
    return { statusCode: successStatus, body, replayed: false };
  }

  const key = idempotencyKey.trim();

  return runInTransaction(db, () => {
    const existing = db
      .prepare(
        `SELECT user_id, operation_type, status_code, response_json
         FROM idempotency_records
         WHERE idempotency_key = ?`,
      )
      .get(key) as
      | {
          user_id: string;
          operation_type: string;
          status_code: number;
          response_json: string;
        }
      | undefined;

    if (existing) {
      if (existing.user_id !== userId) {
        throw new HttpError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency-Key já utilizada por outro usuário.');
      }
      return {
        statusCode: existing.status_code,
        body: JSON.parse(existing.response_json) as T,
        replayed: true,
      };
    }

    const body = fn();
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO idempotency_records (idempotency_key, user_id, operation_type, status_code, response_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(key, userId, operationType, successStatus, JSON.stringify(body), nowIso);

    return {
      statusCode: successStatus,
      body,
      replayed: false,
    };
  });
}
