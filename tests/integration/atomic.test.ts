import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { atomically, guard, isGuardFailure, isUniqueViolation } from "../../server/atomic";
import { shippingRates } from "../../db/schema";
import { closeDb, db, reset } from "./helpers";

beforeEach(reset);
afterAll(closeDb);

const insert = (governorate: string, feePiasters = 100) =>
  db.insert(shippingRates).values({ governorate, feePiasters });
const count = async () => (await db.select().from(shippingRates)).length;

describe("atomic batches", () => {
  it("rolls the whole batch back when a guard fails, including on NULL", async () => {
    for (const condition of [sql`1 = 0`, sql`null`]) {
      const error = await db.batch([insert("cairo"), guard(db, condition)]).catch((e) => e);
      expect(isGuardFailure(error)).toBe(true);
      expect(await count()).toBe(0);
    }
    await db.batch([guard(db, sql`1 = 1`), insert("cairo")]);
    expect(await count()).toBe(1);
  });

  it("evaluates guards in order, so a later guard sees earlier writes", async () => {
    const none = sql`not exists (select 1 from ${shippingRates})`;
    const error = await db.batch([guard(db, none), insert("cairo"), guard(db, none)]).catch((e) => e);
    expect(isGuardFailure(error)).toBe(true);
    expect(await count()).toBe(0);
  });

  it("re-plans after losing a race and stops after five attempts", async () => {
    let plans = 0;
    const result = await atomically(db, async () => {
      plans++;
      return { statements: [guard(db, sql`${plans} >= 3`), insert("giza")], result: plans };
    });
    expect(result).toBe(3);
    expect(await count()).toBe(1);

    plans = 0;
    await expect(
      atomically(db, async () => {
        plans++;
        return { statements: [guard(db, sql`1 = 0`)], result: null };
      }),
    ).rejects.toThrow();
    expect(plans).toBe(5);
  });

  it("recognises unique violations from a single query and from a batch, not from parameters", async () => {
    await insert("cairo");
    const single = await insert("cairo").then(
      () => null,
      (e) => e,
    );
    const batched = await db.batch([insert("cairo")]).catch((e) => e);
    for (const e of [single, batched]) {
      expect(isUniqueViolation(e)).toBe(true);
      expect(isUniqueViolation(e, "shipping_rates.governorate")).toBe(true);
      expect(isUniqueViolation(e, "orders.ref")).toBe(false);
    }
    const spoof = await insert("UNIQUE constraint failed: x", -1).then(
      () => null,
      (e) => e,
    );
    expect(spoof).toBeTruthy();
    expect(isUniqueViolation(spoof)).toBe(false);
  });
});
