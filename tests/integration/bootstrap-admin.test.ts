import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createHqAdmin } from "../../server/auth/bootstrap";
import { loadPrincipal } from "../../server/auth/rbac";
import { loginWithPassword } from "../../server/auth/staff";
import { users } from "../../db/schema";
import { closeDb, db, reset } from "./helpers";

beforeEach(reset);
afterAll(closeDb);

describe("HQ admin bootstrap", () => {
  const password = "a-long-test-passphrase";

  it("creates an admin who can sign in, and never overwrites the account", async () => {
    expect(await createHqAdmin(db, " Owner@Shrouk.test ", password)).toBe("owner@shrouk.test");
    const [user] = await db.select().from(users);
    const principal = await loadPrincipal(db, user!.id);
    expect(JSON.stringify([...Object.values(principal)])).toContain(user!.id);
    await expect(
      loginWithPassword(db, { email: "owner@shrouk.test", password, ip: "127.0.0.1" }),
    ).resolves.toBeTruthy();
    await expect(createHqAdmin(db, "owner@shrouk.test", `${password}-2`)).rejects.toThrow("already exists");
  });

  it("refuses a weak password and a malformed email", async () => {
    await expect(createHqAdmin(db, "owner@shrouk.test", "short")).rejects.toThrow();
    await expect(createHqAdmin(db, "not-an-email", password)).rejects.toThrow();
    expect(await db.select().from(users)).toHaveLength(0);
  });
});
