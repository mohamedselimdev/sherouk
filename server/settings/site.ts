import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db";
import { siteSettings } from "../../db/schema";
import { auditStatement } from "../audit";
import { requirePermission, type Principal } from "../auth/rbac";

const KEY = "site";
const social = (host: RegExp) =>
  z
    .string()
    .trim()
    .max(200)
    .refine(
      (v) => v === "" || (URL.canParse(v) && /^https:\/\//.test(v) && host.test(new URL(v).hostname)),
      "invalid",
    );
const text = z.string().trim().max(160);

/** An empty value means "use the built-in default", so the owner can always reset a field. */
export const siteInput = z.object({
  whatsapp: z
    .string()
    .trim()
    .regex(/^(\d{8,15})?$/),
  phone: z
    .string()
    .trim()
    .regex(/^(\+?[0-9 ]{7,20})?$/),
  instagram: social(/(^|\.)instagram\.com$/),
  facebook: social(/(^|\.)(facebook|fb)\.com$/),
  tiktok: social(/(^|\.)tiktok\.com$/),
  announcementAr: text,
  announcementEn: text,
  announcementCtaAr: text.default(""),
  announcementCtaEn: text.default(""),
  announcementLink: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === "" || (URL.canParse(v) && /^https:\/\//.test(v)), "invalid")
    .default(""),
  announcementSpeed: z.enum(["", "slow", "fast"]).default(""),
  /** "1" hides the whole strip. */
  announcementOff: z.enum(["", "1"]).default(""),
  bannerCtaAr: text.default(""),
  bannerCtaEn: text.default(""),
  /** An https address or a path on this site such as /ar/shop; empty = the shop page. */
  bannerCtaLink: z
    .string()
    .trim()
    .max(200)
    .refine(
      (v) => v === "" || /^\/(?![/\\])/.test(v) || (URL.canParse(v) && /^https:\/\//.test(v)),
      "invalid",
    )
    .default(""),
  /** "1" hides the button. */
  bannerCtaOff: z.enum(["", "1"]).default(""),
});
export type SiteSettings = z.infer<typeof siteInput>;

export const EMPTY_SETTINGS: SiteSettings = Object.fromEntries(
  Object.keys(siteInput.shape).map((k) => [k, ""]),
) as SiteSettings;

export async function getSiteSettings(db: Db): Promise<SiteSettings> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.key, KEY)).limit(1);
  if (!row) return EMPTY_SETTINGS;
  try {
    return { ...EMPTY_SETTINGS, ...siteInput.partial().parse(JSON.parse(row.value)) };
  } catch {
    return EMPTY_SETTINGS;
  }
}

export async function saveSiteSettings(db: Db, principal: Principal, raw: unknown): Promise<void> {
  requirePermission(principal, "content:write", null);
  const value = JSON.stringify(siteInput.parse(raw));
  await db.batch([
    db
      .insert(siteSettings)
      .values({ key: KEY, value })
      .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedAt: new Date() } }),
    auditStatement(db, {
      actorId: principal.userId,
      action: "settings.site.update",
      entityType: "site_settings",
      entityId: KEY,
    }),
  ]);
}
