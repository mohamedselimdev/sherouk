import { eq, like } from "drizzle-orm";
import { expect, test } from "@playwright/test";
import { branches, coupons, posts, rateLimits, supportTickets } from "../../db/schema";
import { openLocalDb } from "../../scripts/local-db";
import { createOrder } from "../../server/orders/service";
import { cleanup, loginAsStaff, makeStaff, type TestStaff } from "./support";
import { resetOrdersAndStock, seededProduct } from "./orders-support";

test.describe.configure({ mode: "serial" });

let hq: TestStaff;
let finance: TestStaff;
let support: TestStaff;
let managerZamalek: TestStaff;
let zamalek: string;
let nasr: string;

test.beforeAll(async () => {
  await cleanup();
  {
    const { db, close } = await openLocalDb();
    await db.delete(rateLimits).where(like(rateLimits.key, "ticket:%"));
    await close();
  }
  await resetOrdersAndStock();
  const { db, close } = await openLocalDb();
  try {
    zamalek = (
      await db.select({ id: branches.id }).from(branches).where(eq(branches.slug, "demo-zamalek"))
    )[0]!.id;
    nasr = (
      await db.select({ id: branches.id }).from(branches).where(eq(branches.slug, "demo-nasr-city"))
    )[0]!.id;
    const product = await seededProduct("classic-sunglasses");
    const variantId = product.colors[0]!.variantId;
    const order = (pickupBranch: string, name: string) => ({
      idempotencyKey: `e2e-modules-${name}-${Date.now()}-abcdef`,
      lines: [{ variantId, quantity: 1 }],
      contact: { name, phone: "01012345678" },
      delivery: { method: "pickup", branchId: pickupBranch },
      paymentMethod: "cod",
      locale: "en",
    });
    await createOrder(db, order(zamalek, "E2E Zamalek Buyer"), { allowCod: true });
    await createOrder(db, order(nasr, "E2E Nasr Buyer"), { allowCod: true });
  } finally {
    await close();
  }
  hq = await makeStaff("mod-hq", "hq_admin");
  finance = await makeStaff("mod-fin", "finance");
  support = await makeStaff("mod-sup", "customer_support");
  managerZamalek = await makeStaff("mod-mgr", "branch_manager", zamalek);
});
test.afterAll(async () => {
  const { db, close } = await openLocalDb();
  try {
    await db.delete(posts).where(like(posts.slugEn, "e2e-post-%"));
    await db.delete(supportTickets).where(like(supportTickets.message, "E2E contact%"));
    await db.delete(rateLimits).where(like(rateLimits.key, "ticket:%"));
    await db.delete(coupons).where(like(coupons.code, "E2E%"));
  } finally {
    await close();
  }
  await resetOrdersAndStock();
  await cleanup();
});

test("the dashboard shows real figures from the database, not constants", async ({ page }) => {
  await loginAsStaff(page, hq);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByText("Figures cover online orders only")).toBeVisible();
  await expect(page.getByText("Not available: needs analytics data")).toBeVisible();
  // Two COD orders exist (one per branch) and nothing is collected yet.
  await expect(page.locator("main li", { hasText: "Paid orders:" })).toContainText("2");
  await expect(page.getByText("Collected: EGP 0")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Branch performance" })).toBeVisible();
  await page.getByRole("link", { name: "Last 7 days" }).click();
  await expect(page).toHaveURL(/days=7/);
});

test("a branch manager sees only their own branch in orders, branches and the dashboard", async ({
  page,
}) => {
  await loginAsStaff(page, managerZamalek);
  await expect(page.locator("main li", { hasText: "Paid orders:" })).toContainText("1");
  await page.goto("/en/admin/orders");
  await expect(page.locator("main ul li a")).toHaveCount(1);
  await expect(page.getByText("E2E Zamalek Buyer")).toBeVisible();
  await expect(page.getByText("E2E Nasr Buyer")).toHaveCount(0);
  await page.goto("/en/admin/branches");
  await expect(page.locator("main form")).toHaveCount(1);
  // No finance, audit or staff areas for this role (server answers 403, not just a hidden link).
  for (const path of ["/en/admin/finance", "/en/admin/audit", "/en/admin/staff", "/en/admin/finance.csv"]) {
    expect((await page.goto(path))?.status()).toBe(403);
  }
});

