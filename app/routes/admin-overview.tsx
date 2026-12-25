import { useEffect, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Link, useNavigation, useOutletContext } from "react-router";
import { Boxes, Percent, ShoppingCart, SlidersHorizontal, UserPlus, Wallet } from "lucide-react";
import type { Route } from "./+types/admin-overview";
import { Popover, Segmented } from "~/components/admin-controls";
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

function TrendChart({
  series,
  label,
  hint,
  format,
}: {
  series: { day: string; value: number }[];
  label: string;
  hint: string;
  format: (day: string, value: number) => string;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const w = 640;
  const h = 200;
  const max = Math.max(1, ...series.map((s) => s.value));
  const step = series.length > 1 ? w / (series.length - 1) : w;
  const pts: [number, number][] = series.map((s, i) => [
    i * step,
    h - 6 - (Math.max(0, s.value) / max) * (h - 20),
  ]);
  const line = smoothPath(pts);

  const last = series.length - 1;
  const at = picked !== null && picked <= last ? picked : null;
  const clamp = (i: number) => Math.min(last, Math.max(0, i));
  const onPointer = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (last >= 0) setPicked(clamp(Math.round(((e.clientX - box.left) / box.width) * last)));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") return setPicked(null);
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setPicked(at === null ? last : clamp(at + (e.key === "ArrowLeft" ? -1 : 1)));
  };
  const text = at === null ? "" : format(series[at]!.day, series[at]!.value);
  const x = at === null || last < 1 ? 0 : (at / last) * 100;

  return (
    // Focusable so that the arrow keys can step through the days.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      dir="ltr"
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      role="group"
      aria-label={`${label}. ${hint}`}
      onPointerMove={onPointer}
      onPointerDown={onPointer}
      // A finger lifting also "leaves"; keep the value on screen after a tap.
      onPointerLeave={(e) => e.pointerType === "mouse" && setPicked(null)}
      onBlur={() => setPicked(null)}
      onKeyDown={onKeyDown}
      className="relative h-52 touch-pan-y"
    >
      <svg viewBox={`0 0 ${w} ${h}`} aria-hidden className="h-full w-full" preserveAspectRatio="none">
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
      {at === null ? null : (
        <>
          <span className="pointer-events-none absolute inset-y-0 w-px bg-fg/30" style={{ left: `${x}%` }} />
          <span
            className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-gold shadow"
            style={{ left: `${x}%`, top: `${(pts[at]![1] / h) * 100}%` }}
          />
          <span
            data-tooltip
            dir="auto"
            className="pointer-events-none absolute top-0 whitespace-nowrap rounded-xl bg-fg px-3 py-1 text-xs font-semibold text-white"
            // Shifting by the same percentage keeps the box inside the plot at both ends.
            style={{ left: `${x}%`, transform: `translateX(-${x}%)` }}
          >
            {text}
          </span>
        </>
      )}
      <p aria-live="polite" className="sr-only">
        {text}
      </p>
    </div>
  );
}

const card = "rounded-[2rem_1rem_2rem_1rem] bg-surface p-5 shadow-sm";
const pill = "rounded-full px-3 py-1 text-xs font-semibold";
const head = "mb-4 flex flex-wrap items-center justify-between gap-2";

const SECTIONS = ["trend", "top", "branches", "recent", "low"] as const;
type Section = (typeof SECTIONS)[number];
const SECTIONS_KEY = "shrouk-admin-sections";

function useHiddenSections() {
  const [hidden, setHidden] = useState<Section[]>([]);
  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(SECTIONS_KEY) ?? "[]");
      // Read after hydration so server and client markup match.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Array.isArray(stored)) setHidden(SECTIONS.filter((s) => stored.includes(s)));
    } catch {
      /* storage blocked or unreadable: show everything */
    }
  }, []);
  const save = (next: Section[]) => {
    setHidden(next);
    try {
      localStorage.setItem(SECTIONS_KEY, JSON.stringify(next));
    } catch {
      /* storage blocked: the choice lasts until reload */
    }
  };
  return [hidden, save] as const;
}

