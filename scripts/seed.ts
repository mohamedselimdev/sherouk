/**
 * Idempotent development seed: roles/permissions, starter catalog, branches and the first HQ admin.
 *   Re-running refreshes seeded photos, branch texts and article bodies.
 *   Targets the local D1 database used by `npm run dev`.
 *   SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD  from .dev.vars; the admin is only created if no staff exist
 * Never run against production: the starter catalog is not real stock.
 */
import { readFileSync, existsSync } from "node:fs";
import { and, eq, inArray, like } from "drizzle-orm";
import { openLocalDb } from "./local-db";
import { ROLE_DEFS, syncRolesAndPermissions } from "../server/auth/rbac";
import { hashPassword } from "../server/security/crypto";
import {
  branchHours,
  branchTranslations,
  branches,
  categories,
  categoryTranslations,
  media,
  productTranslations,
  productVariants,
  products,
  roleAssignments,
  roles,
  users,
} from "../db/schema";
import { branchInventory, coupons, posts, shippingRates, stockMovements } from "../db/schema";
import { GOVERNORATES } from "../server/fulfillment/governorates";
import { POSTS } from "../app/demo/data";
import { DEMO_BRANCHES, DEMO_CATEGORIES, DEMO_PRODUCTS } from "../db/seed/demo-catalog";

