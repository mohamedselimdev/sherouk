import type { Locale } from "~/i18n/config";
import { HREFLANG } from "~/i18n/config";

type Meta = Record<string, unknown>;

export type PageSeo = {
  /** Origin from configuration, no trailing slash. */
  siteUrl: string;
  lang: Locale;
  /** Path (starting with "/") of the same page in each language, without the origin. */
  paths: Record<Locale, string>;
  title: string;
  description?: string;
  image?: string | null;
  /** og:type; "website" when absent. */
  type?: "website" | "article" | "product";
  /** Only the production environment is indexable; local always sends noindex. */
  index: boolean;
  jsonLd?: Record<string, unknown>[];
};

/** Title, description, robots, canonical, hreflang alternates, Open Graph/Twitter tags and optional JSON-LD. */
export function pageMeta(s: PageSeo): Meta[] {
  const abs = (p: string) => `${s.siteUrl}${p}`;
  const canonical = abs(s.paths[s.lang]);
  const image = s.image || "/assets/brand/share.jpg";
  const imageUrl = image.startsWith("http") ? image : abs(image);
  const meta: Meta[] = [
    { title: s.title },
    { name: "robots", content: s.index ? "index,follow" : "noindex,nofollow" },
    { tagName: "link", rel: "canonical", href: canonical },
    { tagName: "link", rel: "alternate", hrefLang: HREFLANG.ar, href: abs(s.paths.ar) },
    { tagName: "link", rel: "alternate", hrefLang: HREFLANG.en, href: abs(s.paths.en) },
    { tagName: "link", rel: "alternate", hrefLang: "x-default", href: abs(s.paths.ar) },
    { property: "og:type", content: s.type ?? "website" },
    { property: "og:site_name", content: "SHROUK | شروق" },
    { property: "og:title", content: s.title },
    { property: "og:url", content: canonical },
    { property: "og:locale", content: HREFLANG[s.lang].replace("-", "_") },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: s.title },
    { property: "og:image", content: imageUrl },
    { name: "twitter:image", content: imageUrl },
  ];
  if (s.description) {
    meta.push(
      { name: "description", content: s.description },
      { property: "og:description", content: s.description },
      { name: "twitter:description", content: s.description },
    );
  }
  for (const ld of s.jsonLd ?? []) meta.push({ "script:ld+json": ld });
  return meta;
}

export function organizationJsonLd(siteUrl: string, sameAs: string[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "SHROUK",
    alternateName: "شروق",
    url: siteUrl,
    logo: `${siteUrl}/assets/brand/app-icon-512.png`,
    sameAs,
  };
}

export function websiteJsonLd(siteUrl: string, lang: Locale): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "SHROUK",
    url: `${siteUrl}/${lang}`,
    inLanguage: HREFLANG[lang],
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteUrl}/${lang}/shop?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

/** A physical branch, from its stored fields only. */
export function storeJsonLd(branch: {
  name: string;
  address: string;
  city: string;
  phone: string | null;
  hours: { weekday: number; opensAt: string | null; closesAt: string | null; closed: boolean }[];
}): Record<string, unknown> {
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const open = branch.hours.filter((h) => !h.closed && h.opensAt && h.closesAt);
  return {
    "@context": "https://schema.org",
    "@type": "Store",
    name: branch.name,
    address: { "@type": "PostalAddress", streetAddress: branch.address, addressLocality: branch.city },
    ...(branch.phone ? { telephone: branch.phone } : {}),
    ...(open.length
      ? {
          openingHoursSpecification: open.map((h) => ({
            "@type": "OpeningHoursSpecification",
            dayOfWeek: days[h.weekday],
            opens: h.opensAt,
            closes: h.closesAt,
          })),
        }
      : {}),
  };
}

/** Product + Offer markup from the real catalog price and stock only. No ratings: there are no real reviews yet. */
export function productJsonLd(input: {
  siteUrl: string;
  url: string;
  name: string;
  description?: string;
  image?: string | null;
  sku: string;
  pricePiasters: number;
  inStock: boolean;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    ...(input.description ? { description: input.description } : {}),
    ...(input.image
      ? { image: input.image.startsWith("http") ? input.image : `${input.siteUrl}${input.image}` }
      : {}),
    sku: input.sku,
    brand: { "@type": "Brand", name: "SHROUK" },
    offers: {
      "@type": "Offer",
      url: input.url,
      priceCurrency: "EGP",
      price: (input.pricePiasters / 100).toFixed(2),
      availability: input.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };
}

export function breadcrumbJsonLd(items: { name: string; url: string }[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: it.url,
    })),
  };
}

/** Configured origin without a trailing slash. */
export function siteOrigin(siteUrl: string): string {
  return siteUrl.endsWith("/") ? siteUrl.slice(0, -1) : siteUrl;
}
