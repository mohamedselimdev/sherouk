import { sql, type SQL } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { txGuard } from "../db/schema";
import type { Db } from "./db";

export type Statement = BatchItem<"sqlite">;
export type Plan<T> = { statements: Statement[]; result: T };

const ATTEMPTS = 5;

/** A batch statement that aborts the whole batch unless `condition` is true at that point. NULL aborts too. */
export function guard(db: Db, condition: SQL): Statement {
  return db.insert(txGuard).select(sql`select 0 where (${condition}) is not true`);
}

/** Database messages only: the query wrapper's message repeats user-supplied parameters, so it is skipped. */
function databaseMessage(error: unknown): string {
  let text = "";
  for (let e = error; e instanceof Error; e = e.cause) if (!("query" in e)) text += `${e.message}\n`;
  return text;
}

export const isGuardFailure = (error: unknown) =>
  databaseMessage(error).includes("CHECK constraint failed: tx_guard_ok");

/** `target` narrows to one constraint, e.g. "orders.idempotency_key". */
export const isUniqueViolation = (error: unknown, target = "") =>
  databaseMessage(error).includes(`UNIQUE constraint failed: ${target}`);

/**
 * D1 has no interactive transaction. `plan` reads, decides and returns statements, which run as one atomic
 * batch. Guards in the batch re-assert what was read; if another request got there first, the batch rolls
 * back and `plan` runs again on fresh data, so it reports the real business error.
 * `plan` must not have side effects of its own.
 */
export async function atomically<T>(
  db: Db,
  plan: () => Promise<Plan<T>>,
  retryOn: (error: unknown) => boolean = () => false,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const { statements, result } = await plan();
    const [first, ...rest] = statements;
    try {
      if (first) await db.batch([first, ...rest]);
      return result;
    } catch (error) {
      if (attempt >= ATTEMPTS || !(isGuardFailure(error) || retryOn(error))) throw error;
    }
  }
}
