import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { Glasses, MapPin } from "lucide-react";
import type { Route } from "./+types/home";
import { dictionaries } from "~/i18n/dictionary";
import { DEFAULT_LOCALE, isLocale } from "~/i18n/config";
import { useT } from "~/i18n/context";
import { listStoreCategories, listStoreProducts } from "../../server/catalog/store";
import { getScope } from "../../server/http/session";
import { pageMeta, siteOrigin } from "~/lib/seo";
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
  });
}

const CATEGORY_IMAGE: Record<string, string> = {
  sunglasses: "/assets/categories/sunglasses-photo.webp",
  prescription: "/assets/categories/optical-photo.webp",
  kids: "/assets/categories/kids-photo.webp",
  lenses: "/assets/categories/lenses-photo.webp",
};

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
          <Link to={`/${lang}/c/${c.key}`} className="group flex h-full flex-col items-center p-2 text-center sm:p-3">
            <span className="block aspect-square w-full overflow-hidden rounded-xl transition duration-300 group-hover:-translate-y-1">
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

      <div className={`${container} space-y-8 py-3`}>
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

        <div className="grid gap-4 md:grid-cols-2">
          <section className="relative isolate overflow-hidden rounded-card bg-[#f1f0ee] p-6 text-[#171514] sm:p-8">
            <img
              src="/assets/lifestyle/man-tortoiseshell-sunglasses.webp"
              alt=""
              loading="lazy"
              className="absolute inset-0 -z-10 size-full object-cover object-[70%_25%]"
            />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#f1f0ee] via-[#f1f0ee]/80 to-transparent" />
            <div className="mr-auto max-w-xs">
              <h2 className="text-2xl font-bold">{p.home.storyTitle}</h2>
              <p className="mt-2 text-sm text-[#171514]">{p.home.storyBody}</p>
              <Link
                to={`/${lang}/about`}
                className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-cta hover:underline"
              >
                {p.home.storyCta}
                <EndArrow className="size-4" />
              </Link>
            </div>
          </section>
          <section className="relative isolate overflow-hidden rounded-card bg-[#171514] p-6 text-white sm:p-8">
            <img
              src="/assets/branches/shrouk-storefront-concept.webp"
              alt=""
              loading="lazy"
              className="absolute inset-0 -z-10 size-full object-cover"
            />
            <div className="absolute inset-0 -z-10 bg-black/45" />
            <h2 className="text-2xl font-bold">{p.home.branchesTitle}</h2>
            <p className="mt-2 max-w-xs text-sm opacity-90">{p.home.branchesBody}</p>
            <Link to={`/${lang}/branches`} className={`${btnPrimary} mt-4 rounded-none! bg-gold! text-white!`}>
              <MapPin className="size-4" aria-hidden />
              {p.home.branchesCta}
            </Link>
          </section>
        </div>
      </div>
    </>
  );
}
