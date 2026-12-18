import { z } from "zod";
import type { Db } from "../db";
import { shippingRates } from "../../db/schema";
import { audit } from "../audit";
import { requirePermission, type Principal } from "../auth/rbac";
import { GOVERNORATES } from "../fulfillment/governorates";

const toPiasters = (egp: number) => Math.round(egp * 100);

const rateInput = z.object({
  fee: z.coerce.number().min(0).max(100_000),
  freeOver: z.union([z.literal(""), z.coerce.number().min(0).max(10_000_000)]).default(""),
});

/** One row per governorate; a governorate without a stored rate shows as an empty, inactive row. */
export async function listShippingRates(db: Db, principal: Principal) {
  requirePermission(principal, "shipping:manage", null);
  const stored = new Map((await db.select().from(shippingRates)).map((r) => [r.governorate, r]));
  return GOVERNORATES.map((g) => ({ ...g, rate: stored.get(g.key) ?? null }));
}

/** Form fields per governorate: fee_<key>, free_<key>, active_<key> (checkbox). Validates every row before writing. */
export async function saveShippingRates(db: Db, principal: Principal, form: FormData) {
  requirePermission(principal, "shipping:manage", null);
  const rows = GOVERNORATES.map((g) => {
    const parsed = rateInput.parse({
      fee: form.get(`fee_${g.key}`) ?? "",
      freeOver: form.get(`free_${g.key}`) ?? "",
    });
    return {
      governorate: g.key,
      feePiasters: toPiasters(parsed.fee),
      freeOverPiasters: parsed.freeOver === "" ? null : toPiasters(parsed.freeOver),
      active: form.get(`active_${g.key}`) === "on",
    };
  });
  const [first, ...rest] = rows.map((r) =>
    db
      .insert(shippingRates)
      .values(r)
      .onConflictDoUpdate({
        target: shippingRates.governorate,
        set: { feePiasters: r.feePiasters, freeOverPiasters: r.freeOverPiasters, active: r.active },
      }),
  );
  await db.batch([first!, ...rest]);
  await audit(db, {
    actorId: principal.userId,
    action: "shipping.updated",
    entityType: "shipping_rates",
    entityId: "all",
    detail: `${rows.filter((r) => r.active).length} active`,
  });
}
