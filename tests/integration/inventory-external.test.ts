import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { branches, inventorySyncEvents } from "../../db/schema";
import { applyExternalStock, verifyInventorySignature } from "../../server/inventory/external";
import { hmacHex } from "../../server/security/crypto";
import { makeBranch } from "./helpers";
import { inventoryOf, makeVariant, stock } from "./commerce-helpers";
import { closeDb, db, reset } from "./helpers";
import { productVariants } from "../../db/schema";

beforeEach(reset);
afterAll(closeDb);

async function setup(onHand = 5) {
  const branchId = await makeBranch("maadi");
  await db.update(branches).set({ externalCode: "MAADI-01" }).where(eq(branches.id, branchId));
  const variantId = await makeVariant();
  const [v] = await db.select({ sku: productVariants.sku }).from(productVariants).where(eq(productVariants.id, variantId));
  await stock(branchId, variantId, onHand);
  return { branchId, variantId, sku: v!.sku };
}
const ev = (sku: string, quantity: number, eventId = "e1") => ({ eventId, branchCode: "MAADI-01", sku, quantity });

describe("external stock sync", () => {
  it("sets on-hand, logs a movement, and ignores a replay", async () => {
    const { branchId, variantId, sku } = await setup(5);
    expect(await applyExternalStock(db, "pos", ev(sku, 12))).toBe("applied");
    expect((await inventoryOf(branchId, variantId))?.onHand).toBe(12);
    expect(await applyExternalStock(db, "pos", ev(sku, 3))).toBe("duplicate");
    expect((await inventoryOf(branchId, variantId))?.onHand).toBe(12);
  });

  it("rejects unknown branch or SKU and keeps the event listed", async () => {
    const { sku } = await setup();
    expect(await applyExternalStock(db, "pos", { ...ev(sku, 1), branchCode: "NOPE" })).toBe("rejected");
    expect(await applyExternalStock(db, "pos", ev("NO-SUCH-SKU", 1, "e2"))).toBe("rejected");
    const rows = await db.select().from(inventorySyncEvents);
    expect(rows.map((r) => r.reason).sort()).toEqual(["unknown_branch", "unknown_sku"]);
  });

  it("rejects a level below what unpaid orders hold", async () => {
    const { branchId, variantId, sku } = await setup(5);
    const { branchInventory } = await import("../../db/schema");
    await db.update(branchInventory).set({ reserved: 4 }).where(eq(branchInventory.variantId, variantId));
    expect(await applyExternalStock(db, "pos", ev(sku, 2))).toBe("rejected");
    expect((await inventoryOf(branchId, variantId))?.onHand).toBe(5);
  });

  it("verifies the signature", async () => {
    const body = '{"a":1}';
    const sig = await hmacHex("s".repeat(16), body);
    expect(await verifyInventorySignature(body, sig, "s".repeat(16))).toBe(true);
    expect(await verifyInventorySignature(body + " ", sig, "s".repeat(16))).toBe(false);
    expect(await verifyInventorySignature(body, null, "s".repeat(16))).toBe(false);
  });
});
