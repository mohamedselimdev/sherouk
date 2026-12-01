import { redirect } from "react-router";
import type { Route } from "./+types/product-alias";

/** Old links used /:lang/products/:slug; the store lives at /:lang/p/:slug. */
export function loader({ params, request }: Route.LoaderArgs) {
  const { search, pathname } = new URL(request.url);
  const lang = pathname.startsWith("/en/") ? "en" : "ar";
  return redirect(`/${lang}/p/${encodeURIComponent(params.slug)}${search}`, 301);
}