export default function AdminOverview({ loaderData }: Route.ComponentProps) {
  const { a, p, lang } = useT();
  const { name } = useOutletContext<AdminOutletContext>();
  const d = a.dashboard;
  const { data, days } = loaderData;
  const navigation = useNavigation();
  const [hidden, setHidden] = useHiddenSections();
  const [trendBy, setTrendBy] = useState<"revenue" | "orders">("revenue");
  const [topBy, setTopBy] = useState<"units" | "revenue">("units");
  const [branchBy, setBranchBy] = useState<"revenue" | "orders">("revenue");
  const [payment, setPayment] = useState<"all" | "paid" | "unpaid">("all");
  if (!data) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{d.title}</h1>
        <p className="rounded-2xl bg-panel p-6 text-muted">{d.noAccess}</p>
      </div>
    );
  }
  const k = data.kpis;
  const kpis = [
    {
      label: d.netRevenue,
      value: formatEGP(k.netRevenuePiasters, lang),
      icon: Wallet,
      sub: `${d.gross}: ${formatEGP(k.grossPiasters, lang)} · ${d.refunds}: ${formatEGP(k.refundsPiasters, lang)}`,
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
  const topKey = topBy === "units" ? "units" : "revenuePiasters";
  const top = [...data.topProducts].sort((x, y) => y[topKey] - x[topKey]);
  const maxTop = Math.max(1, ...top.map((t) => t[topKey]));
  const branchKey = branchBy === "orders" ? "orders" : "revenuePiasters";
  const branchRows = [...data.branches].sort((x, y) => y[branchKey] - x[branchKey]);
  const maxBranch = Math.max(1, ...branchRows.map((b) => b[branchKey]));
  const recent = data.recentOrders.filter(
    (o) =>
      payment === "all" ||
      (payment === "paid"
        ? o.paymentStatus === "paid"
        : ["unpaid", "awaiting_collection", "failed"].includes(o.paymentStatus)),
  );
  const sectionNames: Record<Section, string> = {
    trend: d.trendSection,
    top: d.topProducts,
    branches: d.branches,
    recent: d.recent,
    low: d.lowStock,
  };
  const show = (section: Section) => !hidden.includes(section);
  const pendingDays = navigation.location && new URLSearchParams(navigation.location.search).get("days");
  const maxLow = Math.max(1, ...data.lowStock.map((l) => l.available));
  const R = 40;
  const C = 2 * Math.PI * R;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="grid size-14 place-items-center rounded-full bg-gold text-xl font-bold text-fg"
          >
            {name.trim().charAt(0).toUpperCase()}
          </span>
          <div>
            <h2 className="text-2xl font-bold">{d.welcome(name)}</h2>
            <p className="text-sm text-muted">{d.welcomeSub}</p>
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <nav aria-label={d.range} className="lg-seg">
            {RANGES.map((r) => (
              <Link
                key={r}
                to={`?days=${r}`}
                preventScrollReset
                aria-current={r === days}
                className={`lg-press ${pendingDays === String(r) ? "animate-pulse opacity-60" : ""}`}
              >
                {d.last(r)}
              </Link>
            ))}
          </nav>
          <Popover
            label={d.customise}
            className="relative ms-auto"
            triggerClass="lg-press flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 text-sm shadow-sm"
            panelClass="end-0 top-full mt-2 w-60 p-2"
            trigger={
              <>
                <SlidersHorizontal className="size-4" aria-hidden />
                {d.customise}
              </>
            }
          >
            {SECTIONS.map((section) => (
              <label
                key={section}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-full px-3 text-sm hover:bg-fg/5"
              >
                <input
                  type="checkbox"
                  className="size-5 accent-[#b84300]"
                  checked={show(section)}
                  onChange={() =>
                    setHidden(show(section) ? [...hidden, section] : hidden.filter((s) => s !== section))
                  }
                />
                {sectionNames[section]}
              </label>
            ))}
            <button
              type="button"
              onClick={() => setHidden([])}
              className="min-h-11 w-full rounded-full px-3 text-sm font-semibold text-[#b84300] hover:bg-fg/5"
            >
              {d.showAll}
            </button>
          </Popover>
        </div>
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
          className="flex min-h-11 items-center gap-1 rounded-full border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm"
        >
          {d.attention}: <strong>{data.needsAttention}</strong>
        </Link>
      ) : null}

      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((x) => {
          const Icon = x.icon;
          return (
            <li key={x.label} className={`${card} flex items-center gap-4`}>
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gold/15 text-[#b84300]">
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
        {show("trend") ? (
          <section className={`${card} min-w-0 lg:col-span-2`} aria-labelledby="trend-h">
            <div className={head}>
              <h2 id="trend-h" className="text-lg font-bold">
                {trendBy === "revenue" ? d.trend : d.trendOrders}
              </h2>
              <Segmented
                label={d.metric}
                value={trendBy}
                onChange={setTrendBy}
                options={[
                  ["revenue", d.revenue],
                  ["orders", d.orders],
                ]}
              />
            </div>
            <TrendChart
              series={data.series.map((s) => ({
                day: s.day,
                value: trendBy === "revenue" ? s.revenuePiasters : s.orders,
              }))}
              label={trendBy === "revenue" ? d.trend : d.trendOrders}
              hint={d.chartHint}
              format={(day, value) =>
                `${new Date(day).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", {
                  day: "numeric",
                  month: "short",
                  timeZone: "UTC",
                })}: ${trendBy === "revenue" ? formatEGP(value, lang) : d.ordersCount(value)}`
              }
            />
            <p className="mt-1 flex justify-between text-xs text-muted" dir="ltr">
              <span>{data.series[0]?.day}</span>
              <span>{data.series.at(-1)?.day}</span>
            </p>
          </section>
        ) : null}
        <section
          className={`${card} flex flex-col items-center justify-center gap-2 ${show("trend") ? "" : "lg:col-span-3"}`}
          aria-labelledby="paid-h"
        >
          <h2 id="paid-h" className="text-lg font-bold">
            {d.paidShare}
          </h2>
          <svg viewBox="0 0 100 100" className="size-36" role="img" aria-label={`${paidPct}%`}>
            <circle
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.1"
              strokeWidth="10"
            />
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
        {show("top") ? (
          <section className={card} aria-labelledby="top-h">
            <div className={head}>
              <h2 id="top-h" className="text-lg font-bold">
                {d.topProducts}
              </h2>
              <Segmented
                label={d.metric}
                value={topBy}
                onChange={setTopBy}
                options={[
                  ["units", d.unitsMetric],
                  ["revenue", d.revenue],
                ]}
              />
            </div>
            {top.length === 0 ? (
              <p className="text-sm text-muted">{d.none}</p>
            ) : (
              <ol className="grid gap-4 text-sm">
                {top.map((t, i) => (
                  <li key={t.sku} className="grid gap-1">
                    <div className="flex items-center gap-3">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-gold text-xs font-bold text-fg">
                        {i + 1}
                      </span>
                      <span className="min-w-0 flex-1 font-medium">{t.name}</span>
                      <span className="text-muted">
                        {topBy === "units" ? `${t.units} ${d.units2}` : formatEGP(t.revenuePiasters, lang)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-fg/5">
                      <div
                        className="h-full rounded-full bg-gold"
                        style={{ width: `${(t[topKey] / maxTop) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ) : null}
        {show("branches") ? (
          <section className={card} aria-labelledby="br-h">
            <div className={head}>
              <h2 id="br-h" className="text-lg font-bold">
                {d.branches}
              </h2>
              <Segmented
                label={d.metric}
                value={branchBy}
                onChange={setBranchBy}
                options={[
                  ["revenue", d.revenue],
                  ["orders", d.orders],
                ]}
              />
            </div>
            {branchRows.length === 0 ? (
              <p className="text-sm text-muted">{d.none}</p>
            ) : (
              <ul className="grid gap-4 text-sm">
                {branchRows.map((b) => (
                  <li key={b.branchId} className="grid gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{b.name}</span>
                      <span className="text-muted">
                        {branchBy === "orders" ? d.ordersCount(b.orders) : formatEGP(b.revenuePiasters, lang)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-fg/5">
                      <div
                        className="h-full rounded-full bg-gold"
                        style={{ width: `${(b[branchKey] / maxBranch) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}
        {show("recent") ? (
          <section className={card} aria-labelledby="recent-h">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="recent-h" className="text-lg font-bold">
                {d.recent}
              </h2>
              <Link
                to={`/${lang}/admin/orders`}
                className="inline-flex min-h-11 items-center text-sm font-medium text-[#b84300] hover:underline"
              >
                {d.viewAll}
              </Link>
            </div>
            <div className="mb-3">
              <Segmented
                label={d.filter}
                value={payment}
                onChange={setPayment}
                options={[
                  ["all", d.all],
                  ["paid", d.paid],
                  ["unpaid", d.unpaid],
                ]}
              />
            </div>
            {recent.length === 0 ? (
              <p className="text-sm text-muted">{data.recentOrders.length === 0 ? d.none : d.noMatch}</p>
            ) : (
              <ul className="grid gap-1 text-sm">
                {recent.map((o) => (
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
                        className={`${pill} ${o.paymentStatus === "paid" ? "bg-green-500/15 text-green-700" : "bg-gold/15 text-[#b84300]"}`}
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
        ) : null}
        {show("low") ? (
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
                      <span className={`${pill} bg-gold/15 text-[#b84300]`}>{l.available}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-fg/5">
                      <div
                        className="h-full rounded-full bg-red-500"
                        style={{ width: `${(l.available / maxLow) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
