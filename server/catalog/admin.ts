import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db";
import { atomically, guard, isUniqueViolation } from "../atomic";
import { brands, categories, media, productTranslations, productVariants, products } from "../../db/schema";
import { audit, auditStatement } from "../audit";
import { requirePermission, type Principal } from "../auth/rbac";
import { productInput, variantInput, type ProductInput, type VariantInput } from "./schemas";

export class NotFoundError extends Error {
  constructor(what = "Not found") {
    super(what);
    this.name = "NotFoundError";
  }
}
export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}
export class ValidationFailure extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationFailure";
  }
}

async function resolveRefs(db: Db, input: ProductInput) {
  const [cat] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.key, input.categoryKey))
    .limit(1);
  if (!cat) throw new ValidationFailure("Unknown category");
  let brandId: string | null = null;
  if (input.brandKey) {
    const [b] = await db
      .select({ id: brands.id })
      .from(brands)
      .where(eq(brands.key, input.brandKey))
      .limit(1);
    if (!b) throw new ValidationFailure("Unknown brand");
    brandId = b.id;
  }
  return { categoryId: cat.id, brandId };
}

export async function createProduct(db: Db, principal: Principal, raw: unknown): Promise<{ id: string }> {
  requirePermission(principal, "catalog:write");
  const input = productInput.parse(raw);
  const refs = await resolveRefs(db, input);
  const id = crypto.randomUUID();
  try {
    await db.batch([
      db.insert(products).values({
        id,
        ...refs,
        frameShape: input.frameShape ?? null,
        featured: input.featured,
        createdBy: principal.userId,
      }),
      db.insert(productTranslations).values({ productId: id, locale: "ar", ...input.ar }),
      db.insert(productTranslations).values({ productId: id, locale: "en", ...input.en }),
      auditStatement(db, {
        actorId: principal.userId,
        action: "catalog.product_created",
        entityType: "product",
        entityId: id,
      }),
    ]);
    return { id };
  } catch (e) {
    if (isUniqueViolation(e)) throw new ConflictError("Slug already used");
    throw e;
  }
}

export async function updateProduct(db: Db, principal: Principal, id: string, raw: unknown): Promise<void> {
  requirePermission(principal, "catalog:write");
  const input = productInput.parse(raw);
  const refs = await resolveRefs(db, input);
  const [row] = await db.select({ id: products.id }).from(products).where(eq(products.id, id)).limit(1);
  if (!row) throw new NotFoundError("Product not found");
  const translation = (locale: "ar" | "en") =>
    db
      .update(productTranslations)
      .set(input[locale])
      .where(and(eq(productTranslations.productId, id), eq(productTranslations.locale, locale)));
  try {
    await db.batch([
      db
        .update(products)
        .set({
          ...refs,
          frameShape: input.frameShape ?? null,
          featured: input.featured,
          updatedAt: new Date(),
        })
        .where(eq(products.id, id)),
      translation("ar"),
      translation("en"),
      auditStatement(db, {
        actorId: principal.userId,
        action: "catalog.product_updated",
        entityType: "product",
        entityId: id,
      }),
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) throw new ConflictError("Slug already used");
    throw e;
  }
}

/** Publishing needs at least one live variant with a price; archived products leave the storefront at once. */
export async function setProductStatus(
  db: Db,
  principal: Principal,
  id: string,
  status: "draft" | "published" | "archived",
): Promise<void> {
  requirePermission(principal, "catalog:publish");
  const sellable = and(eq(productVariants.productId, id), isNull(productVariants.archivedAt));
  await atomically(db, async () => {
    if (status === "published") {
      const [v] = await db.select({ id: productVariants.id }).from(productVariants).where(sellable).limit(1);
      if (!v) throw new ValidationFailure("A product needs at least one active variant before publishing");
    }
    const [row] = await db.select({ id: products.id }).from(products).where(eq(products.id, id)).limit(1);
    if (!row) throw new NotFoundError("Product not found");
    return {
      statements: [
        ...(status === "published"
          ? [guard(db, sql`exists (select 1 from ${productVariants} where ${sellable})`)]
          : []),
        db
          .update(products)
          .set({ status, updatedAt: new Date(), publishedAt: status === "published" ? new Date() : undefined })
          .where(eq(products.id, id)),
        auditStatement(db, {
          actorId: principal.userId,
          action: `catalog.product_${status}`,
          entityType: "product",
          entityId: id,
        }),
      ],
      result: undefined,
    };
  });
}

export async function addVariant(
  db: Db,
  principal: Principal,
  productId: string,
  raw: unknown,
): Promise<{ id: string }> {
  requirePermission(principal, "catalog:write");
  requirePermission(principal, "catalog:price");
  const input: VariantInput = variantInput.parse(raw);
  const [p] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);
  if (!p) throw new NotFoundError("Product not found");
  const id = crypto.randomUUID();
  try {
    await db.batch([
      db.insert(productVariants).values({
        id,
        productId,
        sku: input.sku,
        colorKey: input.colorKey,
        pricePiasters: input.pricePiasters,
        compareAtPiasters: input.compareAtPiasters ?? null,
        sortOrder: input.sortOrder,
      }),
      auditStatement(db, {
        actorId: principal.userId,
        action: "catalog.variant_created",
        entityType: "variant",
        entityId: id,
        detail: `sku=${input.sku} price=${input.pricePiasters}`,
      }),
    ]);
    return { id };
  } catch (e) {
    if (isUniqueViolation(e)) throw new ConflictError("SKU already exists");
    throw e;
  }
}

