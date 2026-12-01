import { eq, inArray, like } from "drizzle-orm";
import { expect, type Page } from "@playwright/test";
import { openLocalDb } from "../../scripts/local-db";
import { hashPassword } from "../../server/security/crypto";
import {
  roleAssignments,
  roles,
  users,
  rateLimits,
  productTranslations,
  products,
  customers,
} from "../../db/schema";


export const E2E_PASSWORD = "e2e long test password 42";
export const E2E_EMAIL_PREFIX = "e2e-";

export type TestStaff = { email: string };

/** Creates a staff user directly in the dev database (test fixture; never touches production). */
export async function makeStaff(
  label: string,
  roleKey: string,
  branchId: string | null = null,
): Promise<TestStaff> {
  const { db, close } = await openLocalDb();
  try {
    const email = `${E2E_EMAIL_PREFIX}${label}@shrouk.test`;
    await db.delete(users).where(eq(users.email, email));
    const [u] = await db
      .insert(users)
      .values({
        email,
        displayName: `E2E ${label}`,
        passwordHash: await hashPassword(E2E_PASSWORD),
      })
      .returning({ id: users.id });
    const [r] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey));
    await db.insert(roleAssignments).values({ userId: u!.id, roleId: r!.id, branchId });
    await db.delete(rateLimits);
    return { email };
  } finally {
    await close();
  }
}

export async function cleanup(): Promise<void> {
  const { db, close } = await openLocalDb();
  try {
    await db.delete(users).where(like(users.email, `${E2E_EMAIL_PREFIX}%`));
    await db.delete(customers).where(like(customers.email, `${E2E_EMAIL_PREFIX}%`));
    const ids = await db
      .select({ id: productTranslations.productId })
      .from(productTranslations)
      .where(like(productTranslations.slug, "e2e-%"));
    if (ids.length)
      await db.delete(products).where(
        inArray(
          products.id,
          ids.map((i) => i.id),
        ),
      );
    await db.delete(rateLimits);
  } finally {
    await close();
  }
}

export async function loginAsStaff(page: Page, staff: TestStaff, lang: "ar" | "en" = "en"): Promise<void> {
  await page.goto(`/${lang}/admin/login`);
  await page.waitForSelector("html[data-hydrated]");
  await page.getByLabel(/Email|البريد/).fill(staff.email);
  await page.getByLabel(/Password|كلمة المرور/).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: /Sign in|تسجيل الدخول/ }).click();
  await expect(page).toHaveURL(new RegExp(`/${lang}/admin$`));
  // The sign-in cookie must last the full 12-hour session.
  const cookie = (await page.context().cookies()).find((c) => c.name === "shrouk_staff");
  expect(cookie && cookie.expires * 1000 - Date.now()).toBeGreaterThan(11 * 3600_000);
}

/** 1x1 transparent PNG. */
export const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
