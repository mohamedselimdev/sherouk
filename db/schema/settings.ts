import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { NOW_MS, timestamp } from "./columns";

/** Small key/value store for text the owner edits from the dashboard (one JSON row per key). */
export const siteSettings = sqliteTable("site_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").notNull().default(NOW_MS),
});
