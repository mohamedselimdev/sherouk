import type { Route } from "./+types/webhook-inventory";
import { applyExternalBatch, externalPayload, verifyInventorySignature } from "../../server/inventory/external";
import { getScope } from "../../server/http/session";

const MAX_BODY = 256 * 1024;

export function loader() {
  return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
}

/**
 * Stock levels pushed by the client's management system. Nothing is read until the HMAC-SHA256 of the raw body
 * (header `x-signature`, hex) verifies with INVENTORY_WEBHOOK_SECRET. Each event is idempotent on (source, eventId).
 */
export async function action({ request, context }: Route.ActionArgs) {
  const scope = getScope(context);
  const secret = scope.env.INVENTORY_WEBHOOK_SECRET;
  if (!secret) return new Response("Inventory sync not configured", { status: 503 });
  const raw = await request.text();
  if (raw.length > MAX_BODY) return new Response("Payload too large", { status: 413 });
  if (!(await verifyInventorySignature(raw, request.headers.get("x-signature"), secret))) {
    console.warn(
      JSON.stringify({ level: "warn", event: "inventory_webhook_rejected", correlationId: scope.correlationId }),
    );
    return new Response("Invalid signature", { status: 401 });
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const parsed = externalPayload.safeParse(json);
  if (!parsed.success) return new Response("Unexpected payload shape", { status: 422 });
  const counts = await applyExternalBatch(scope.db, parsed.data.source, parsed.data.events);
  console.log(JSON.stringify({ level: "info", event: "inventory_webhook", ...counts, correlationId: scope.correlationId }));
  return Response.json({ ok: true, ...counts });
}
