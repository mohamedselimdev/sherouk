import { data, Form, redirect, NavLink, Outlet, useLocation } from "react-router";
import {
  Banknote,
  Boxes,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Ellipsis,
  PackageSearch,
  ShoppingCart,
  Store,
  Ticket,
  Truck,
  UserCog,
  LifeBuoy,
  Newspaper,
  Users,
  SlidersHorizontal,
} from "lucide-react";
import type { Route } from "./+types/admin";
import { isLocale } from "~/i18n/config";
import { LocaleProvider, useT } from "~/i18n/context";
import { AdminAlerts } from "~/components/admin-alerts";
import { Popover } from "~/components/admin-controls";
import { AdminNav, type NavGroup, type NavItem } from "~/components/admin-nav";
import { can, canAny } from "../../server/auth/rbac";
import { requireStaff } from "../../server/http/session";

export async function loader({ request, context, params }: Route.LoaderArgs) {
  if (!isLocale(params.lang)) throw data(null, { status: 404 });
  // Admin is Arabic only.
  if (params.lang !== "ar") {
    const u = new URL(request.url);
    throw redirect(`/ar${u.pathname.slice(3)}${u.search}`);
  }
  const { session, principal, csrf } = await requireStaff(request, context, { lang: params.lang });
  return {
    lang: params.lang,
    csrf,
    user: { displayName: session.user.displayName, email: session.user.email },
    caps: {
      catalog: can(principal, "catalog:read"),
      catalogWrite: can(principal, "catalog:write"),
      staff: can(principal, "staff:read"),
      staffManage: can(principal, "staff:manage"),
      ordersRead: canAny(principal, "orders:read"),
      ordersManage: canAny(principal, "orders:manage"),
      refundsRequest: canAny(principal, "refunds:request"),
      refundsApprove: canAny(principal, "refunds:approve"),
      inventoryRead: canAny(principal, "inventory:read"),
      inventoryWrite: canAny(principal, "inventory:write"),
      financeRead: can(principal, "finance:read"),
      auditRead: can(principal, "audit:read"),
      customersRead: can(principal, "customers:read"),
      couponsManage: can(principal, "coupons:manage"),
      shippingManage: can(principal, "shipping:manage"),
      contentWrite: can(principal, "content:write"),
      supportManage: can(principal, "support:manage"),
      branchesRead: canAny(principal, "branches:read"),
    },
  };
}

export function meta() {
  return [{ title: "SHROUK Admin" }, { name: "robots", content: "noindex,nofollow" }];
}

export default function AdminLayout({ loaderData }: Route.ComponentProps) {
  return (
    <LocaleProvider lang={loaderData.lang}>
      <AdminShell data={loaderData} />
    </LocaleProvider>
  );
}

type Key =
  | "overview"
  | "orders"
  | "customers"
  | "coupons"
  | "support"
  | "products"
  | "inventory"
  | "shipping"
  | "posts"
  | "content"
  | "branches"
  | "finance"
  | "audit"
  | "staff";

const TAB_ORDER: Key[] = [
  "overview",
  "orders",
  "products",
  "inventory",
  "customers",
  "support",
  "posts",
  "finance",
];

