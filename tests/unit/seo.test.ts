import { describe, expect, it } from "vitest";
import { productSrcSet } from "../../app/lib/images";
import {
  organizationJsonLd,
  pageMeta,
  productJsonLd,
  siteOrigin,
  storeJsonLd,
  websiteJsonLd,
} from "../../app/lib/seo";

const base = {
  siteUrl: "https://shrouk.example",
  paths: { ar: "/ar/p/a", en: "/en/p/a" },
  title: "T",
};

describe("seo", () => {
  it("strips trailing slash", () => {
    expect(siteOrigin("https://x.test/")).toBe("https://x.test");
    expect(siteOrigin("https://x.test")).toBe("https://x.test");
  });

  it("emits canonical, both hreflang alternates and x-default", () => {
    const m = pageMeta({ ...base, lang: "en", index: true });
    expect(m).toContainEqual({ tagName: "link", rel: "canonical", href: "https://shrouk.example/en/p/a" });
    const alts = m.filter((x) => x.rel === "alternate").map((x) => x.hrefLang);
    expect(alts).toEqual(["ar-EG", "en-EG", "x-default"]);
    expect(m).toContainEqual({ name: "robots", content: "index,follow" });
  });

  it("is noindex when not production", () => {
    expect(pageMeta({ ...base, lang: "ar", index: false })).toContainEqual({
      name: "robots",
      content: "noindex,nofollow",
    });
  });

  it("falls back to the share image and website og:type", () => {
    const m = pageMeta({ ...base, lang: "ar", index: true });
    expect(m).toContainEqual({ property: "og:image", content: "https://shrouk.example/assets/brand/share.jpg" });
    expect(m).toContainEqual({ name: "twitter:card", content: "summary_large_image" });
    expect(m).toContainEqual({ property: "og:type", content: "website" });
    expect(pageMeta({ ...base, lang: "ar", index: true, type: "product", image: "/x.webp" })).toEqual(
      expect.arrayContaining([
        { property: "og:type", content: "product" },
        { property: "og:image", content: "https://shrouk.example/x.webp" },
      ]),
    );
  });

  it("builds Organization and WebSite with the shop search action", () => {
    expect(organizationJsonLd("https://s.test", ["https://i.test"])).toMatchObject({
      "@type": "Organization",
      logo: "https://s.test/assets/brand/app-icon-512.png",
      sameAs: ["https://i.test"],
    });
    expect(websiteJsonLd("https://s.test", "en")).toMatchObject({
      potentialAction: { target: "https://s.test/en/shop?q={search_term_string}" },
    });
  });

  it("lists only open days in Store markup", () => {
    const ld = storeJsonLd({
      name: "N",
      address: "A",
      city: "C",
      phone: null,
      hours: [
        { weekday: 0, opensAt: "10:00", closesAt: "22:00", closed: false },
        { weekday: 5, opensAt: "10:00", closesAt: "22:00", closed: true },
      ],
    });
    expect(ld).not.toHaveProperty("telephone");
    expect(ld.openingHoursSpecification).toEqual([
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Sunday", opens: "10:00", closes: "22:00" },
    ]);
  });

  it("adds srcSet only to bundled product photos", () => {
    expect(productSrcSet("/assets/products/a.webp", "50vw")).toEqual({
      srcSet: "/assets/products/a-480.webp 480w, /assets/products/a.webp 1254w",
      sizes: "50vw",
    });
    expect(productSrcSet("/media/uploads/a.webp", "50vw")).toEqual({});
  });

  it("builds Offer from real price and stock", () => {
    const ld = productJsonLd({
      siteUrl: "https://s.test",
      url: "https://s.test/p",
      name: "N",
      sku: "S",
      pricePiasters: 125050,
      inStock: false,
    });
    const offer = ld.offers as { price: string; availability: string; priceCurrency: string };
    expect(offer.price).toBe("1250.50");
    expect(offer.availability).toBe("https://schema.org/OutOfStock");
    expect(offer.priceCurrency).toBe("EGP");
    expect(ld).not.toHaveProperty("aggregateRating");
  });
});
