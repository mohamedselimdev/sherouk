import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db";
import { siteSettings } from "../../db/schema";
import { auditStatement } from "../audit";
import { requirePermission, type Principal } from "../auth/rbac";

export const BANNER_SLOTS = [1, 2, 3] as const;

const slotInput = z.coerce.number().int().min(1).max(BANNER_SLOTS.length);
export const bannerInput = z.object({
  key: z.string().regex(/^products\/[0-9a-f-]{36}\.(jpg|png|webp)$/),
  altAr: z.string().trim().max(160),
  altEn: z.string().trim().max(160),
  /** A path on this site or an https address; empty = the slide's default page. */
  link: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === "" || /^\/(?![/\\])/.test(v) || (URL.canParse(v) && /^https:\/\//.test(v)), "invalid")
    .optional(),
});
export type Banner = z.infer<typeof bannerInput>;

/** One row per slot, so saving one slide never overwrites another. */
const rowKey = (slot: number) => `banner.${slot}`;

function parse(value: string | undefined): Banner | null {
  if (!value) return null;
  try {
    return bannerInput.parse(JSON.parse(value));
  } catch {
    return null;
  }
}

/** Uploaded replacements in slot order; null means the built-in artwork is shown. */
export async function getBanners(db: Db): Promise<(Banner | null)[]> {
  const rows = await db
    .select()
    .from(siteSettings)
    .where(inArray(siteSettings.key, BANNER_SLOTS.map(rowKey)));
  return BANNER_SLOTS.map((slot) => parse(rows.find((r) => r.key === rowKey(slot))?.value));
}

/** Stores (or, with null, resets) one slide. Returns the replaced image key so the caller can delete it. */
export async function setBanner(
  db: Db,
  principal: Principal,
  rawSlot: unknown,
  banner: Banner | null,
): Promise<string | null> {
  requirePermission(principal, "content:write", null);
  const key = rowKey(slotInput.parse(rawSlot));
  const value = banner ? JSON.stringify(bannerInput.parse(banner)) : null;
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.key, key)).limit(1);
  await db.batch([
    value
      ? db
          .insert(siteSettings)
          .values({ key, value })
          .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedAt: new Date() } })
      : db.delete(siteSettings).where(eq(siteSettings.key, key)),
    auditStatement(db, {
      actorId: principal.userId,
      action: value ? "settings.banner.update" : "settings.banner.reset",
      entityType: "site_settings",
      entityId: key,
    }),
  ]);
  return parse(row?.value)?.key ?? null;
}
