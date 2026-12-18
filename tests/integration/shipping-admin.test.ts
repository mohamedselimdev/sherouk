import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { ForbiddenError, loadPrincipal } from "../../server/auth/rbac";
import { shippingFee } from "../../server/orders/service";
import { listShippingRates, saveShippingRates } from "../../server/orders/shipping-admin";
import { closeDb, db, makeStaff, reset } from "./helpers";

beforeEach(reset);
afterAll(closeDb);

const admin = async () => loadPrincipal(db, await makeStaff("ops@shrouk.test", "operations_manager"));

function form(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

describe("shipping rate administration", () => {
  it("is refused for roles without shipping:manage", async () => {
    const support = await loadPrincipal(db, await makeStaff("sup@shrouk.test", "customer_support"));
    await expect(listShippingRates(db, support)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveShippingRates(db, support, form({}))).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("lists every governorate and saves fees in piasters, which the order total then uses", async () => {
    const p = await admin();
    expect(await listShippingRates(db, p)).toHaveLength(27);
    await saveShippingRates(
      db,
      p,
      form({
        fee_cairo: "70",
        free_cairo: "5000",
        active_cairo: "on",
        fee_giza: "70.5",
        free_giza: "",
        active_giza: "on",
      }),
    );
    expect(await shippingFee(db, "cairo", 100_000)).toBe(7000);
    expect(await shippingFee(db, "cairo", 500_000)).toBe(0);
    expect(await shippingFee(db, "giza", 100_000)).toBe(7050);
    // Not ticked: disabled, so no fee is charged.
    expect(await shippingFee(db, "luxor", 100_000)).toBe(0);
  });

  it("rejects a negative fee and writes nothing", async () => {
    const p = await admin();
    await expect(
      saveShippingRates(db, p, form({ fee_cairo: "-5", active_cairo: "on" })),
    ).rejects.toBeInstanceOf(ZodError);
    expect(await shippingFee(db, "cairo", 100_000)).toBe(0);
  });
});
