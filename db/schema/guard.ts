import { sql } from "drizzle-orm";
import { check, integer, sqliteTable } from "drizzle-orm/sqlite-core";

/**
 * Always empty. A batch inserts 0 here when a precondition no longer holds; the check constraint then fails and
 * D1 rolls the whole batch back.
 */
export const txGuard = sqliteTable("tx_guard", { ok: integer("ok").notNull() }, (t) => [
  check("tx_guard_ok", sql`${t.ok} = 1`),
]);
