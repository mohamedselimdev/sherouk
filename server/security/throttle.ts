import { sql } from "drizzle-orm";
import type { Db } from "../db";
import { rateLimits } from "../../db/schema";

export class TooManyRequestsError extends Error {
  constructor(public retryAfterSeconds: number) {
    super("Too many requests");
    this.name = "TooManyRequestsError";
  }
}

/**
 * Fixed-window counter in D1 (works across Worker isolates, unlike memory).
 * Increments atomically and throws once `limit` is exceeded inside the window.
 */
export async function hit(db: Db, key: string, limit: number, windowSeconds: number): Promise<void> {
  const now = Date.now();
  const nextReset = now + windowSeconds * 1000;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, resetAt: new Date(nextReset) })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.resetAt} <= ${now} then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${rateLimits.resetAt} <= ${now} then ${nextReset} else ${rateLimits.resetAt} end`,
      },
    })
    .returning({ count: rateLimits.count, resetAt: rateLimits.resetAt });
  if (row && row.count > limit)
    throw new TooManyRequestsError(Math.max(1, Math.ceil((row.resetAt.getTime() - now) / 1000)));
}

export async function resetKey(db: Db, key: string): Promise<void> {
  await db.delete(rateLimits).where(sql`${rateLimits.key} = ${key}`);
}
