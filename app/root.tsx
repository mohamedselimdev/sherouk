import { useEffect } from "react";
import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useRouteLoaderData,
} from "react-router";

import type { Route } from "./+types/root";
import { DEFAULT_LOCALE, DIRECTION, isLocale } from "~/i18n/config";
import { parseThemeCookie, THEME_INIT_SCRIPT } from "~/lib/theme";
import { btnPrimary } from "~/components/ui";
import "./styles/app.css";

export function loader({ request }: Route.LoaderArgs) {
  const first = new URL(request.url).pathname.split("/")[1];
  return {
    lang: isLocale(first) ? first : DEFAULT_LOCALE,
    theme: parseThemeCookie(request.headers.get("cookie")),
  };
}

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
  { rel: "icon", href: "/assets/brand/favicon-32.png", type: "image/png", sizes: "32x32" },
  { rel: "apple-touch-icon", href: "/assets/brand/favicon-180.png" },
  { rel: "manifest", href: "/site.webmanifest" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const data = useRouteLoaderData<typeof loader>("root");
  const lang = data?.lang ?? DEFAULT_LOCALE;
  return (
    <html
      lang={lang}
      dir={DIRECTION[lang]}
      data-theme="light"
      suppressHydrationWarning
    >
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#fcfaf7" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="SHROUK" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  useEffect(() => {
    // Lets end-to-end tests wait until React handlers are attached.
    document.documentElement.dataset.hydrated = "true";
    if ("serviceWorker" in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <title>{notFound ? "404 | SHROUK" : "Error | SHROUK"}</title>
      <meta name="robots" content="noindex" />
      <Link to="/ar" aria-label="SHROUK شروق" className="inline-block">
        <img
          src="/assets/brand/shrouk-wordmark-light.webp"
          alt=""
          width={900}
          height={128}
          className="h-8 w-auto"
        />
      </Link>
      <h1 className="mt-10 text-7xl font-bold text-gold">{notFound ? "404" : "Error"}</h1>
      <p lang="ar" dir="rtl" className="mt-4 text-lg font-semibold">
        {notFound ? "الصفحة غير موجودة" : "حدث خطأ"}
      </p>
      <p lang="en" dir="ltr" className="mt-1 text-muted">
        {notFound ? "Page not found" : "Something went wrong"}
      </p>
      <Link to="/ar/shop" className={`${btnPrimary} mt-8 rounded-none! bg-gold! text-white!`}>
        تسوق الآن / Shop now
      </Link>
      <p className="mt-4">
        <Link to="/en" lang="en" className="text-sm underline">
          English
        </Link>
      </p>
    </main>
  );
}