function AdminShell({ data }: { data: Route.ComponentProps["loaderData"] }) {
  const { p, a, t, lang } = useT();
  const { pathname } = useLocation();
  const { caps } = data;
  const base = `/${lang}/admin`;

  const item = (allowed: boolean, label: string, path: string, icon: NavItem["icon"]) =>
    allowed ? { label, to: `${base}${path}`, icon } : null;
  const all: Record<Key, NavItem | null> = {
    overview: { label: p.admin.nav[0]!, to: base, icon: LayoutDashboard, end: true },
    orders: item(caps.ordersRead, a.orders.title, "/orders", ShoppingCart),
    customers: item(caps.customersRead, a.modules.customers, "/customers", Users),
    coupons: item(caps.couponsManage, a.modules.coupons, "/coupons", Ticket),
    support: item(caps.supportManage, a.modules.support, "/support", LifeBuoy),
    products: item(caps.catalog, a.products.title, "/products", PackageSearch),
    inventory: item(caps.inventoryRead, a.inventory.title, "/inventory", Boxes),
    shipping: item(caps.shippingManage, a.modules.shipping, "/shipping", Truck),
    posts: item(caps.contentWrite, a.modules.posts, "/posts", Newspaper),
    content: item(caps.contentWrite, a.modules.siteContent, "/content", SlidersHorizontal),
    branches: item(caps.branchesRead, a.modules.branches, "/branches", Store),
    finance: item(caps.financeRead, a.modules.finance, "/finance", Banknote),
    audit: item(caps.auditRead, a.modules.audit, "/audit", ClipboardList),
    staff: item(caps.staff, a.staff.title, "/staff", UserCog),
  };
  const pick = (keys: Key[]) => keys.flatMap((key) => all[key] ?? []);
  const groups: NavGroup[] = [
    { label: a.shell.sales, items: pick(["overview", "orders", "customers", "coupons", "support"]) },
    { label: a.shell.catalogue, items: pick(["products", "inventory", "shipping"]) },
    { label: a.shell.content, items: pick(["posts", "content"]) },
    { label: a.shell.management, items: pick(["branches", "finance", "audit", "staff"]) },
  ].filter((group) => group.items.length > 0);
  const tabs = pick(TAB_ORDER).slice(0, 4);

  const isCurrent = (i: NavItem) => (i.end ? pathname === i.to : pathname.startsWith(i.to));
  const found = groups.flatMap((g) => g.items).find(isCurrent);
  const current = found?.label ?? t.brand;
  const inMore = found !== undefined && !tabs.some((tab) => tab.to === found.to);
  const initial = (data.user.displayName || data.user.email).trim().charAt(0).toUpperCase();
  const tab =
    "lg-press flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-full text-[11px]";
  const tabOn = "font-bold text-[#b84300]";

  return (
    <div className="admin-ground min-h-dvh text-fg lg:grid lg:grid-cols-[17rem_1fr]">
      <aside className="hidden p-3 lg:block" aria-label="Admin">
        <div className="lg-glass sticky top-3 rounded-3xl">
          <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col overflow-y-auto p-3">
            <img
              src="/assets/brand/shrouk-logo-light.webp"
              alt="SHROUK"
              width={1834}
              height={400}
              className="mx-auto mb-4 mt-2 h-10 w-auto"
            />
            <AdminNav groups={groups} />
          </div>
        </div>
      </aside>
      <div className="min-w-0 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0">
        <header className="sticky top-0 z-20 px-3 pt-3 sm:px-6">
          <div className="lg-glass flex items-center gap-2 rounded-full py-1.5 pe-1.5 ps-5">
            <h1 className="min-w-0 truncate text-lg font-bold">{current}</h1>
            <div className="ms-auto flex shrink-0 items-center gap-1">
              <AdminAlerts lang={lang} canOrders={caps.ordersRead} canSupport={caps.supportManage} />
              <Popover
                label={`${a.shell.account}: ${data.user.displayName}`}
                triggerClass="lg-press flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full p-1.5 hover:bg-fg/5 md:pe-3"
                panelClass="end-0 top-full mt-2 w-60 p-2"
                trigger={
                  <>
                    <span
                      aria-hidden
                      className="grid size-8 place-items-center rounded-full bg-gold text-sm font-bold text-fg"
                    >
                      {initial}
                    </span>
                    <span className="hidden max-w-40 truncate text-sm font-medium md:block">
                      {data.user.displayName}
                    </span>
                  </>
                }
              >
                <p className="truncate px-3 py-2 text-sm font-bold">{data.user.displayName}</p>
                <Form method="post" action={`${base}/logout`}>
                  <input type="hidden" name="_csrf" value={data.csrf} />
                  <button
                    type="submit"
                    className="flex min-h-11 w-full items-center gap-2 rounded-full px-3 text-sm hover:bg-fg/5"
                  >
                    <LogOut className="size-4" aria-hidden />
                    {a.auth.logout}
                  </button>
                </Form>
              </Popover>
            </div>
          </div>
        </header>
        <main className="p-4 sm:p-6">
          <Outlet context={{ csrf: data.csrf, caps: data.caps, name: data.user.displayName }} />
        </main>
        <footer className="px-4 py-3 text-xs text-muted sm:px-6">
          © {new Date().getFullYear()} {t.brand}
        </footer>
      </div>
      <nav
        aria-label={a.shell.tabs}
        className="lg-glass fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 flex rounded-[2rem] p-1 lg:hidden"
      >
        {tabs.map(({ label, to, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `${tab} flex-1 ${isActive ? tabOn : "text-fg"}`}
          >
            <Icon className="size-5" aria-hidden />
            <span className="max-w-full truncate">{label}</span>
          </NavLink>
        ))}
        {/* Not positioned, so the panel spans the whole bar. */}
        <Popover
          label={a.shell.more}
          className="flex min-w-0 flex-1"
          triggerClass={`${tab} ${inMore ? tabOn : "text-fg"}`}
          panelClass="inset-x-0 bottom-full mb-2"
          trigger={
            <>
              <Ellipsis className="size-5" aria-hidden />
              <span className="max-w-full truncate">{a.shell.more}</span>
            </>
          }
        >
          <div className="max-h-[70dvh] overflow-y-auto p-3">
            <AdminNav groups={groups} />
          </div>
        </Popover>
      </nav>
    </div>
  );
}

export type AdminOutletContext = {
  csrf: string;
  caps: Route.ComponentProps["loaderData"]["caps"];
  name: string;
};
