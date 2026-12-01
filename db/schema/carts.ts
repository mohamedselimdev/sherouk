import { sql } from "drizzle-orm";
import { check, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { NOW_MS, id, timestamp } from "./columns";
import { customers } from "./identity";
import { productVariants } from "./catalog";

/** Guest or customer cart. Server-side cart logic and pricing arrive in Phase 4; the shape is fixed now. */
export const carts = sqliteTable("carts", {
  id: id(),
  customerId: text("customer_id").references(() => customers.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().default(NOW_MS),
  updatedAt: timestamp("updated_at").notNull().default(NOW_MS),
  expiresAt: timestamp("expires_at").notNull(),
});

export const cartLines = sqliteTable(
  "cart_lines",
  {
    cartId: text("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    variantId: text("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.cartId, t.variantId] }),
    check("cart_lines_qty_chk", sql`${t.quantity} between 1 and 10`),
  ],
);
