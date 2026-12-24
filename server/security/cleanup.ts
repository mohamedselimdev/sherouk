import { lt } from "drizzle-orm";
import type { Db } from "../db";
import { customerSessions, rateLimits, sessions } from "../../db/schema";

/** Expired sessions and throttle counters hold customer IPs and emails, so they are not kept past their use. */
export async function purgeExpired(db: Db): Promise<void> {
  const now = new Date();
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, now));
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
  await db.delete(customerSessions).where(lt(customerSessions.expiresAt, now));
}
