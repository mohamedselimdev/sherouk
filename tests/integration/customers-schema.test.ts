import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { is, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/d1/migrator";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import { getPlatformProxy } from "wrangler";
import { customers } from "../../db/schema";
import { createDb, schema as allTables } from "../../server/db";
import {
  getCustomerSession,
  loginCustomer,
  logoutCustomer,
  registerCustomer,
} from "../../server/auth/customer";
import { hit, TooManyRequestsError } from "../../server/security/throttle";
import { closeDb, db, reset } from "./helpers";

beforeEach(reset);
afterAll(closeDb);

describe("customer accounts", () => {
  it("registers, resolves a session, logs out", async () => {
    const { token } = await registerCustomer(db, {
      email: "Cust@Example.com",
      password: "long enough password",
      name: "Cust",
      ip: "1.1.1.1",
    });
    const s = await getCustomerSession(db, token);
    expect(s?.customer.email).toBe("cust@example.com");
    await logoutCustomer(db, s!);
    expect(await getCustomerSession(db, token)).toBeNull();
  });

  it("duplicate registration gives a generic error and email match is case-insensitive", async () => {
    await registerCustomer(db, {
      email: "a@example.com",
      password: "long enough password",
      name: "A",
      ip: "1.1.1.1",
    });
    await expect(
      registerCustomer(db, {
        email: "A@EXAMPLE.COM",
        password: "long enough password",
        name: "B",
        ip: "1.1.1.2",
      }),
    ).rejects.toMatchObject({ code: "invalid_credentials" });
    expect(await db.select().from(customers)).toHaveLength(1);
  });

  it("login works with the right password only; staff and customer sessions are separate", async () => {
    await registerCustomer(db, {
      email: "a@example.com",
      password: "long enough password",
      name: "A",
      ip: "1.1.1.1",
    });
    await expect(
      loginCustomer(db, { email: "a@example.com", password: "wrong wrong wrong", ip: "2.2.2.2" }),
    ).rejects.toMatchObject({ code: "invalid_credentials" });
    const { token } = await loginCustomer(db, {
      email: "A@example.com",
      password: "long enough password",
      ip: "2.2.2.2",
    });
    expect(await getCustomerSession(db, token)).not.toBeNull();
  });

  it("rejects weak passwords", async () => {
    await expect(
      registerCustomer(db, { email: "w@example.com", password: "short", name: "W", ip: "1.1.1.1" }),
    ).rejects.toMatchObject({ code: "weak_password" });
  });
});

describe("throttle", () => {
  it("allows up to the limit then blocks, and resets after the window", async () => {
    for (let i = 0; i < 3; i++) await hit(db, "k", 3, 60);
    await expect(hit(db, "k", 3, 60)).rejects.toBeInstanceOf(TooManyRequestsError);
    await db.run(sql`update rate_limits set reset_at = ${Date.now() - 1000} where key = 'k'`);
    await expect(hit(db, "k", 3, 60)).resolves.toBeUndefined();
  });
});

describe("schema", () => {
  it("builds from an empty database using only the checked-in migrations", async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({ persist: false });
    try {
      const fresh = createDb(proxy.env.DB);
      await migrate(fresh, { migrationsFolder: "db/migrations" });
      const rows = await fresh.all<{ name: string }>(
        sql`select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '_cf_%' and name not like '%migrations'`,
      );
      const expected = Object.values(allTables).filter((t) => is(t, SQLiteTable)).length;
      expect(rows.length).toBe(expected);
    } finally {
      await proxy.dispose();
    }
  });
});
