import { Link } from "react-router";
import { motion, useReducedMotion } from "motion/react";
import { Eye, Glasses, MapPin } from "lucide-react";
import type { Route } from "./+types/home";
import { dictionaries } from "~/i18n/dictionary";
import { DEFAULT_LOCALE, isLocale } from "~/i18n/config";
import { useT } from "~/i18n/context";
import { listStoreCategories, listStoreProducts } from "../../server/catalog/store";
import { getScope } from "../../server/http/session";
import { pageMeta, siteOrigin } from "~/lib/seo";
import { PromoSlider } from "~/components/promo-slider";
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
  sunglasses: "/assets/categories/sunglasses-cut.webp",
  prescription: "/assets/categories/optical-cut.webp",
  kids: "/assets/categories/kids-cut.webp",
};

export async function loader({ context, params }: Route.LoaderArgs) {
  const lang = isLocale(params.lang) ? params.lang : DEFAULT_LOCALE;
  const scope = getScope(context);
  const db = scope.db;
  const [categories, products] = await Promise.all([listStoreCategories(db, lang), listStoreProducts(db)]);
  const bestSellers = [...products]
    .sort((a, b) => Number(b.featured) - Number(a.featured) || Number(!!b.oldPrice) - Number(!!a.oldPrice))
    .slice(0, 4);
  return {
    siteUrl: siteOrigin(scope.env.SITE_URL),
    index: scope.env.APP_ENV === "production",
    bestSellers,
    categories: categories.map((c) => ({
      ...c,
      image: CATEGORY_IMAGE[c.key] ?? products.find((x) => x.category === c.key)?.image ?? null,
    })),
  };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { p, lang } = useT();
  const reduce = useReducedMotion();
  return (
    <>
      <PromoSlider />

      <section className="relative isolate overflow-hidden bg-[#fff8f0] text-[#191715]">
        <img
          src="/assets/hero/hero-desktop-sunrise.webp"
          alt=""
          width={1672}
          height={941}
          className="absolute inset-0 -z-10 size-full object-cover object-right"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#fff8f0]/95 via-[#fff8f0]/60 to-transparent sm:via-[#fff8f0]/40" />
        <div
          className={`${container} flex aspect-[16/11] items-center py-5 sm:aspect-auto sm:min-h-[30rem] sm:py-12 lg:min-h-[36rem]`}
        >
          <motion.div
            className="mr-auto max-w-[60%] sm:max-w-md"
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          >
            <h1 className="text-2xl font-bold leading-tight sm:text-5xl lg:text-6xl">{p.home.heroTitle}</h1>
            <span aria-hidden className="mt-2 block h-1 w-12 rounded-full bg-gold sm:mt-4 sm:w-16" />
            <p className="mt-2 text-xs text-[#4b2e23] sm:mt-4 sm:text-lg">{p.home.heroBody}</p>
            <Link to={`/${lang}/shop`} className={`${btnPrimary} mt-3 !px-3 !py-2 !text-xs sm:mt-6 sm:!px-5 sm:!py-3 sm:!text-sm`}>
              {p.home.heroCta}
              <EndArrow className="size-4" />
            </Link>
          </motion.div>
        </div>
      </section>

      <div className={`${container} space-y-12 py-8 sm:py-10`}>
        <div className="space-y-3">
          <TrustStrip />
          <ul aria-label={lang === "ar" ? "أنواع النظارات" : "Eyewear types"} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {loaderData.categories.map((c) => (
              <li key={c.key}>
                <Link
                  to={`/${lang}/c/${c.key}`}
                  className="group flex h-full flex-col items-center rounded-card bg-panel p-3 text-center transition hover:shadow-soft"
                >
                  <span className="grid h-20 w-full place-items-center">
                    {c.key === "lenses" ? (
                      <Eye className="size-12 text-brown" aria-hidden />
                    ) : c.image ? (
                      <img src={c.image} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
                    ) : (
                      <Glasses className="size-12 text-brown" aria-hidden />
                    )}
                  </span>
                  <span className="mt-2 block font-semibold">{c.name}</span>
                  <span className="block text-xs text-muted">{c.blurb}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <section>
          <SectionHeading title={p.home.bestSellers} href={`/${lang}/shop`} linkLabel={p.common.viewAll} />
          <ul className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
            {loaderData.bestSellers.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          <section className="relative isolate overflow-hidden rounded-card bg-[#fff8f0] p-6 text-[#191715] sm:p-8">
            <img
              src="/assets/lifestyle/man-tortoiseshell-sunglasses.webp"
              alt=""
              loading="lazy"
              className="absolute inset-0 -z-10 size-full object-cover object-[70%_25%]"
            />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#fff8f0] via-[#fff8f0]/80 to-transparent" />
            <div className="mr-auto max-w-xs">
              <h2 className="text-2xl font-bold">{p.home.storyTitle}</h2>
              <p className="mt-2 text-sm text-[#4b2e23]">{p.home.storyBody}</p>
              <Link
                to={`/${lang}/about`}
                className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-cta hover:underline"
              >
                {p.home.storyCta}
                <EndArrow className="size-4" />
              </Link>
            </div>
          </section>
          <section className="relative isolate overflow-hidden rounded-card bg-[#3a2418] p-6 text-white sm:p-8">
            <img
              src="/assets/branches/shrouk-storefront-concept.webp"
              alt=""
              loading="lazy"
              className="absolute inset-0 -z-10 size-full object-cover"
            />
            <div className="absolute inset-0 -z-10 bg-black/45" />
            <h2 className="text-2xl font-bold">{p.home.branchesTitle}</h2>
            <p className="mt-2 max-w-xs text-sm opacity-90">{p.home.branchesBody}</p>
            <Link to={`/${lang}/branches`} className={`${btnPrimary} mt-4`}>
              <MapPin className="size-4" aria-hidden />
              {p.home.branchesCta}
            </Link>
          </section>
        </div>
      </div>
    </>
  );
}
