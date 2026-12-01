import { redirect } from "react-router";
import type { Route } from "./+types/product-alias";

/** Old links used /:lang/products/:slug; the store lives at /:lang/p/:slug. */
export function loader({ params, request }: Route.LoaderArgs) {
  const { search } = new URL(request.url);
  return redirect(`/${params.lang}/p/${encodeURIComponent(params.slug)}${search}`, 301);
}
