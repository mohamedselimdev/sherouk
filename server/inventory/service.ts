import { and, asc, eq, inArray, sql, type SQL, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db";
import { guard, isGuardFailure, type Statement } from "../atomic";
import {
  branchInventory,
  branchTranslations,
  branches,
  productTranslations,
  productVariants,
  stockMovements,
} from "../../db/schema";
import { auditStatement } from "../audit";
import { requirePermission, visibleBranches, type Principal } from "../auth/rbac";

export class OutOfStockError extends Error {
  constructor(public variantIds: string[]) {
    super("Out of stock");
    this.name = "OutOfStockError";
  }
}
export class NegativeStockError extends Error {
  constructor() {
    super("Stock cannot go below the reserved quantity or below zero");
    this.name = "NegativeStockError";
  }
}

type Item = { variantId: string; quantity: number };

const stockRow = (branchId: string, variantId: string) =>
  and(eq(branchInventory.branchId, branchId), eq(branchInventory.variantId, variantId));

/** Aborts the batch unless the branch's stock row exists and meets `condition`. */
const stockGuard = (db: Db, branchId: string, variantId: string, condition: SQL) =>
  guard(
    db,
    sql`exists (select 1 from ${branchInventory} where ${stockRow(branchId, variantId)} and ${condition})`,
  );

/** Variant ids the branch cannot hold right now; empty = every item can be held. */
export async function shortAtBranch(db: Db, branchId: string, items: Item[]): Promise<string[]> {
  const wanted = new Map<string, number>();
  for (const i of items) wanted.set(i.variantId, (wanted.get(i.variantId) ?? 0) + i.quantity);
  const rows = await db
    .select({
      variantId: branchInventory.variantId,
      onHand: branchInventory.onHand,
      reserved: branchInventory.reserved,
    })
    .from(branchInventory)
    .where(
      and(eq(branchInventory.branchId, branchId), inArray(branchInventory.variantId, [...wanted.keys()])),
    );
  const free = new Map(rows.map((r) => [r.variantId, r.onHand - r.reserved]));
  return [...wanted].filter(([id, qty]) => (free.get(id) ?? 0) < qty).map(([id]) => id);
}

/*
 * The functions below only build statements for the caller's batch. Each guard sits right before its update,
 * so the whole batch rolls back if two buyers race for the last unit.
 */

export function reserveStatements(db: Db, branchId: string, items: Item[]): Statement[] {
  return items.flatMap(({ variantId, quantity }) => [
    stockGuard(
      db,
      branchId,
      variantId,
      sql`${branchInventory.onHand} - ${branchInventory.reserved} >= ${quantity}`,
    ),
    db
      .update(branchInventory)
      .set({ reserved: sql`${branchInventory.reserved} + ${quantity}`, updatedAt: new Date() })
      .where(stockRow(branchId, variantId)),
  ]);
}

export function releaseStatements(
  db: Db,
  branchId: string,
  variantId: string,
  quantity: number,
): Statement[] {
  return [
    stockGuard(db, branchId, variantId, sql`${branchInventory.reserved} >= ${quantity}`),
    db
      .update(branchInventory)
      .set({ reserved: sql`${branchInventory.reserved} - ${quantity}`, updatedAt: new Date() })
      .where(stockRow(branchId, variantId)),
  ];
}

/** Turns a hold into a sale: on_hand and reserved both drop, and the ledger records it. */
export function commitSaleStatements(
  db: Db,
  branchId: string,
  variantId: string,
  quantity: number,
  orderId: string,
): Statement[] {
  return [
    stockGuard(db, branchId, variantId, sql`${branchInventory.reserved} >= ${quantity}`),
    db
      .update(branchInventory)
      .set({
        onHand: sql`${branchInventory.onHand} - ${quantity}`,
        reserved: sql`${branchInventory.reserved} - ${quantity}`,
        updatedAt: new Date(),
      })
      .where(stockRow(branchId, variantId)),
    db
      .insert(stockMovements)
      .values({ branchId, variantId, type: "sale", quantity: -quantity, orderId, reason: "order" }),
  ];
}

export function restockStatements(
  db: Db,
  branchId: string,
  variantId: string,
  quantity: number,
  orderId: string,
  reason: string,
): Statement[] {
  return [
    db
      .insert(branchInventory)
      .values({ branchId, variantId, onHand: quantity })
      .onConflictDoUpdate({
        target: [branchInventory.branchId, branchInventory.variantId],
        set: { onHand: sql`${branchInventory.onHand} + ${quantity}`, updatedAt: new Date() },
      }),
    db
      .insert(stockMovements)
      .values({ branchId, variantId, type: "return_to_stock", quantity, orderId, reason }),
  ];
}

export const adjustInput = z.object({
  branchId: z.uuid(),
  variantId: z.uuid(),
  /** Signed change to on-hand units. */
  delta: z
    .number()
    .int()
    .refine((n) => n !== 0, "delta must not be zero")
    .refine((n) => Math.abs(n) <= 100_000, "delta too large"),
  type: z.enum(["receipt", "adjustment"]).default("adjustment"),
  reason: z.string().trim().min(3).max(200),
});

/** Receipts and manual corrections. Always needs a reason, never leaves stock below reserved or below zero, always in the ledger. */
export async function adjustStock(db: Db, principal: Principal, raw: unknown): Promise<{ onHand: number }> {
  const input = adjustInput.parse(raw);
  requirePermission(principal, "inventory:write", input.branchId);
  if (input.type === "receipt" && input.delta < 0)
    throw new z.ZodError([
      { code: "custom", path: ["delta"], message: "receipts add stock", input: input.delta },
    ]);
  const [v] = await db
    .select({ id: productVariants.id })
    .from(productVariants)
    .where(eq(productVariants.id, input.variantId))
    .limit(1);
  const [b] = await db
    .select({ id: branches.id })
    .from(branches)
    .where(and(eq(branches.id, input.branchId), isNull(branches.archivedAt)))
    .limit(1);
  if (!v || !b) throw new NegativeStockError();
  try {
    const results = await db.batch([
      db
        .insert(branchInventory)
        .values({ branchId: input.branchId, variantId: input.variantId, onHand: 0 })
        .onConflictDoNothing(),
      stockGuard(
        db,
        input.branchId,
        input.variantId,
        sql`${branchInventory.onHand} + ${input.delta} >= ${branchInventory.reserved}`,
      ),
      db
        .update(branchInventory)
        .set({ onHand: sql`${branchInventory.onHand} + ${input.delta}`, updatedAt: new Date() })
        .where(stockRow(input.branchId, input.variantId))
        .returning({ onHand: branchInventory.onHand }),
      db.insert(stockMovements).values({
        branchId: input.branchId,
        variantId: input.variantId,
        type: input.type,
        quantity: input.delta,
        reason: input.reason,
        actorId: principal.userId,
      }),
      auditStatement(db, {
        actorId: principal.userId,
        action: `inventory.${input.type}`,
        entityType: "variant",
        entityId: input.variantId,
        branchId: input.branchId,
        detail: `${input.delta > 0 ? "+" : ""}${input.delta}: ${input.reason}`,
      }),
    ]);
    return { onHand: results[2][0]!.onHand };
  } catch (error) {
    if (isGuardFailure(error)) throw new NegativeStockError();
    throw error;
  }
}

export type InventoryRow = {
  branchId: string;
  branchName: string;
  variantId: string;
  sku: string;
  productName: string;
  onHand: number;
  reserved: number;
  available: number;
  low: boolean;
};

/** Only branches the principal may read (company-wide roles see all). */
export async function listInventory(
  db: Db,
  principal: Principal,
  locale: "ar" | "en",
): Promise<InventoryRow[]> {
  const scope = visibleBranches(principal, "inventory:read");
  if (Array.isArray(scope) && scope.length === 0) return [];
  const rows = await db
    .select({
      branchId: branchInventory.branchId,
      branchName: branchTranslations.name,
      variantId: branchInventory.variantId,
      sku: productVariants.sku,
      productName: productTranslations.name,
      onHand: branchInventory.onHand,
      reserved: branchInventory.reserved,
      threshold: branchInventory.lowStockThreshold,
    })
    .from(branchInventory)
    .innerJoin(
      branchTranslations,
      and(eq(branchTranslations.branchId, branchInventory.branchId), eq(branchTranslations.locale, locale)),
    )
    .innerJoin(productVariants, eq(productVariants.id, branchInventory.variantId))
    .innerJoin(branches, and(eq(branches.id, branchInventory.branchId), isNull(branches.archivedAt)))
    .innerJoin(
      productTranslations,
      and(
        eq(productTranslations.productId, productVariants.productId),
        eq(productTranslations.locale, locale),
      ),
    )
    .where(scope === "all" ? undefined : inArray(branchInventory.branchId, scope))
    .orderBy(asc(branchTranslations.name), asc(productVariants.sku));
  return rows.map((r) => ({
    ...r,
    available: r.onHand - r.reserved,
    low: r.onHand - r.reserved <= r.threshold,
  }));
}

/** Sum of ledger movements per branch+variant; must equal on_hand (reconciliation check). */
export async function reconcileLedger(
  db: Db,
): Promise<{ branchId: string; variantId: string; onHand: number; ledger: number }[]> {
  return db.all<{ branchId: string; variantId: string; onHand: number; ledger: number }>(sql`
    select i.branch_id as branchId, i.variant_id as variantId, i.on_hand as onHand,
           coalesce(sum(m.quantity), 0) as ledger
    from branch_inventory i
    left join stock_movements m on m.branch_id = i.branch_id and m.variant_id = i.variant_id
    group by i.branch_id, i.variant_id, i.on_hand
    having i.on_hand <> coalesce(sum(m.quantity), 0)`);
}
