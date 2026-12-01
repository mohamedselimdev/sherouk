import { useEffect } from "react";
import {
  isRouteErrorResponse,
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
  { rel: "icon", href: "/assets/brand/favicon.svg", type: "image/svg+xml" },
  { rel: "icon", href: "/assets/brand/favicon-32.png", type: "image/png", sizes: "32x32" },
  { rel: "apple-touch-icon", href: "/assets/brand/favicon-180.png" },
  { rel: "manifest", href: "/site.webmanifest" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const data = useRouteLoaderData<typeof loader>("root");
  const lang = data?.lang ?? DEFAULT_LOCALE;
  const theme = data?.theme ?? "system";
  return (
    <html
      lang={lang}
      dir={DIRECTION[lang]}
      data-theme={theme === "system" ? undefined : theme}
      suppressHydrationWarning
    >
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#171514" />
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
      <h1 className="text-3xl font-bold">{notFound ? "404" : "Error"}</h1>
      <p className="mt-3 text-muted">
        {notFound ? "Page not found | الصفحة غير موجودة" : "Something went wrong | حدث خطأ"}
      </p>
    </main>
  );
}
