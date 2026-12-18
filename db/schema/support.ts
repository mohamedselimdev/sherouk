import { check, index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { NOW_MS, id, oneOf, timestamp } from "./columns";
import { sql } from "drizzle-orm";
import { users } from "./identity";

export const ticketStatus = ["open", "closed"] as const;

/** Messages from the public contact form. The team answers by phone or email, outside the system. */
export const supportTickets = sqliteTable(
  "support_tickets",
  {
    id: id(),
    /** Short reference shown to the customer, for example T-8F3K2QX1. */
    ref: text("ref").notNull(),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    /** Optional order reference the message is about. */
    orderRef: text("order_ref"),
    message: text("message").notNull(),
    locale: text("locale").notNull().default("ar"),
    status: text("status", { enum: ticketStatus }).notNull().default("open"),
    handledBy: text("handled_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().default(NOW_MS),
    closedAt: timestamp("closed_at"),
  },
  (t) => [
    oneOf("support_tickets_status_chk", t.status, ticketStatus),
    uniqueIndex("support_tickets_ref_uq").on(t.ref),
    index("support_tickets_status_created_idx").on(t.status, t.createdAt),
    check("support_tickets_contact_chk", sql`${t.email} is not null or ${t.phone} is not null`),
  ],
);
