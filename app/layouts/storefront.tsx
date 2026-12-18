import { data, Outlet } from "react-router";
import type { Route } from "./+types/storefront";
import { isLocale } from "~/i18n/config";
import { LocaleProvider, useT } from "~/i18n/context";
import { CartProvider } from "~/lib/cart";
import { SiteProvider } from "~/lib/site";
import { AnnouncementBar } from "~/components/announcement";
import { CartToast } from "~/components/cart-toast";
import { Footer } from "~/components/footer";
import { Header } from "~/components/header";
import { getScope } from "../../server/http/session";
import { getSiteSettings } from "../../server/settings/site";

export async function loader({ params, context }: Route.LoaderArgs) {
  if (!isLocale(params.lang)) throw data(null, { status: 404 });
  return { lang: params.lang, site: await getSiteSettings(getScope(context).db) };
}

export default function StorefrontLayout({ loaderData }: Route.ComponentProps) {
  return (
    <LocaleProvider lang={loaderData.lang}>
      <SiteProvider value={loaderData.site}>
        <CartProvider>
          <Shell />
        </CartProvider>
      </SiteProvider>
    </LocaleProvider>
  );
}

function Shell() {
  const { t } = useT();
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-input focus:bg-cta focus:px-3 focus:py-2 focus:text-cta-fg"
      >
        {t.skipToContent}
      </a>
      <AnnouncementBar />
      <Header />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <CartToast />
    </div>
  );
}
