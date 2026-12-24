import { useMemo, useState } from "react";
import { Clock, MapPin, Navigation, Phone, Search } from "lucide-react";
import type { Route } from "./+types/branches";
import { DEFAULT_LOCALE, isLocale } from "~/i18n/config";
import { useT } from "~/i18n/context";
import { btnOutline, btnPrimary, container, PageHero } from "~/components/ui";
import { pages } from "~/i18n/pages";
import { pageMeta, siteOrigin, storeJsonLd } from "~/lib/seo";
import { listPublicBranches } from "../../server/branches/service";
import { getScope } from "../../server/http/session";

export function meta({ loaderData: d, params }: Route.MetaArgs) {
  const lang = isLocale(params.lang) ? params.lang : DEFAULT_LOCALE;
  return pageMeta({
    siteUrl: d?.siteUrl ?? "",
    index: d?.index ?? false,
    lang,
    paths: { ar: "/ar/branches", en: "/en/branches" },
    title: `${lang === "ar" ? "الفروع" : "Branches"} | SHROUK`,
    description: pages[lang].branches.heroBody,
    jsonLd: d?.branches.map(storeJsonLd) ?? [],
  });
}

const IMAGE = "/assets/branches/shrouk-storefront-concept.webp";

// Hand-picked Google Maps links, keyed by branch id.
const MAP_LINKS: Record<string, string> = {
  "2a3581e122e289675cf783f6f7f5c434": "https://maps.app.goo.gl/6FVD4oK2f6dQfg9i8",
};

export async function loader({ context, params }: Route.LoaderArgs) {
  const lang = params.lang === "en" ? "en" : "ar";
  const { db, env } = getScope(context);
  return {
    siteUrl: siteOrigin(env.SITE_URL),
    index: env.APP_ENV === "production",
    branches: await listPublicBranches(db, lang),
  };
}

export default function Branches({ loaderData }: Route.ComponentProps) {
  const { a, p } = useT();
  const { branches } = loaderData;
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("all");
  const [selected, setSelected] = useState("");

  const cities = useMemo(() => [...new Set(branches.map((b) => b.city))], [branches]);
  const list = branches.filter((b) => {
    if (city !== "all" && b.city !== city) return false;
    const hay = `${b.name} ${b.city} ${b.address}`.toLowerCase();
    return !query.trim() || hay.includes(query.trim().toLowerCase());
  });
  const current = list.find((b) => b.id === selected) ?? list[0];

  return (
    <>
      <PageHero
        title={p.branches.title}
        body={p.branches.heroBody}
        image="/assets/branches/shrouk-storefront-concept.webp"
      />
      <div className={`${container} py-8`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-bold" aria-live="polite">
            {p.branches.count(list.length)}
          </h2>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <label className="relative min-w-0 flex-1 sm:w-72">
              <span className="sr-only">{p.branches.searchPlaceholder}</span>
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={p.branches.searchPlaceholder}
                className="w-full rounded-input border border-sand bg-surface py-2.5 ps-9 pe-3 text-sm"
              />
            </label>
            <label>
              <span className="sr-only">{p.branches.allCities}</span>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="rounded-input border border-sand bg-surface px-3 py-2.5 text-sm"
              >
                <option value="all">{p.branches.allCities}</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {list.length === 0 || !current ? (
          <p className="mt-8 rounded-card bg-panel p-8 text-center text-muted">{p.branches.none}</p>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-[22rem_1fr]">
            <ul className="grid content-start gap-3">
              {list.map((b) => {
                const active = b.id === current.id;
                return (
                  <li key={b.id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelected(b.id)}
                      className={`flex w-full gap-3 rounded-card border-2 p-3 text-start ${active ? "border-gold bg-panel" : "border-transparent bg-panel hover:border-sand"}`}
                    >
                      <img
                        src={IMAGE}
                        alt=""
                        loading="lazy"
                        className="size-20 shrink-0 rounded-input object-cover"
                      />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-2 font-semibold">
                          {b.name}
                          {b.id === branches[0]?.id && branches.length > 1 ? (
                            <span className="rounded-none bg-cta px-2 py-0.5 text-xs font-medium text-cta-fg">
                              {p.branches.mainBranch}
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-1 block text-sm text-muted">{b.address}</span>
                        <span className="mt-1 block text-xs text-muted" dir="ltr">
                          {b.phone}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="grid content-start gap-4">
              <section
                className="grid min-h-48 place-items-center rounded-card border border-dashed border-sand bg-panel p-6 text-center"
                aria-label={p.branches.mapTitle}
              >
                <div>
                  <MapPin className="mx-auto size-8 text-cta" aria-hidden />
                  <p className="mt-2 font-semibold">{p.branches.mapTitle}</p>
                  <p className="mt-1 max-w-sm text-sm text-muted">{p.branches.mapPending}</p>
                </div>
              </section>
              <article
                className="grid gap-4 rounded-card bg-panel p-5 sm:grid-cols-[12rem_1fr]"
                aria-live="polite"
              >
                <img src={IMAGE} alt="" className="aspect-[4/3] w-full rounded-input object-cover" />
                <div>
                  <h3 className="text-xl font-bold">{current.name}</h3>
                  <p className="mt-2 flex items-start gap-2 text-sm">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-cta" aria-hidden />
                    {current.address}
                  </p>
                  {current.phone ? (
                    <p className="mt-2 flex items-center gap-2 text-sm">
                      <Phone className="size-4 text-cta" aria-hidden />
                      <span dir="ltr">{current.phone}</span>
                    </p>
                  ) : null}
                  {current.hours.length ? (
                    <div className="mt-2 flex items-start gap-2 text-sm">
                      <Clock className="mt-0.5 size-4 shrink-0 text-cta" aria-hidden />
                      <ul aria-label={p.branches.hours}>
                        {current.hours.map((h) => (
                          <li key={h.weekday}>
                            {a.modules.days[h.weekday]}:{" "}
                            {h.closed ? (
                              a.modules.closed
                            ) : (
                              <bdi dir="ltr">{`${h.opensAt} - ${h.closesAt}`}</bdi>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <a
                      href={MAP_LINKS[current.id] ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        current.latitude && current.longitude
                          ? `${current.latitude},${current.longitude}`
                          : `${current.name}, ${current.address}`,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={btnPrimary}
                    >
                      <Navigation className="size-4" aria-hidden />
                      {p.branches.directions}
                    </a>
                    {current.phone ? (
                      <a href={`tel:${current.phone.replace(/\s/g, "")}`} className={btnOutline}>
                        <Phone className="size-4" aria-hidden />
                        {p.branches.call}
                      </a>
                    ) : null}
                  </div>
                </div>
              </article>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
