import { createRequestHandler, RouterContextProvider } from "react-router";
import { RequestScope, scopeContext } from "../server/context";
import { createDb } from "../server/db";
import { parseEnv } from "../server/env";
import { expireStaleOrders } from "../server/orders/service";
import { buildPaymob } from "../server/payments";
import { reconcilePendingPayments } from "../server/payments/service";
import { hasPlainFirstSegment, httpsUpgrade } from "../server/http/path";
import { purgeExpired } from "../server/security/cleanup";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

function withSecurityHeaders(response: Response, request: Request, secure: boolean): Response {
  const res = new Response(response.body, response);
  const h = res.headers;
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("X-Frame-Options", "DENY");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  if (secure) h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  const path = new URL(request.url).pathname;
  if (/^\/(ar|en)\/(admin|account)(\/|\.data$|$)/.test(path)) {
    h.set("Cache-Control", "no-store");
    h.set("X-Robots-Tag", "noindex, nofollow");
  } else if (/^\/(ar|en)\/(cart|checkout|order)(\/|\.data$|$)/.test(path)) {
    h.set("Cache-Control", "private, no-store");
  } else if (!h.has("Cache-Control") && h.get("Content-Type")?.startsWith("text/html")) {
    // HTML carries a per-request CSP nonce and the visitor's cart/session header, so no shared caching.
    h.set("Cache-Control", "private, no-cache");
  }
  return res;
}

export default {
  async fetch(request, rawEnv) {
    let env;
    try {
      env = parseEnv(rawEnv as unknown as Record<string, unknown>);
    } catch (error) {
      console.error(JSON.stringify({ level: "error", msg: (error as Error).message }));
      return new Response("Service misconfigured", { status: 500 });
    }
    const correlationId = request.headers.get("cf-ray") ?? crypto.randomUUID();
    const scope = new RequestScope(env, correlationId);
    if (!hasPlainFirstSegment(new URL(request.url).pathname))
      return withSecurityHeaders(new Response("Not found", { status: 404 }), request, scope.secureCookies);
    const upgrade = scope.secureCookies ? httpsUpgrade(request.url) : null;
    if (upgrade) return new Response(null, { status: 308, headers: { Location: upgrade } });
    const context = new RouterContextProvider();
    context.set(scopeContext, scope);
    try {
      const response = await requestHandler(request, context);
      const finished = withSecurityHeaders(response, request, scope.secureCookies);
      finished.headers.set("X-Request-Id", correlationId);
      return finished;
    } catch (error) {
      console.error(
        JSON.stringify({
          level: "error",
          correlationId,
          msg: (error as Error).message,
          name: (error as Error).name,
        }),
      );
      return new Response("Internal error", { status: 500, headers: { "X-Request-Id": correlationId } });
    }
  },
  /** Cron: release stock held by unpaid orders whose payment window has passed. */
  async scheduled(_controller, rawEnv, ctx) {
    const env = parseEnv(rawEnv as unknown as Record<string, unknown>);
    const db = createDb(env.DB);
    const paymob = buildPaymob(env);
    ctx.waitUntil(
      (async () => {
        try {
          const expired = await expireStaleOrders(db);
          console.log(JSON.stringify({ level: "info", job: "expire-orders", ...expired }));
          // Recover payments whose webhook never arrived (only when the provider supports inquiry and is configured).
          if (paymob && env.PAYMOB_API_KEY) {
            const rec = await reconcilePendingPayments(db, paymob);
            console.log(JSON.stringify({ level: "info", job: "reconcile-payments", ...rec }));
          }
          await purgeExpired(db);
        } catch (e) {
          console.error(JSON.stringify({ level: "error", job: "scheduled", msg: (e as Error).message }));
        }
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
