import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { ForbiddenError, loadPrincipal } from "../../server/auth/rbac";
import { EMPTY_SETTINGS, getSiteSettings, saveSiteSettings } from "../../server/settings/site";
import { getBanners, setBanner } from "../../server/settings/banners";
import { closeDb, db, makeStaff, reset } from "./helpers";

beforeEach(reset);
afterAll(closeDb);

const input = (over: Record<string, string> = {}) => ({ ...EMPTY_SETTINGS, ...over });

describe("site settings", () => {
  it("returns empty defaults before anything is saved", async () => {
    expect(await getSiteSettings(db)).toEqual(EMPTY_SETTINGS);
  });

  it("is refused without content:write", async () => {
    const support = await loadPrincipal(db, await makeStaff("sup@shrouk.test", "customer_support"));
    await expect(saveSiteSettings(db, support, input())).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("saves, overwrites and reads back for an editor", async () => {
    const ed = await loadPrincipal(db, await makeStaff("ed@shrouk.test", "content_editor"));
    await saveSiteSettings(db, ed, input({ whatsapp: "201001112223", announcementEn: "Sale" }));
    await saveSiteSettings(db, ed, input({ whatsapp: "201009998887" }));
    const s = await getSiteSettings(db);
    expect(s.whatsapp).toBe("201009998887");
    expect(s.announcementEn).toBe("");
  });

  it("controls the announcement strip: button, link, speed and hiding", async () => {
    const ed = await loadPrincipal(db, await makeStaff("ed@shrouk.test", "content_editor"));
    await saveSiteSettings(
      db,
      ed,
      input({
        announcementCtaEn: "Shop",
        announcementLink: "https://shrouk.example/sale",
        announcementSpeed: "fast",
        announcementOff: "1",
      }),
    );
    const s = await getSiteSettings(db);
    expect(s).toMatchObject({ announcementCtaEn: "Shop", announcementSpeed: "fast", announcementOff: "1" });
    await expect(
      saveSiteSettings(db, ed, input({ announcementLink: "javascript:alert(1)" })),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(saveSiteSettings(db, ed, input({ announcementSpeed: "warp" }))).rejects.toBeInstanceOf(
      ZodError,
    );
  });

  it("replaces and resets one banner slot, returning the old key", async () => {
    const ed = await loadPrincipal(db, await makeStaff("ed@shrouk.test", "content_editor"));
    const banner = (n: string) => ({ key: `products/${n.repeat(36)}.webp`, altAr: "", altEn: "Sale" });
    expect(await setBanner(db, ed, "2", banner("a"))).toBeNull();
    expect(await setBanner(db, ed, 2, banner("b"))).toBe(banner("a").key);
    expect(await getBanners(db)).toEqual([null, banner("b"), null]);
    expect(await setBanner(db, ed, 2, null)).toBe(banner("b").key);
    expect(await getBanners(db)).toEqual([null, null, null]);
    await expect(setBanner(db, ed, 4, banner("a"))).rejects.toBeInstanceOf(ZodError);
    const outside = { ...banner("a"), key: "private/x.png" };
    await expect(setBanner(db, ed, 1, outside)).rejects.toBeInstanceOf(ZodError);
  });

  it("refuses banner changes without content:write", async () => {
    const support = await loadPrincipal(db, await makeStaff("sup@shrouk.test", "customer_support"));
    await expect(setBanner(db, support, 1, null)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects non-https, wrong-host and malformed values", async () => {
    const ed = await loadPrincipal(db, await makeStaff("ed@shrouk.test", "content_editor"));
    for (const bad of <Record<string, string>[]>[
      { instagram: "http://instagram.com/x" },
      { instagram: "https://evil.example/instagram.com" },
      { facebook: "javascript:alert(1)" },
      { whatsapp: "12ab" },
    ]) {
      await expect(saveSiteSettings(db, ed, input(bad))).rejects.toBeInstanceOf(ZodError);
    }
  });
});