test("branch edits are saved for the own branch and refused for another", async ({ page }) => {
  await loginAsStaff(page, managerZamalek);
  await page.goto("/en/admin/branches");
  await page.waitForSelector("html[data-hydrated]");
  await page.getByLabel("Branch phone").fill("+20 10 0000 7777");
  await page.getByLabel("Sunday Opens").fill("09:30");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await page.reload();
  await expect(page.getByLabel("Branch phone")).toHaveValue("+20 10 0000 7777");

  // A hand-built request for another branch is refused by the server.
  const csrf = await page.locator('input[name="_csrf"]').first().inputValue();
  const res = await page.request.post("/en/admin/branches", {
    form: { _csrf: csrf, branchId: nasr, phone: "+20 10 0000 9999", pickupEnabled: "on" },
    headers: { origin: "http://localhost:5173" },
  });
  expect(res.status()).toBeLessThan(500);
  const { db, close } = await openLocalDb();
  try {
    const [b] = await db.select().from(branches).where(eq(branches.id, nasr));
    expect(b!.phone).toBe("+20 10 0000 0002");
  } finally {
    await close();
  }
});

test("company staff add a branch, it shows on the site, and removing it hides it", async ({ page }) => {
  const name = `E2E Branch ${Date.now()}`;
  await loginAsStaff(page, hq);
  await page.goto("/en/admin/branches");
  await page.waitForSelector("html[data-hydrated]");
  await page.locator("summary", { hasText: "Add branch" }).click();
  for (const [label, value] of [
    ["Branch name (Arabic)", name],
    ["Branch name (English)", name],
    ["City (Arabic)", "Giza"],
    ["City (English)", "Giza"],
    ["Address (Arabic)", "Test street"],
    ["Address (English)", "Test street"],
  ] as const) {
    await page.getByLabel(label).fill(value);
  }
  await page.getByRole("button", { name: "Add branch" }).click();
  const card = page.locator("main > div li, main ul > li", { hasText: `Confirm removing ${name}` }).first();
  await expect(card).toBeAttached();
  await page.goto("/en/branches");
  await expect(page.getByRole("heading", { name })).toBeAttached();
  await page.goto("/en/admin/branches");
  await page.waitForSelector("html[data-hydrated]");
  await card.locator("summary", { hasText: "Remove branch" }).click();
  await page.getByRole("button", { name: `Confirm removing ${name}` }).click();
  await expect(page.getByRole("button", { name: `Confirm removing ${name}` })).toHaveCount(0);
  await page.goto("/en/branches");
  await expect(page.getByText(name)).toHaveCount(0);
  const { db, close } = await openLocalDb();
  try {
    await db.delete(branches).where(like(branches.slug, "branch-%"));
  } finally {
    await close();
  }
});

test("finance: summary, CSV export with a header row, and the export lands in the audit log", async ({
  page,
}) => {
  await loginAsStaff(page, finance);
  await page.goto("/en/admin/finance");
  await expect(page.getByRole("heading", { name: "Finance" })).toBeVisible();
  await expect(page.getByText("Cash due on delivery (not yet collected)")).toBeVisible();
  const csv = await page.request.get("/en/admin/finance.csv?days=30");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(csv.headers()["content-disposition"]).toContain("attachment");
  expect(await csv.text()).toContain("date_cairo,order,type,method,amount_egp,reference");
  await page.getByRole("link", { name: "Audit log" }).click();
  await expect(page.getByText("finance.export").first()).toBeVisible();
  await page.getByPlaceholder("Filter by action (e.g. catalog.)").fill("finance.");
  await page.getByRole("button", { name: "Action" }).click();
  await expect(page.locator("main li").first()).toContainText("finance.export");
});