function devVar(name: string): string | undefined {
  if (process.env[name]) return process.env[name];
  if (!existsSync(".dev.vars")) return undefined;
  const line = readFileSync(".dev.vars", "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${name}=`));
  return line
    ?.slice(name.length + 1)
    .trim()
    .replace(/^"|"$/g, "");
}


const { db, close } = await openLocalDb();
await syncRolesAndPermissions(db);

for (const c of DEMO_CATEGORIES) {
  const [row] = await db
    .insert(categories)
    .values({ key: c.key, sortOrder: c.sortOrder })
    .onConflictDoNothing()
    .returning({ id: categories.id });
  if (row)
    await db.insert(categoryTranslations).values([
      { categoryId: row.id, locale: "ar", ...c.ar },
      { categoryId: row.id, locale: "en", ...c.en },
    ]);
}

for (const p of DEMO_PRODUCTS) {
  const [cat] = await db.select({ id: categories.id }).from(categories).where(eq(categories.key, p.category));
  const exists = await db
    .select({ id: productTranslations.productId })
    .from(productTranslations)
    .where(eq(productTranslations.slug, p.slug))
    .limit(1);
  // media.r2_key is unique and some products share a photo, so the slug makes each key distinct.
  const imageKey = `${p.image}?p=${p.slug}`;
  if (exists.length) {
    // Keep seeded product photos current; uploaded R2 images are never touched.
    await db
      .update(media)
      .set({ r2Key: imageKey })
      .where(and(eq(media.productId, exists[0]!.id), like(media.r2Key, "static:%")));
    continue;
  }
  const [row] = await db
    .insert(products)
    .values({
      categoryId: cat!.id,
      status: "published",
      frameShape: p.shape,
      featured: !!p.featured,
      publishedAt: new Date(),
    })
    .returning({ id: products.id });
  await db.insert(productTranslations).values([
    { productId: row!.id, locale: "ar", name: p.ar.name, subtitle: p.ar.sub, slug: p.slug },
    { productId: row!.id, locale: "en", name: p.en.name, subtitle: p.en.sub, slug: p.slug },
  ]);
  await db.insert(productVariants).values(
    p.colors.map((colorKey, i) => ({
      productId: row!.id,
      sku: `DEMO-${p.slug.toUpperCase()}-${colorKey.toUpperCase()}`.slice(0, 40),
      colorKey,
      pricePiasters: p.price * 100,
      compareAtPiasters: p.oldPrice ? p.oldPrice * 100 : null,
      sortOrder: i,
    })),
  );
  await db.insert(media).values({
    productId: row!.id,
    r2Key: imageKey,
    contentType: "image/webp",
    bytes: 1,
    altAr: p.ar.name,
    altEn: p.en.name,
  });
}

for (const b of DEMO_BRANCHES) {
  const [row] = await db
    .insert(branches)
    .values({ slug: b.slug, phone: b.phone, verified: false })
    .onConflictDoNothing()
    .returning({ id: branches.id });
  if (!row) {
    const [old] = await db.select({ id: branches.id }).from(branches).where(eq(branches.slug, b.slug));
    for (const locale of ["ar", "en"] as const)
      await db
        .update(branchTranslations)
        .set(b[locale])
        .where(and(eq(branchTranslations.branchId, old!.id), eq(branchTranslations.locale, locale)));
    continue;
  }
  await db.insert(branchTranslations).values([
    { branchId: row.id, locale: "ar", ...b.ar },
    { branchId: row.id, locale: "en", ...b.en },
  ]);
  await db.insert(branchHours).values(
    Array.from({ length: 7 }, (_, weekday) => ({
      branchId: row.id,
      weekday,
      opensAt: "10:00",
      closesAt: "23:00",
      closed: false,
    })),
  );
}

// Demo commerce data: shipping rates (placeholder fees, pending business input), online fulfilment, stock, a demo coupon.
await db
  .update(branches)
  .set({ fulfilsOnline: true, pickupEnabled: true })
  .where(
    inArray(
      branches.slug,
      DEMO_BRANCHES.map((b) => b.slug),
    ),
  );
for (const g of GOVERNORATES) {
  await db
    .insert(shippingRates)
    .values({
      governorate: g.key,
      feePiasters: g.key === "cairo" || g.key === "giza" ? 7000 : 10000,
      freeOverPiasters: 500000,
    })
    .onConflictDoNothing();
}
const demoBranchRows = await db
  .select({ id: branches.id })
  .from(branches)
  .where(
    inArray(
      branches.slug,
      DEMO_BRANCHES.map((x) => x.slug),
    ),
  );
const demoVariants = await db.select({ id: productVariants.id }).from(productVariants);
for (const branch of demoBranchRows) {
  for (const v of demoVariants) {
    const inserted = await db
      .insert(branchInventory)
      .values({ branchId: branch.id, variantId: v.id, onHand: 20 })
      .onConflictDoNothing()
      .returning({ id: branchInventory.variantId });
    if (inserted.length)
      await db.insert(stockMovements).values({
        branchId: branch.id,
        variantId: v.id,
        type: "receipt",
        quantity: 20,
        reason: "demo opening stock",
      });
  }
}
const SAMPLE_BODY = {
  ar: "اختيار النظارة المناسبة يبدأ بمعرفة شكل وجهك واحتياجك اليومي. فريق شروق في الفروع يساعدك تجرب الإطارات وتختار العدسة الأنسب لك. ولقياس النظر بدقة، راجع طبيب العيون دائمًا.",
  en: "Choosing the right eyewear starts with your face shape and your daily routine. The SHROUK team in our branches helps you try frames and pick the right lenses. For an accurate prescription, always see an eye doctor.",
};
for (const post of POSTS) {
  await db
    .insert(posts)
    .values({
      slugAr: post.slug,
      slugEn: post.slug,
      category: post.category,
      coverImage: post.image,
      titleAr: post.title.ar,
      titleEn: post.title.en,
      excerptAr: post.excerpt.ar,
      excerptEn: post.excerpt.en,
      bodyAr: SAMPLE_BODY.ar,
      bodyEn: SAMPLE_BODY.en,
      status: "published",
      publishedAt: new Date(),
    })
    .onConflictDoNothing();
  await db
    .update(posts)
    .set({ coverImage: post.image, bodyAr: SAMPLE_BODY.ar, bodyEn: SAMPLE_BODY.en })
    .where(eq(posts.slugAr, post.slug));
}
await db.insert(coupons).values({ code: "WELCOME10", type: "percent", value: 1000 }).onConflictDoNothing();

const existingStaff = await db.select({ id: users.id }).from(users).limit(1);
const email = devVar("SEED_ADMIN_EMAIL");
const password = devVar("SEED_ADMIN_PASSWORD");
if (!existingStaff.length && email && password) {
  const [u] = await db
    .insert(users)
    .values({
      email: email.toLowerCase(),
      displayName: "HQ Admin",
      passwordHash: await hashPassword(password),
    })
    .returning({ id: users.id });
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, "hq_admin"));
  await db.insert(roleAssignments).values({ userId: u!.id, roleId: role!.id });
  console.log(`created HQ admin ${email} (MFA is enrolled at first login)`);
} else if (!existingStaff.length) {
  console.log(
    "no staff exist and SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD are not set: run `npm run dev:init` first",
  );
}

console.log(
  `seed ok: ${Object.keys(ROLE_DEFS).length} roles, ${DEMO_CATEGORIES.length} categories, ${DEMO_PRODUCTS.length} products`,
);
await close();
