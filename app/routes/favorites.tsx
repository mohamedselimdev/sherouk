import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Heart } from "lucide-react";
import type { Route } from "./+types/favorites";
import { DEFAULT_LOCALE, isLocale } from "~/i18n/config";
import { useT } from "~/i18n/context";
import { btnPrimary, container, ProductCard, readWish, WISH_EVENT } from "~/components/ui";
import { listStoreProducts } from "../../server/catalog/store";
import { getScope } from "../../server/http/session";

export function meta({ params }: Route.MetaArgs) {
  const lang = isLocale(params.lang) ? params.lang : DEFAULT_LOCALE;
  return [
    { title: `${lang === "ar" ? "المفضلة" : "Favourites"} | SHROUK` },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ context }: Route.LoaderArgs) {
  return { products: await listStoreProducts(getScope(context).db) };
}

export default function Favorites({ loaderData }: Route.ComponentProps) {
  const { p, lang } = useT();
  const [ids, setIds] = useState<string[] | null>(null);
  useEffect(() => {
    const sync = () => setIds(readWish());
    sync();
    window.addEventListener(WISH_EVENT, sync);
    return () => window.removeEventListener(WISH_EVENT, sync);
  }, []);

  const items = loaderData.products.filter((x) => ids?.includes(x.id));
  return (
    <div className={`${container} py-8`}>
      <div className="flex items-center gap-3">
        <Heart className="size-7" aria-hidden />
        <h1 className="text-3xl font-bold">{p.common.favorites}</h1>
      </div>
      {ids && items.length === 0 ? (
        <div className="mt-6 rounded-card bg-panel p-10 text-center">
          <h2 className="text-xl font-bold">{p.common.favoritesEmpty}</h2>
          <p className="mt-2 text-muted">{p.common.favoritesEmptyBody}</p>
          <Link to={`/${lang}/shop`} className={`${btnPrimary} mt-5`}>
            {p.common.viewAll}
          </Link>
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
          {items.map((x) => (
            <li key={x.id}>
              <ProductCard product={x} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
