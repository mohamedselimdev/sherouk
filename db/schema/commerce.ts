import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { NOW_MS, bool, id, oneOf, timestamp } from "./columns";
import { branches } from "./branches";
import { productVariants } from "./catalog";
import { customers, users } from "./identity";

export const orderStatus = [
  "pending_payment",
  "confirmed",
  "processing",
  "completed",
  "cancelled",
] as const;
export const paymentStatus = [
  "unpaid",
  "awaiting_collection",
  "paid",
  "failed",
  "refunded",
] as const;
export const fulfillmentStatus = [
  "unfulfilled",
  "packing",
  "ready_for_pickup",
  "shipped",
  "delivered",
  "picked_up",
  "returned",
] as const;
export const paymentMethod = ["online", "cod"] as const;
export const deliveryMethod = ["delivery", "pickup"] as const;
export const reservationStatus = ["active", "committed", "released", "expired"] as const;
export const movementType = ["receipt", "sale", "adjustment", "return_to_stock"] as const;
export const couponType = ["percent", "fixed"] as const;

/** Stock per branch and variant. `reserved` is held for unpaid orders; sellable = on_hand - reserved. */
export const branchInventory = sqliteTable(
  "branch_inventory",
  {
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    variantId: text("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    onHand: integer("on_hand").notNull().default(0),
    reserved: integer("reserved").notNull().default(0),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(3),
    updatedAt: timestamp("updated_at").notNull().default(NOW_MS),
  },
  (t) => [
    primaryKey({ columns: [t.branchId, t.variantId] }),
    check("inventory_nonneg_chk", sql`${t.onHand} >= 0 and ${t.reserved} >= 0`),
    check("inventory_reserved_chk", sql`${t.reserved} <= ${t.onHand}`),
  ],
);

/** Append-only ledger of every change to `on_hand`. The sum of `quantity` per branch+variant equals `on_hand`. */
export const stockMovements = sqliteTable(
  "stock_movements",
  {
    id: id(),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    variantId: text("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "restrict" }),
    type: text("type", { enum: movementType }).notNull(),
    /** Signed change to on_hand. */
    quantity: integer("quantity").notNull(),
    reason: text("reason"),
    orderId: text("order_id"),
    actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().default(NOW_MS),
  },
  (t) => [
    oneOf("stock_movements_type_chk", t.type, movementType),
    index("movements_stock_idx").on(t.branchId, t.variantId, t.createdAt),
    check("movements_nonzero_chk", sql`${t.quantity} <> 0`),
  ],
);

export const shippingRates = sqliteTable(
  "shipping_rates",
  {
    governorate: text("governorate").primaryKey(),
    feePiasters: integer("fee_piasters").notNull(),
    freeOverPiasters: integer("free_over_piasters"),
    active: bool("active").notNull().default(true),
  },
  (t) => [check("shipping_fee_chk", sql`${t.feePiasters} >= 0`)],
);

export const coupons = sqliteTable(
  "coupons",
  {
    id: id(),
    code: text("code").notNull(),
    type: text("type", { enum: couponType }).notNull(),
    /** percent: basis points (1000 = 10%); fixed: piasters. */
    value: integer("value").notNull(),
    minSubtotalPiasters: integer("min_subtotal_piasters").notNull().default(0),
    maxDiscountPiasters: integer("max_discount_piasters"),
    maxRedemptions: integer("max_redemptions"),
    redeemedCount: integer("redeemed_count").notNull().default(0),
    startsAt: timestamp("starts_at"),
    endsAt: timestamp("ends_at"),
    active: bool("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().default(NOW_MS),
  },
  (t) => [
    oneOf("coupons_type_chk", t.type, couponType),
    uniqueIndex("coupons_code_lower_uq").on(sql`lower(${t.code})`),
    check("coupons_value_chk", sql`${t.value} > 0 and (${t.type} <> 'percent' or ${t.value} <= 10000)`),
    check(
      "coupons_count_chk",
      sql`${t.redeemedCount} >= 0 and (${t.maxRedemptions} is null or ${t.redeemedCount} <= ${t.maxRedemptions})`,
    ),
  ],
);

export const orders = sqliteTable(
  "orders",
  {
    id: id(),
    /** Human reference shown to the customer, e.g. SH-7K2M9QXA. */
    ref: text("ref").notNull().unique(),
    status: text("status", { enum: orderStatus }).notNull().default("pending_payment"),
    paymentStatus: text("payment_status", { enum: paymentStatus }).notNull().default("unpaid"),
    fulfillmentStatus: text("fulfillment_status", { enum: fulfillmentStatus }).notNull().default("unfulfilled"),
    paymentMethod: text("payment_method", { enum: paymentMethod }).notNull(),
    deliveryMethod: text("delivery_method", { enum: deliveryMethod }).notNull(),
    /** The single branch the order is fulfilled from (pickup branch, or the online-fulfilment branch that holds the stock). */
    branchId: text("branch_id").references(() => branches.id, { onDelete: "restrict" }),
    customerId: text("customer_id").references(() => customers.id, { onDelete: "set null" }),
    contactName: text("contact_name").notNull(),
    contactPhone: text("contact_phone").notNull(),
    contactEmail: text("contact_email"),
    shipGovernorate: text("ship_governorate"),
    shipCity: text("ship_city"),
    shipAddress: text("ship_address"),
    notes: text("notes"),
    subtotalPiasters: integer("subtotal_piasters").notNull(),
    discountPiasters: integer("discount_piasters").notNull().default(0),
    shippingPiasters: integer("shipping_piasters").notNull().default(0),
    /** Not calculated until the business confirms tax treatment. */
    taxPiasters: integer("tax_piasters").notNull().default(0),
    totalPiasters: integer("total_piasters").notNull(),
    currency: text("currency").notNull().default("EGP"),
    couponId: text("coupon_id").references(() => coupons.id, { onDelete: "set null" }),
    couponCode: text("coupon_code"),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    locale: text("locale").notNull().default("ar"),
    /** Set when something needs a human (e.g. payment arrived after the stock hold expired). */
    exception: text("exception"),
    needsRefund: bool("needs_refund").notNull().default(false),
    expiresAt: timestamp("expires_at"),
    cancelledAt: timestamp("cancelled_at"),
    cancelReason: text("cancel_reason"),
    createdAt: timestamp("created_at").notNull().default(NOW_MS),
    updatedAt: timestamp("updated_at").notNull().default(NOW_MS),
    /** Bumped on every update; writes check it so two concurrent changes to one order cannot both apply. */
    rev: integer("rev")
      .notNull()
      .default(0)
      .$onUpdate(() => sql`rev + 1`),
  },
  (t) => [
    oneOf("orders_status_chk", t.status, orderStatus),
    oneOf("orders_payment_status_chk", t.paymentStatus, paymentStatus),
    oneOf("orders_fulfillment_status_chk", t.fulfillmentStatus, fulfillmentStatus),
    oneOf("orders_payment_method_chk", t.paymentMethod, paymentMethod),
    oneOf("orders_delivery_method_chk", t.deliveryMethod, deliveryMethod),
    index("orders_status_idx").on(t.status, t.createdAt),
    index("orders_branch_idx").on(t.branchId, t.createdAt),
    check(
      "orders_amounts_chk",
      sql`${t.subtotalPiasters} >= 0 and ${t.discountPiasters} >= 0 and ${t.shippingPiasters} >= 0 and ${t.taxPiasters} >= 0`,
    ),
    check(
      "orders_total_chk",
      sql`${t.totalPiasters} = ${t.subtotalPiasters} - ${t.discountPiasters} + ${t.shippingPiasters} + ${t.taxPiasters}`,
    ),
    check("orders_discount_chk", sql`${t.discountPiasters} <= ${t.subtotalPiasters}`),
  ],
);

/** Immutable snapshot of what was bought and at what price, whatever the catalog does later. */
export const orderLines = sqliteTable(
  "order_lines",
  {
    id: id(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variantId: text("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "restrict" }),
    sku: text("sku").notNull(),
    titleAr: text("title_ar").notNull(),
    titleEn: text("title_en").notNull(),
    colorKey: text("color_key").notNull(),
    unitPricePiasters: integer("unit_price_piasters").notNull(),
    quantity: integer("quantity").notNull(),
    lineTotalPiasters: integer("line_total_piasters").notNull(),
  },
  (t) => [
    index("order_lines_order_idx").on(t.orderId),
    check("order_lines_qty_chk", sql`${t.quantity} between 1 and 10`),
    check("order_lines_total_chk", sql`${t.lineTotalPiasters} = ${t.unitPricePiasters} * ${t.quantity}`),
  ],
);

export const orderEvents = sqliteTable(
  "order_events",
  {
    id: id(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    actorType: text("actor_type").notNull().default("system"),
    actorId: text("actor_id"),
    detail: text("detail"),
    createdAt: timestamp("created_at").notNull().default(NOW_MS),
  },
  (t) => [index("order_events_order_idx").on(t.orderId, t.createdAt)],
);

export const stockReservations = sqliteTable(
  "stock_reservations",
  {
    id: id(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    orderLineId: text("order_line_id")
      .notNull()
      .references(() => orderLines.id, { onDelete: "cascade" }),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    variantId: text("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    status: text("status", { enum: reservationStatus }).notNull().default("active"),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().default(NOW_MS),
    resolvedAt: timestamp("resolved_at"),
  },
  (t) => [
    oneOf("stock_reservations_status_chk", t.status, reservationStatus),
    index("reservations_status_idx").on(t.status, t.expiresAt),
    index("reservations_order_idx").on(t.orderId),
    check("reservations_qty_chk", sql`${t.quantity} > 0`),
  ],
);

export const couponRedemptions = sqliteTable(
  "coupon_redemptions",
  {
    couponId: text("coupon_id")
      .notNull()
      .references(() => coupons.id, { onDelete: "cascade" }),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().default(NOW_MS),
  },
  (t) => [primaryKey({ columns: [t.couponId, t.orderId] })],
);

/**
 * Stock events received from the client's management system. `(source, event_id)` is unique, so a replayed event
 * cannot apply twice; rejected events stay listed for a human to resolve.
 */
export const inventorySyncEvents = sqliteTable(
  "inventory_sync_events",
  {
    id: id(),
    source: text("source").notNull(),
    eventId: text("event_id").notNull(),
    branchCode: text("branch_code").notNull(),
    sku: text("sku").notNull(),
    /** Target on-hand reported by the external system. */
    quantity: integer("quantity").notNull(),
    status: text("status", { enum: ["applied", "rejected"] }).notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at").notNull().default(NOW_MS),
  },
  (t) => [
    uniqueIndex("inventory_sync_event_uq").on(t.source, t.eventId),
    index("inventory_sync_status_idx").on(t.status, t.createdAt),
  ],
);
