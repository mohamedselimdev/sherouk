import { describe, expect, it } from "vitest";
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