test("support can read customers but not finance or the audit log", async ({ page }) => {
  await loginAsStaff(page, support);
  expect((await page.goto("/en/admin/customers"))?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Customers" })).toBeVisible();
  expect((await page.goto("/en/admin/finance"))?.status()).toBe(403);
  expect((await page.goto("/en/admin/audit"))?.status()).toBe(403);
});

test("arabic admin pages render right-to-left with translated labels", async ({ page }) => {
  await loginAsStaff(page, hq, "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "نظرة عامة" })).toBeVisible();
  await page.goto("/ar/admin/finance");
  await expect(page.getByRole("heading", { name: "المالية" })).toBeVisible();
});

test("coupons: created in the admin, duplicates refused, disabled, and hidden from support", async ({
  page,
}) => {
  const code = `E2E${Date.now().toString().slice(-6)}`;
  await loginAsStaff(page, hq);
  await page.getByRole("link", { name: "Coupons" }).click();
  await expect(page.getByRole("heading", { name: "Coupons" })).toBeVisible();
  const add = async () => {
    await page.getByLabel("Code").fill(code);
    await page.getByLabel("Value (% or EGP)").fill("15");
    await page.getByRole("button", { name: "Add coupon" }).click();
  };
  await add();
  await expect(page.locator("main li").filter({ hasText: code })).toContainText("15%");
  await add();
  await expect(page.getByText("That code already exists.")).toBeVisible();
  await page.locator("main li").filter({ hasText: code }).getByRole("button", { name: "Disable" }).click();
  await expect(
    page.locator("main li").filter({ hasText: code }).getByRole("button", { name: "Enable" }),
  ).toBeVisible();

  await page.context().clearCookies();
  await loginAsStaff(page, support);
  expect((await page.goto("/en/admin/coupons"))?.status()).toBe(403);
});

test("blog: an editor drafts a post, it stays hidden until published, then shows as plain text", async ({
  page,
  browser,
}) => {
  const stamp = Date.now().toString().slice(-6);
  const slug = `e2e-post-${stamp}`;
  await loginAsStaff(page, hq);
  await page.getByRole("link", { name: "Blog", exact: true }).click();
  const fill = async (label: string, area: "Arabic version" | "English version", value: string) =>
    page.getByRole("group", { name: area }).getByLabel(label, { exact: true }).fill(value);
  await fill("Title", "Arabic version", "مقال اختبار");
  await fill("URL slug", "Arabic version", `مقال-${stamp}`);
  await fill("Short summary", "Arabic version", "ملخص");
  await fill("Text (paragraphs separated by a blank line)", "Arabic version", "فقرة");
  await fill("Title", "English version", "E2E post");
  await fill("URL slug", "English version", slug);
  await fill("Short summary", "English version", "Summary");
  await fill(
    "Text (paragraphs separated by a blank line)",
    "English version",
    "First paragraph\n\n<script>window.__xss=1</script>",
  );
  await page.getByRole("button", { name: "Add post" }).click();
  await expect(page.getByRole("heading", { name: "E2E post" })).toBeVisible();

  const visitor = await browser.newContext();
  const anon = await visitor.newPage();
  expect((await anon.goto(`/en/blog/${slug}`))?.status()).toBe(404);

  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible();

  expect((await anon.goto(`/en/blog/${slug}`))?.status()).toBe(200);
  await expect(anon.getByRole("heading", { name: "E2E post" })).toBeVisible();
  await expect(anon.getByText("<script>window.__xss=1</script>")).toBeVisible();
  expect(await anon.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  await visitor.close();
});

test("contact form: a visitor writes in, support sees the message and closes it", async ({
  page,
  browser,
}) => {
  const marker = `E2E contact ${Date.now()}`;
  const visitor = await browser.newContext();
  const v = await visitor.newPage();
  await v.goto("/en/contact");
  await v.waitForFunction(() => document.documentElement.dataset.hydrated === "true");
  await v.getByLabel("Name", { exact: true }).fill("E2E Visitor");
  await v.getByLabel(/^Phone/).fill("01012345678");
  await v.getByLabel("Your message").fill(`${marker} please call me back`);
  await v.getByRole("button", { name: "Send" }).click();
  await expect(v.getByRole("status")).toContainText(/Reference:\s*T-[A-Z2-9]{8}/);
  await visitor.close();

  await loginAsStaff(page, support);
  await page.getByRole("link", { name: "Contact messages" }).click();
  const item = page.locator("main li").filter({ hasText: marker });
  await expect(item).toBeVisible();
  await item.getByRole("button", { name: "Close" }).click();
  await expect(page.locator("main li").filter({ hasText: marker })).toHaveCount(0);
  await page.getByRole("link", { name: "Closed" }).click();
  await expect(page.locator("main li").filter({ hasText: marker })).toBeVisible();
});
