import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { ForbiddenError, loadPrincipal } from "../../server/auth/rbac";
import { EMPTY_SETTINGS, getSiteSettings, saveSiteSettings } from "../../server/settings/site";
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
