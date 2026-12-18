import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db";
import { atomically, guard, isUniqueViolation, type Statement } from "../atomic";
import {
  branchInventory,
  branches,
  inventorySyncEvents,
  productVariants,
  stockMovements,
} from "../../db/schema";
import { auditStatement } from "../audit";
import { hmacHex, safeEqual } from "../security/crypto";

/** One stock level reported by the client's system: "this SKU has `quantity` on hand at this branch". */
export const externalEvent = z.object({
  eventId: z.string().min(1).max(100),
  branchCode: z.string().min(1).max(50),
  sku: z.string().min(1).max(100),
  quantity: z.number().int().min(0).max(1_000_000),
});
export const externalPayload = z.object({
  source: z.string().min(1).max(40).default("external"),
  events: z.array(externalEvent).min(1).max(200),
});
export type ExternalEvent = z.infer<typeof externalEvent>;

export type SyncOutcome = "applied" | "unchanged" | "duplicate" | "rejected";

/** Hex HMAC-SHA256 of the raw request body, sent in the `x-signature` header. Timing-safe. */
export async function verifyInventorySignature(raw: string, signature: string | null, secret: string) {
  if (!signature || !/^[0-9a-fA-F]{64}$/.test(signature)) return false;
  return safeEqual(await hmacHex(secret, raw), signature.toLowerCase());
}

async function reject(db: Db, source: string, ev: ExternalEvent, reason: string): Promise<SyncOutcome> {
  await db
    .insert(inventorySyncEvents)
    .values({ source, ...ev, status: "rejected", reason })
    .onConflictDoNothing();
  return "rejected";
}

/**
 * Sets the branch's on-hand for one SKU to the external figure. Atomic: the movement, the new level, the dedupe
 * row and the audit entry commit together or not at all. Never goes below what is reserved for unpaid orders;
 * unknown branch/SKU and below-reserved targets are stored as rejected instead of applied.
 */
export async function applyExternalStock(db: Db, source: string, ev: ExternalEvent): Promise<SyncOutcome> {
  const seen = await db
    .select({ id: inventorySyncEvents.id })
    .from(inventorySyncEvents)
    .where(and(eq(inventorySyncEvents.source, source), eq(inventorySyncEvents.eventId, ev.eventId)))
    .limit(1);
  if (seen.length) return "duplicate";

  try {
    const result = await atomically<SyncOutcome | { reject: string }>(
      db,
      async () => {
        const [branch] = await db
          .select({ id: branches.id })
          .from(branches)
          .where(and(eq(branches.externalCode, ev.branchCode), isNull(branches.archivedAt)))
          .limit(1);
        const [variant] = await db
          .select({ id: productVariants.id })
          .from(productVariants)
          .where(eq(productVariants.sku, ev.sku))
          .limit(1);
        if (!branch) return { statements: [], result: { reject: "unknown_branch" } };
        if (!variant) return { statements: [], result: { reject: "unknown_sku" } };
        const [row] = await db
          .select({ onHand: branchInventory.onHand, reserved: branchInventory.reserved })
          .from(branchInventory)
          .where(and(eq(branchInventory.branchId, branch.id), eq(branchInventory.variantId, variant.id)));
        const onHand = row?.onHand ?? 0;
        if (ev.quantity < (row?.reserved ?? 0))
          return { statements: [], result: { reject: "below_reserved" } };
        const delta = ev.quantity - onHand;
        const record = db.insert(inventorySyncEvents).values({ source, ...ev, status: "applied" });
        if (delta === 0) return { statements: [record], result: "unchanged" };
        const statements: Statement[] = [
          db
            .insert(branchInventory)
            .values({ branchId: branch.id, variantId: variant.id, onHand: 0 })
            .onConflictDoNothing(),
          // Someone sold or adjusted since we read: abort and retry on fresh data.
          guard(
            db,
            sql`exists (select 1 from ${branchInventory} where ${branchInventory.branchId} = ${branch.id}
              and ${branchInventory.variantId} = ${variant.id} and ${branchInventory.onHand} = ${onHand})`,
          ),
          db
            .update(branchInventory)
            .set({ onHand: ev.quantity, updatedAt: new Date() })
            .where(and(eq(branchInventory.branchId, branch.id), eq(branchInventory.variantId, variant.id))),
          db.insert(stockMovements).values({
            branchId: branch.id,
            variantId: variant.id,
            type: "adjustment",
            quantity: delta,
            reason: `external:${source}`,
            actorId: null,
          }),
          record,
          auditStatement(db, {
            actorId: null,
            actorType: "system",
            action: "inventory.external_sync",
            entityType: "variant",
            entityId: variant.id,
            branchId: branch.id,
            detail: `${delta > 0 ? "+" : ""}${delta} from ${source}`,
          }),
        ];
        return { statements, result: "applied" };
      },
    );
    return typeof result === "string" ? result : await reject(db, source, ev, result.reject);
  } catch (error) {
    if (isUniqueViolation(error, "inventory_sync_events")) return "duplicate";
    throw error;
  }
}

/** Applies every event independently; one bad event never blocks the rest. */
export async function applyExternalBatch(db: Db, source: string, events: ExternalEvent[]) {
  const counts: Record<SyncOutcome, number> = { applied: 0, unchanged: 0, duplicate: 0, rejected: 0 };
  for (const ev of events) counts[await applyExternalStock(db, source, ev)]++;
  return counts;
}
