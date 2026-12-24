import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { Glasses, MapPin } from "lucide-react";
import type { Route } from "./+types/home";
import { dictionaries } from "~/i18n/dictionary";
import { DEFAULT_LOCALE, isLocale } from "~/i18n/config";
import { useT } from "~/i18n/context";
import { listStoreCategories, listStoreProducts } from "../../server/catalog/store";
import { getScope } from "../../server/http/session";
import { organizationJsonLd, pageMeta, siteOrigin, websiteJsonLd } from "~/lib/seo";
import { CATEGORY_IMAGE } from "~/lib/images";
import { pages } from "~/i18n/pages";
import { SOCIAL } from "~/demo/data";
import { PromoSlider } from "~/components/promo-slider";
import { getBanners } from "../../server/settings/banners";
import {
  btnPrimary,
  container,
  EndArrow,
  ProductCard,
  SectionHeading,
  TrustStrip,
} from "~/components/ui";

export function meta({ loaderData: d, params }: Route.MetaArgs) {
  const lang = isLocale(params.lang) ? params.lang : DEFAULT_LOCALE;
  return pageMeta({
    siteUrl: d?.siteUrl ?? "",
    index: d?.index ?? false,
    lang,
    paths: { ar: "/ar", en: "/en" },
    title: dictionaries[lang].home.title,
    description: pages[lang].home.heroBody,
    jsonLd: d
      ? [
          organizationJsonLd(d.siteUrl, [SOCIAL.instagram, SOCIAL.facebook, SOCIAL.tiktok]),
          websiteJsonLd(d.siteUrl, lang),
        ]
      : [],
  });
}

export async function loader({ context, params }: Route.LoaderArgs) {
  const lang = isLocale(params.lang) ? params.lang : DEFAULT_LOCALE;
  const scope = getScope(context);
  const db = scope.db;
  const [categories, products, banners] = await Promise.all([
    listStoreCategories(db, lang),
    listStoreProducts(db),
    getBanners(db),
  ]);
  const bestSellers = [...products]
    .sort((a, b) => Number(b.featured) - Number(a.featured) || Number(!!b.oldPrice) - Number(!!a.oldPrice))
    .slice(0, 26);
  return {
    siteUrl: siteOrigin(scope.env.SITE_URL),
    index: scope.env.APP_ENV === "production",
    bestSellers,
    banners,
    categories: categories.map((c) => ({
      ...c,
      image: CATEGORY_IMAGE[c.key] ?? null,
    })),
  };
}

type StripCategory = { key: string; name: string; image: string | null };

/** Transparent category strip: advances one tile every 2 s and stops once the last tiles are in view; pauses on touch or hover. */
function CategoryStrip({ lang, categories }: { lang: string; categories: StripCategory[] }) {
  const track = useRef<HTMLUListElement>(null);
  const paused = useRef(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      const el = track.current;
      if (!el || paused.current || el.scrollWidth <= el.clientWidth + 2) return;
      const tile = el.firstElementChild as HTMLElement | null;
      if (!tile) return;
      const max = el.scrollWidth - el.clientWidth;
      const next = Math.min(Math.abs(el.scrollLeft) + tile.offsetWidth, max);
      // Last step lands exactly on the end so the strip stays full, then autoplay stops for good.
      el.scrollTo({ left: (lang === "ar" ? -1 : 1) * next, behavior: "smooth" });
      if (next >= max - 2) window.clearInterval(timer);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [lang]);
  return (
    <ul
      ref={track}
      aria-label={lang === "ar" ? "أنواع النظارات" : "Eyewear types"}
      onMouseEnter={() => (paused.current = true)}
      onMouseLeave={() => (paused.current = false)}
      onTouchStart={() => (paused.current = true)}
      onTouchEnd={() => window.setTimeout(() => (paused.current = false), 3000)}
      className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {categories.map((c) => (
        <li key={c.key} className="w-[40%] shrink-0 snap-start last:snap-end sm:w-1/4">
          <Link to={`/${lang}/c/${c.key}`} className="flex h-full flex-col items-center p-2 text-center sm:p-3">
            <span className="block aspect-square w-full overflow-hidden rounded-xl">
              {c.image ? (
                <img src={c.image} alt="" loading="lazy" className="size-full object-cover" />
              ) : (
                <Glasses className="size-14 text-brown" aria-hidden />
              )}
            </span>
            <span className="mt-2 block text-sm font-semibold leading-tight sm:text-base">{c.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { p, lang } = useT();
  return (
    <>
      <PromoSlider banners={loaderData.banners} />

      <h1 className="sr-only">{p.home.heroTitle}</h1>

      <div className={`${container} space-y-10 py-3 sm:space-y-16`}>
        <div className="space-y-3">
          <TrustStrip />
          <CategoryStrip
            lang={lang}
            categories={loaderData.categories}
          />
        </div>

        <section>
          <SectionHeading title={p.home.bestSellers} href={`/${lang}/shop`} linkLabel={p.common.viewAll} />
          <ul className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
            {loaderData.bestSellers.map((product) => (
              <li key={product.id} className="lg:[&:nth-child(n+25)]:hidden">
                <ProductCard product={product} compact />
              </li>
            ))}
          </ul>
          <div className="mt-6 text-center">
            <Link to={`/${lang}/shop`} className={`${btnPrimary} px-10`}>
              {p.common.showMore}
            </Link>
          </div>
        </section>

        <div>
          <section className="grid md:grid-cols-2">
            <div className="relative aspect-[4/3] md:aspect-auto md:min-h-[26rem]">
              <img
                src="/assets/lifestyle/man-tortoiseshell-sunglasses.webp"
                alt=""
                loading="lazy"
                className="absolute inset-0 size-full object-cover object-[50%_25%]"
              />
            </div>
            <div className="flex flex-col items-start justify-center bg-panel p-6 text-fg sm:p-12">
              <h2 className="text-2xl font-bold sm:text-4xl">{p.home.storyTitle}</h2>
              <p className="mt-4 max-w-md text-base leading-relaxed text-muted">{p.home.storyBody}</p>
              <Link
                to={`/${lang}/about`}
                className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-cta hover:underline"
              >
                {p.home.storyCta}
                <EndArrow className="size-4" />
              </Link>
            </div>
          </section>
          {/* mt-0! beats the global gap between adjacent sections, so the two rows sit flush. */}
          <section className="mt-0! grid md:grid-cols-2">
            <div className="relative aspect-[4/3] md:order-last md:aspect-auto md:min-h-[26rem]">
              <img
                src="/assets/branches/shrouk-storefront-concept.webp"
                alt=""
                loading="lazy"
                className="absolute inset-0 size-full object-cover"
              />
            </div>
            <div className="flex flex-col items-start justify-center bg-panel p-6 text-fg sm:p-12">
              <h2 className="text-2xl font-bold sm:text-4xl">{p.home.branchesTitle}</h2>
              <p className="mt-4 max-w-md text-base leading-relaxed text-muted">{p.home.branchesBody}</p>
              <Link to={`/${lang}/branches`} className={`${btnPrimary} mt-6 rounded-none! bg-gold! text-white!`}>
                <MapPin className="size-4" aria-hidden />
                {p.home.branchesCta}
              </Link>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
