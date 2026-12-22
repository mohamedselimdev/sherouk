import { Link, useOutletContext } from "react-router";
import { Boxes, Percent, ShoppingCart, UserPlus, Wallet } from "lucide-react";
import type { Route } from "./+types/admin-overview";
import { useT } from "~/i18n/context";
import type { AdminOutletContext } from "~/layouts/admin";
import { formatEGP } from "~/lib/format";
import { overview } from "../../server/reporting/overview";
import { requireStaff } from "../../server/http/session";

export function meta({ params }: Route.MetaArgs) {
  return [
    { title: `${params.lang === "ar" ? "نظرة عامة" : "Overview"} | SHROUK` },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

const RANGES = [7, 30, 90] as const;

export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { principal, scope } = await requireStaff(request, context, { lang: params.lang });
  const asked = Number(new URL(request.url).searchParams.get("days"));
  const days = (RANGES as readonly number[]).includes(asked) ? asked : 30;
  return {
    data: await overview(scope.db, principal, { days, locale: params.lang === "en" ? "en" : "ar" }),
    days,
  };
}

function smoothPath(pts: [number, number][]) {
  if (pts.length < 2) return "";
  let d = `M${pts[0]![0]},${pts[0]![1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
  }
  return d;
}

function RevenueChart({
  series,
  label,
}: {
  series: { day: string; revenuePiasters: number }[];
  label: string;
}) {
  const w = 640;
  const h = 200;
  const max = Math.max(1, ...series.map((s) => s.revenuePiasters));
  const step = series.length > 1 ? w / (series.length - 1) : w;
  const pts: [number, number][] = series.map((s, i) => [
    i * step,
    h - 6 - (Math.max(0, s.revenuePiasters) / max) * (h - 20),
  ]);
  const line = smoothPath(pts);
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={label}
      className="h-52 w-full"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="rev-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ff6a00" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ff6a00" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3].map((i) => (
        <line
          key={i}
          x1="0"
          x2={w}
          y1={(h / 4) * i + 1}
          y2={(h / 4) * i + 1}
          stroke="currentColor"
          strokeOpacity="0.08"
          strokeDasharray="4 6"
        />
      ))}
      {line ? <path d={`${line} L${w},${h} L0,${h} Z`} fill="url(#rev-fill)" /> : null}
      <path
        d={line}
        fill="none"
        stroke="#ff6a00"
        strokeWidth="3"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const card = "rounded-[2rem_1rem_2rem_1rem] bg-surface p-5 shadow-sm";
const pill = "rounded-full px-3 py-1 text-xs font-semibold";

export default function AdminOverview({ loaderData }: Route.ComponentProps) {
  const { a, p, lang } = useT();
  const { name } = useOutletContext<AdminOutletContext>();
  const d = a.dashboard;
  const { data, days } = loaderData;
  if (!data) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{d.title}</h1>
        <p className="rounded-card bg-panel p-6 text-muted">{d.noAccess}</p>
      </div>
    );
  }
  const k = data.kpis;
  const kpis = [
    {
      label: d.netRevenue,
      value: formatEGP(k.netRevenuePiasters, lang),
      icon: Wallet,
      sub: `${d.gross}: ${formatEGP(k.grossPiasters, lang)} � ${d.refunds}: ${formatEGP(k.refundsPiasters, lang)}`,
    },
    { label: d.orders, value: String(k.orders), icon: ShoppingCart, sub: `${d.paidOrders}: ${k.paidOrders}` },
    {
      label: d.avgOrder,
      value: formatEGP(k.averageOrderPiasters, lang),
      icon: Percent,
      sub: `${d.units}: ${k.unitsSold}`,
    },
    ...(k.newCustomers === null
      ? []
      : [{ label: d.newCustomers, value: String(k.newCustomers), icon: UserPlus, sub: "" }]),
  ];
  const paidPct = k.orders > 0 ? Math.round((k.paidOrders / k.orders) * 100) : 0;
  const maxBranch = Math.max(1, ...data.branches.map((b) => b.revenuePiasters));
  const maxUnits = Math.max(1, ...data.topProducts.map((t) => t.units));
  const maxLow = Math.max(1, ...data.lowStock.map((l) => l.available));
  const R = 40;
  const C = 2 * Math.PI * R;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="grid size-14 place-items-center rounded-full bg-gold text-xl font-bold text-white"
          >
            {name.trim().charAt(0).toUpperCase()}
          </span>
          <div>
            <h2 className="text-2xl font-bold">{d.welcome(name)}</h2>
            <p className="text-sm text-muted">{d.welcomeSub}</p>
          </div>
        </div>
        <nav aria-label={d.last(days)} className="flex gap-2 rounded-full bg-surface p-1 shadow-sm">
          {RANGES.map((r) => (
            <Link
              key={r}
              to={`?days=${r}`}
              aria-current={r === days}
              className={`rounded-full px-4 py-2 text-sm ${r === days ? "bg-gold font-semibold text-white" : "hover:bg-fg/5"}`}
            >
              {d.last(r)}
            </Link>
          ))}
        </nav>
      </div>
      <p className="text-xs text-muted">
        {d.coverage} {d.refreshed}:{" "}
        <time dateTime={data.generatedAt.toISOString()}>
          {data.generatedAt.toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", { timeZone: "Africa/Cairo" })}
        </time>
      </p>
      {data.needsAttention > 0 ? (
        <Link
          to={`/${lang}/admin/orders`}
          role="alert"
          className="block rounded-full border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm"
        >
          {d.attention}: <strong>{data.needsAttention}</strong>
        </Link>
      ) : null}

      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((x) => {
          const Icon = x.icon;
          return (
            <li key={x.label} className={`${card} flex items-center gap-4`}>
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gold/15 text-gold">
                <Icon className="size-6" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm text-muted">{x.label}</p>
                <p className="text-2xl font-bold">{x.value}</p>
                {x.sub ? <p className="text-xs text-muted">{x.sub}</p> : null}
              </div>
            </li>
          );
        })}
        <li className={`${card} text-sm text-muted`}>
          <p className="font-semibold text-fg">{d.conversion}</p>
          <p>{d.conversionNa}</p>
        </li>
      </ul>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className={`${card} lg:col-span-2`} aria-labelledby="trend-h">
          <h2 id="trend-h" className="mb-3 text-lg font-bold">
            {d.trend}
          </h2>
          <RevenueChart series={data.series} label={d.trend} />
          <p className="mt-1 flex justify-between text-xs text-muted" dir="ltr">
            <span>{data.series[0]?.day}</span>
            <span>{data.series.at(-1)?.day}</span>
          </p>
        </section>
        <section className={`${card} flex flex-col items-center justify-center gap-2`} aria-labelledby="paid-h">
          <h2 id="paid-h" className="text-lg font-bold">
            {d.paidShare}
          </h2>
          <svg viewBox="0 0 100 100" className="size-36" role="img" aria-label={`${paidPct}%`}>
            <circle cx="50" cy="50" r={R} fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="10" />
            <circle
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke="#ff6a00"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${(C * paidPct) / 100} ${C}`}
              transform="rotate(-90 50 50)"
            />
            <text x="50" y="56" textAnchor="middle" className="fill-current text-[20px] font-bold">
              {paidPct}%
            </text>
          </svg>
          <p className="text-xs text-muted">
            {k.paidOrders} / {k.orders}
          </p>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card} aria-labelledby="top-h">
          <h2 id="top-h" className="mb-4 text-lg font-bold">
            {d.topProducts}
          </h2>
          {data.topProducts.length === 0 ? (
            <p className="text-sm text-muted">{d.none}</p>
          ) : (
            <ol className="grid gap-4 text-sm">
              {data.topProducts.map((t, i) => (
                <li key={t.sku} className="grid gap-1">
                  <div className="flex items-center gap-3">
                    <span className="grid size-6 place-items-center rounded-full bg-gold text-xs font-bold text-white">
                      {i + 1}
                    </span>
                    <span className="flex-1 font-medium">{t.name}</span>
                    <span className="text-muted">
                      {t.units} {d.units2} � {formatEGP(t.revenuePiasters, lang)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-fg/5">
                    <div className="h-full rounded-full bg-gold" style={{ width: `${(t.units / maxUnits) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className={card} aria-labelledby="br-h">
          <h2 id="br-h" className="mb-4 text-lg font-bold">
            {d.branches}
          </h2>
          {data.branches.length === 0 ? (
            <p className="text-sm text-muted">{d.none}</p>
          ) : (
            <ul className="grid gap-4 text-sm">
              {data.branches.map((b) => (
                <li key={b.branchId} className="grid gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{b.name}</span>
                    <span className="text-muted">
                      {b.orders} � {formatEGP(b.revenuePiasters, lang)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-fg/5">
                    <div
                      className="h-full rounded-full bg-gold"
                      style={{ width: `${(b.revenuePiasters / maxBranch) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={card} aria-labelledby="recent-h">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="recent-h" className="text-lg font-bold">
              {d.recent}
            </h2>
            <Link to={`/${lang}/admin/orders`} className="text-sm font-medium text-gold hover:underline">
              {d.viewAll}
            </Link>
          </div>
          {data.recentOrders.length === 0 ? (
            <p className="text-sm text-muted">{d.none}</p>
          ) : (
            <ul className="grid gap-1 text-sm">
              {data.recentOrders.map((o) => (
                <li key={o.ref}>
                  <Link
                    to={`/${lang}/admin/orders/${o.ref}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-2 py-2 hover:bg-fg/5"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{o.contactName}</span>
                      <span dir="ltr" className="font-mono text-xs text-muted">
                        {o.ref}
                      </span>
                    </span>
                    <span
                      className={`${pill} ${o.paymentStatus === "paid" ? "bg-green-500/15 text-green-700" : "bg-gold/15 text-gold"}`}
                    >
                      {p.order.status[o.status as keyof typeof p.order.status]}
                    </span>
                    <span className="font-semibold">{formatEGP(o.totalPiasters, lang)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={card} aria-labelledby="low-h">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="low-h" className="flex items-center gap-2 text-lg font-bold">
              <Boxes className="size-5" aria-hidden />
              {d.snapshot}
            </h2>
            <span className={`${pill} bg-red-500/10 text-red-700`}>{d.lowItems(data.lowStock.length)}</span>
          </div>
          {data.lowStock.length === 0 ? (
            <p className="text-sm text-muted">{d.none}</p>
          ) : (
            <ul className="grid gap-3 text-sm">
              {data.lowStock.map((l) => (
                <li key={`${l.sku}-${l.branch}`} className="grid gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      {l.name} <span className="text-xs text-muted">({l.branch})</span>
                    </span>
                    <span className={`${pill} bg-gold/15 text-gold`}>{l.available}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-fg/5">
                    <div className="h-full rounded-full bg-red-500" style={{ width: `${(l.available / maxLow) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
