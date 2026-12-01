import { getTableName, is } from "drizzle-orm";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/d1/migrator";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import { getPlatformProxy } from "wrangler";
import { createDb, schema, type Db } from "../../server/db";
import { syncRolesAndPermissions } from "../../server/auth/rbac";
import { hashPassword } from "../../server/security/crypto";
import { branches, branchTranslations, roleAssignments, roles, users } from "../../db/schema";

export const CFG = {
  sessionSecret: "test-session-secret-0123456789abcdef",
  mfaKey: Buffer.alloc(32, 7).toString("base64"),
};
export const TEST_PASSWORD = "correct horse battery staple";

/** A private in-memory D1 for each test file, built from the real migrations. */
const proxy = await getPlatformProxy<{ DB: D1Database }>({ persist: false });
export const db: Db = createDb(proxy.env.DB);
await migrate(db, { migrationsFolder: "db/migrations" });
export const closeDb = () => proxy.dispose();

/** Children before parents: D1 checks restricting foreign keys immediately. */
function deletionOrder(): SQLiteTable[] {
  const left = new Set(Object.values(schema as Record<string, unknown>).filter((t): t is SQLiteTable => is(t, SQLiteTable)));
  const order: SQLiteTable[] = [];
  while (left.size > 0) {
    const referenced = new Set(
      [...left].flatMap((t) =>
        getTableConfig(t)
          .foreignKeys.map((fk) => fk.reference().foreignTable)
          .filter((parent) => parent !== t)
          .map((parent) => getTableName(parent)),
      ),
    );
    const free = [...left].filter((t) => !referenced.has(getTableName(t)));
    if (free.length === 0) throw new Error("Circular foreign keys: cannot order table deletion");
    for (const t of free) {
      order.push(t);
      left.delete(t);
    }
  }
  return order;
}
const ORDER = deletionOrder();

/** Empties every table (keeps schema and migrations) and re-syncs roles/permissions. */
export async function reset(): Promise<void> {
  const [first, ...rest] = ORDER.map((t) => db.delete(t));
  await db.batch([first!, ...rest]);
  await syncRolesAndPermissions(db);
}

export async function makeBranch(slug: string): Promise<string> {
  const [b] = await db.insert(branches).values({ slug, verified: true }).returning({ id: branches.id });
  await db.insert(branchTranslations).values([
    { branchId: b!.id, locale: "ar", name: `فرع ${slug}`, city: "القاهرة", address: "عنوان تجريبي" },
    { branchId: b!.id, locale: "en", name: `Branch ${slug}`, city: "Cairo", address: "Demo address" },
  ]);
  return b!.id;
}

export async function makeStaff(
  email: string,
  roleKey: string,
  branchId: string | null = null,
): Promise<string> {
  const [u] = await db
    .insert(users)
    .values({ email, displayName: email.split("@")[0]!, passwordHash: await hashPassword(TEST_PASSWORD) })
    .returning({ id: users.id });
  const [r] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey));
  await db.insert(roleAssignments).values({ userId: u!.id, roleId: r!.id, branchId });
  return u!.id;
}
