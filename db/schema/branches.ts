import { sql } from "drizzle-orm";
import { check, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { NOW_MS, bool, id, timestamp } from "./columns";

/** Branch-agnostic: the number of branches is data, never code. */
export const branches = sqliteTable("branches", {
  id: id(),
  slug: text("slug").notNull().unique(),
  /** Branch code in the client's management system; inbound stock events are matched on it. */
  externalCode: text("external_code").unique(),
  /** Public pages and structured data only show branches whose details a human has verified. */
  verified: bool("verified").notNull().default(false),
  offersExams: bool("offers_exams").notNull().default(false),
  pickupEnabled: bool("pickup_enabled").notNull().default(false),
  /** Online delivery orders are allocated from branches that have this on. */
  fulfilsOnline: bool("fulfils_online").notNull().default(false),
  phone: text("phone"),
  email: text("email"),
  latitude: text("latitude"),
  longitude: text("longitude"),
  archivedAt: timestamp("archived_at"),
  createdAt: timestamp("created_at").notNull().default(NOW_MS),
});

export const branchTranslations = sqliteTable(
  "branch_translations",
  {
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    name: text("name").notNull(),
    city: text("city").notNull(),
    address: text("address").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.branchId, t.locale] }),
    check("branch_tr_locale_chk", sql`${t.locale} in ('ar','en')`),
  ],
);

export const branchHours = sqliteTable(
  "branch_hours",
  {
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    /** 0 = Sunday … 6 = Saturday (Africa/Cairo local time). */
    weekday: integer("weekday").notNull(),
    opensAt: text("opens_at"),
    closesAt: text("closes_at"),
    closed: bool("closed").notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.branchId, t.weekday] }),
    check("branch_hours_weekday_chk", sql`${t.weekday} between 0 and 6`),
  ],
);
