import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { NOW_MS, bool, id, oneOf, timestamp } from "./columns";
import { users } from "./identity";

export const productStatus = ["draft", "published", "archived"] as const;

export const categories = sqliteTable("categories", {
  id: id(),
  key: text("key").notNull().unique(),
  sortOrder: integer("sort_order").notNull().default(0),
  archivedAt: timestamp("archived_at"),
});

export const categoryTranslations = sqliteTable(
  "category_translations",
  {
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    name: text("name").notNull(),
    blurb: text("blurb"),
  },
  (t) => [
    primaryKey({ columns: [t.categoryId, t.locale] }),
    check("cat_tr_locale_chk", sql`${t.locale} in ('ar','en')`),
  ],
);

export const brands = sqliteTable("brands", {
  id: id(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  archivedAt: timestamp("archived_at"),
});

export const products = sqliteTable(
  "products",
  {
    id: id(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    brandId: text("brand_id").references(() => brands.id, { onDelete: "set null" }),
    status: text("status", { enum: productStatus }).notNull().default("draft"),
    frameShape: text("frame_shape"),
    featured: bool("featured").notNull().default(false),
    publishedAt: timestamp("published_at"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().default(NOW_MS),
    updatedAt: timestamp("updated_at").notNull().default(NOW_MS),
  },
  (t) => [
    oneOf("products_status_chk", t.status, productStatus),
    index("products_category_idx").on(t.categoryId, t.status),
    check(
      "products_shape_chk",
      sql`${t.frameShape} is null or ${t.frameShape} in ('round','square','aviator','cat-eye','sport')`,
    ),
  ],
);

export const productTranslations = sqliteTable(
  "product_translations",
  {
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    name: text("name").notNull(),
    subtitle: text("subtitle"),
    description: text("description"),
    slug: text("slug").notNull(),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.locale] }),
    uniqueIndex("product_tr_slug_uq").on(t.locale, t.slug),
    check("product_tr_locale_chk", sql`${t.locale} in ('ar','en')`),
  ],
);

/** Money is integer piasters (1 EGP = 100). Never floats. */
export const productVariants = sqliteTable(
  "product_variants",
  {
    id: id(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text("sku").notNull().unique(),
    colorKey: text("color_key").notNull(),
    pricePiasters: integer("price_piasters").notNull(),
    compareAtPiasters: integer("compare_at_piasters"),
    sortOrder: integer("sort_order").notNull().default(0),
    archivedAt: timestamp("archived_at"),
  },
  (t) => [
    index("variants_product_idx").on(t.productId),
    check("variants_price_chk", sql`${t.pricePiasters} >= 0`),
    check(
      "variants_compare_chk",
      sql`${t.compareAtPiasters} is null or ${t.compareAtPiasters} > ${t.pricePiasters}`,
    ),
  ],
);

export const media = sqliteTable(
  "media",
  {
    id: id(),
    productId: text("product_id").references(() => products.id, { onDelete: "cascade" }),
    /** Random object key in R2; never derived from the uploaded filename. */
    r2Key: text("r2_key").notNull().unique(),
    contentType: text("content_type").notNull(),
    bytes: integer("bytes").notNull(),
    altAr: text("alt_ar"),
    altEn: text("alt_en"),
    sortOrder: integer("sort_order").notNull().default(0),
    uploadedBy: text("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().default(NOW_MS),
  },
  (t) => [index("media_product_idx").on(t.productId), check("media_bytes_chk", sql`${t.bytes} > 0`)],
);
