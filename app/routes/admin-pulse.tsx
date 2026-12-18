import { and, count, eq, max } from "drizzle-orm";
import type { Route } from "./+types/admin-pulse";
import { orders, supportTickets } from "../../db/schema";
import { can } from "../../server/auth/rbac";
import { requireStaff } from "../../server/http/session";

/** Cheap poll for the admin bell: newest order / open ticket stamps. Global-scope staff only, so branch staff never see other branches' counts. */
export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { principal, scope } = await requireStaff(request, context, { lang: params.lang });
  const db = scope.db;
  const [o] = can(principal, "orders:read")
    ? await db.select({ n: count(), last: max(orders.createdAt) }).from(orders)
    : [{ n: 0, last: null }];
  const [s] = can(principal, "support:manage")
    ? await db
        .select({ n: count(), last: max(supportTickets.createdAt) })
        .from(supportTickets)
        .where(and(eq(supportTickets.status, "open")))
    : [{ n: 0, last: null }];
  return Response.json(
    {
      orders: { count: o?.n ?? 0, last: o?.last ? new Date(o.last).getTime() : 0 },
      tickets: { open: s?.n ?? 0, last: s?.last ? new Date(s.last).getTime() : 0 },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
