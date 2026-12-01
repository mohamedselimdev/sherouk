import { sql, type AnyColumn } from "drizzle-orm";
import { check, integer, text } from "drizzle-orm/sqlite-core";

/** Current time in epoch milliseconds, the storage format of every timestamp column. */
export const NOW_MS = sql`(cast(unixepoch('subsec') * 1000 as integer))`;

export const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
export const timestamp = (name: string) => integer(name, { mode: "timestamp_ms" });
export const createdAt = () => timestamp("created_at").notNull().default(NOW_MS);
export const updatedAt = () => timestamp("updated_at").notNull().default(NOW_MS);
export const bool = (name: string) => integer(name, { mode: "boolean" });

/** SQLite has no enum type, so allowed values are enforced by a check constraint. */
export const oneOf = (name: string, column: AnyColumn, values: readonly string[]) =>
  check(name, sql`${column} in (${sql.raw(values.map((v) => `'${v}'`).join(","))})`);
