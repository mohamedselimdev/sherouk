import { describe, expect, it } from "vitest";
import { hasPlainFirstSegment, httpsUpgrade } from "../../server/http/path";
import { readCookie } from "../../server/http/session";
import {
  hashPassword,
  randomToken,
  safeEqual,
  verifyPassword,
} from "../../server/security/crypto";

describe("passwords", () => {
  it("verifies the right password and rejects wrong ones", async () => {
    const hash = await hashPassword("a long enough passphrase");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("a long enough passphrase", hash)).toBe(true);
    expect(await verifyPassword("a long enough passphrasf", hash)).toBe(false);
  });
  it("salts every hash and rejects malformed stored values", async () => {
    expect(await hashPassword("same same same")).not.toBe(await hashPassword("same same same"));
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });
});

describe("helpers", () => {
  it("random tokens are unique and url-safe; safeEqual is exact", () => {
    expect(randomToken()).not.toBe(randomToken());
    expect(randomToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("request hardening", () => {
  it("rejects first segments that would decode into another host", () => {
    for (const p of ["/%2Fevil.example/admin", "/%5Cevil.example/account", "//evil.example/admin", "/%61r/admin"])
      expect(hasPlainFirstSegment(p)).toBe(false);
    for (const p of ["/", "/ar", "/en/admin/orders", "/ar.data", "/_root.data", "/__manifest", "/sitemap.xml", "/media/a.webp"])
      expect(hasPlainFirstSegment(p)).toBe(true);
  });

  it("moves plain http requests to https and keeps the path and query", () => {
    expect(httpsUpgrade("http://shop.test/ar/shop?q=a")).toBe("https://shop.test/ar/shop?q=a");
    expect(httpsUpgrade("https://shop.test/ar")).toBeNull();
  });

  it("treats a malformed cookie as absent", () => {
    const request = new Request("https://shop.test/", { headers: { cookie: "shrouk_customer=%; ok=a%20b" } });
    expect(readCookie(request, "shrouk_customer")).toBeUndefined();
    expect(readCookie(request, "ok")).toBe("a b");
  });
});