/** A price change needs `catalog:price` and is audited with the old and new value. */
export async function updateVariant(
  db: Db,
  principal: Principal,
  variantId: string,
  raw: unknown,
): Promise<void> {
  requirePermission(principal, "catalog:write");
  const input = variantInput.parse(raw);
  try {
    await atomically(db, async () => {
      const [before] = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.id, variantId))
        .limit(1);
      if (!before) throw new NotFoundError("Variant not found");
      const priceChanged =
        before.pricePiasters !== input.pricePiasters ||
        (before.compareAtPiasters ?? null) !== (input.compareAtPiasters ?? null);
      if (priceChanged) requirePermission(principal, "catalog:price");
      return {
        statements: [
          // The permission check and the audit line rest on these old prices: re-plan if they moved.
          guard(
            db,
            sql`exists (select 1 from ${productVariants} where ${productVariants.id} = ${variantId} and ${productVariants.pricePiasters} = ${before.pricePiasters} and ${productVariants.compareAtPiasters} is ${before.compareAtPiasters})`,
          ),
          db
            .update(productVariants)
            .set({
              sku: input.sku,
              colorKey: input.colorKey,
              pricePiasters: input.pricePiasters,
              compareAtPiasters: input.compareAtPiasters ?? null,
              sortOrder: input.sortOrder,
            })
            .where(eq(productVariants.id, variantId)),
          auditStatement(db, {
            actorId: principal.userId,
            action: priceChanged ? "catalog.price_changed" : "catalog.variant_updated",
            entityType: "variant",
            entityId: variantId,
            detail: priceChanged ? `price ${before.pricePiasters}->${input.pricePiasters}` : undefined,
          }),
        ],
        result: undefined,
      };
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new ConflictError("SKU already exists");
    throw e;
  }
}

export async function archiveVariant(db: Db, principal: Principal, variantId: string): Promise<void> {
  requirePermission(principal, "catalog:write");
  const [row] = await db
    .update(productVariants)
    .set({ archivedAt: new Date() })
    .where(eq(productVariants.id, variantId))
    .returning({ id: productVariants.id });
  if (!row) throw new NotFoundError("Variant not found");
  await audit(db, {
    actorId: principal.userId,
    action: "catalog.variant_archived",
    entityType: "variant",
    entityId: variantId,
  });
}

export type AdminProductRow = {
  id: string;
  status: "draft" | "published" | "archived";
  category: string;
  nameAr: string;
  nameEn: string;
  minPrice: number | null;
  variants: number;
  updatedAt: Date;
};

export async function listAdminProducts(db: Db, principal: Principal): Promise<AdminProductRow[]> {
  requirePermission(principal, "catalog:read");
  const rows = await db
    .select({
      id: products.id,
      status: products.status,
      category: categories.key,
      updatedAt: products.updatedAt,
      nameAr: sql<string>`max(${productTranslations.name}) filter (where ${productTranslations.locale} = 'ar')`,
      nameEn: sql<string>`max(${productTranslations.name}) filter (where ${productTranslations.locale} = 'en')`,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .innerJoin(productTranslations, eq(productTranslations.productId, products.id))
    .groupBy(products.id, categories.key)
    .orderBy(desc(products.updatedAt));
  // Every product is listed, so no id filter: D1 caps a query at 100 bound values.
  const vs = await db
    .select({ productId: productVariants.productId, price: productVariants.pricePiasters })
    .from(productVariants)
    .where(isNull(productVariants.archivedAt));
  return rows.map((r) => {
    const mine = vs.filter((v) => v.productId === r.id);
    return {
      ...r,
      minPrice: mine.length ? Math.min(...mine.map((v) => v.price)) : null,
      variants: mine.length,
    };
  });
}

export async function getAdminProduct(db: Db, principal: Principal, id: string) {
  requirePermission(principal, "catalog:read");
  const [p] = await db
    .select({ p: products, categoryKey: categories.key, brandKey: brands.key })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(brands, eq(brands.id, products.brandId))
    .where(eq(products.id, id))
    .limit(1);
  if (!p) throw new NotFoundError("Product not found");
  const [translations, variants, images] = await Promise.all([
    db.select().from(productTranslations).where(eq(productTranslations.productId, id)),
    db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, id))
      .orderBy(asc(productVariants.sortOrder)),
    db.select().from(media).where(eq(media.productId, id)).orderBy(asc(media.sortOrder)),
  ]);
  return { ...p.p, categoryKey: p.categoryKey, brandKey: p.brandKey, translations, variants, images };
}

export async function attachMedia(
  db: Db,
  principal: Principal,
  productId: string,
  file: { r2Key: string; contentType: string; bytes: number; altAr?: string; altEn?: string },
): Promise<{ id: string }> {
  requirePermission(principal, "media:upload");
  const [p] = await db.select({ id: products.id }).from(products).where(eq(products.id, productId)).limit(1);
  if (!p) throw new NotFoundError("Product not found");
  const [m] = await db
    .insert(media)
    .values({
      productId,
      ...file,
      uploadedBy: principal.userId,
      sortOrder: sql`(select coalesce(max(sort_order), -1) + 1 from media where product_id = ${productId})`,
    })
    .returning({ id: media.id });
  await audit(db, {
    actorId: principal.userId,
    action: "media.uploaded",
    entityType: "product",
    entityId: productId,
    detail: `${file.contentType} ${file.bytes}b`,
  });
  return { id: m!.id };
}

export async function removeMedia(db: Db, principal: Principal, mediaId: string): Promise<string> {
  requirePermission(principal, "media:upload");
  const [m] = await db
    .delete(media)
    .where(eq(media.id, mediaId))
    .returning({ r2Key: media.r2Key, productId: media.productId });
  if (!m) throw new NotFoundError("Media not found");
  await audit(db, {
    actorId: principal.userId,
    action: "media.removed",
    entityType: "product",
    entityId: m.productId ?? undefined,
  });
  return m.r2Key;
}
