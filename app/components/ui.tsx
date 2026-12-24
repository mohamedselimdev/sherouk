import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Glasses,
  Headset,
  Heart,
  PackageCheck,
  RefreshCcw,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import type { StoreProduct } from "../../server/catalog/store";
import { colorHex, colorName } from "~/demo/data";
import { useT } from "~/i18n/context";
import { formatEGP } from "~/lib/format";
import { productSrcSet } from "~/lib/images";
import { useCart } from "~/lib/cart";

export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-input border border-gold bg-gold px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
export const btnOutline =
  "inline-flex items-center justify-center gap-2 rounded-input border border-gold px-5 py-3 text-sm font-semibold text-gold transition hover:bg-gold hover:text-white";
export const headerContainer = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";
/** Page content below the header spans the window; the small gutter keeps text off the screen edge. */
export const container = "w-full px-2 sm:px-3";

export const discountPct = (p: Pick<StoreProduct, "price" | "oldPrice">) =>
  p.oldPrice ? Math.round(((p.oldPrice - p.price) / p.oldPrice) * 100) : 0;

/** Arrow that points toward the reading end of the line (mirrors in RTL). */
export function EndArrow({ className }: { className?: string }) {
  const { lang } = useT();
  return lang === "ar" ? (
    <ChevronLeft className={className} aria-hidden />
  ) : (
    <ChevronRight className={className} aria-hidden />
  );
}

export function SectionHeading({
  title,
  href,
  linkLabel,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-3 sm:mb-5 flex items-end justify-between gap-4">
      <h2 className="text-lg font-bold sm:text-2xl text-fg">{title}</h2>
      {href && linkLabel ? (
        <Link
          to={href}
          className="inline-flex items-center gap-1 text-sm font-medium text-cta hover:underline"
        >
          {linkLabel}
          <EndArrow className="size-4" />
        </Link>
      ) : null}
    </div>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, i) => (
          <li key={item.label} className="flex items-center gap-1">
            {item.to ? (
              <Link to={item.to} className="hover:text-fg hover:underline">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-fg">
                {item.label}
              </span>
            )}
            {i < items.length - 1 ? <span aria-hidden>/</span> : null}
          </li>
        ))}
      </ol>
    </nav>
  );
}

const TRUST_ICONS = [Headset, PackageCheck, ShieldCheck, RefreshCcw];

export function TrustStrip({ className = "" }: { className?: string }) {
  const { p } = useT();
  return (
    <ul className={`grid grid-cols-4 gap-1.5 rounded-card bg-panel p-3 sm:gap-4 sm:p-4 ${className}`}>
      {p.trust.map((item, i) => {
        const Icon = TRUST_ICONS[i] ?? Headset;
        return (
          <li
            key={item.title}
            className="flex flex-col items-center justify-center gap-1.5 text-center sm:flex-row sm:gap-3 sm:text-start"
          >
            <Icon className="size-7 shrink-0 text-brown sm:size-8" strokeWidth={1.4} aria-hidden />
            <span className="text-[0.7rem] leading-snug sm:text-sm">
              <span className="block font-semibold">{item.title}</span>
              <span className="mt-1 block text-[0.62rem] font-normal leading-snug text-muted sm:text-xs">{item.body}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function Swatches({ colors, size = "sm" }: { colors: readonly string[]; size?: "sm" | "md" }) {
  const { lang } = useT();
  return (
    <ul className="flex items-center gap-1" aria-label={lang === "ar" ? "الألوان" : "Colours"}>
      {colors.map((c) => (
        <li key={c}>
          <span
            title={colorName(c, lang)}
            className={`block rounded-none border border-black/15 ${size === "sm" ? "size-2.5" : "size-5"}`}
            style={{ background: colorHex(c) }}
          >
            <span className="sr-only">{colorName(c, lang)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const WISH_KEY = "shrouk-demo-wishlist";
export const WISH_EVENT = "shrouk-wishlist-change";

export function readWish(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(WISH_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function WishlistButton({ productId, className = "" }: { productId: string; className?: string }) {
  const { p } = useT();
  const [on, setOn] = useState(false);
  useEffect(() => {
    // Same post-mount localStorage hydration as the cart.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOn(readWish().includes(productId));
  }, [productId]);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? p.common.wishlistRemove : p.common.wishlistAdd}
      onClick={() => {
        const next = on ? readWish().filter((s) => s !== productId) : [...readWish(), productId];
        try {
          localStorage.setItem(WISH_KEY, JSON.stringify(next));
        } catch {
          /* storage unavailable: toggle still reflects for this view */
        }
        window.dispatchEvent(new Event(WISH_EVENT));
        setOn(!on);
      }}
      className={`grid size-9 place-items-center text-[#ff6a00] hover:text-[#ff9a4d] ${className}`}
    >
      <Heart className={`size-6 ${on ? "fill-[#ff6a00]" : ""}`} aria-hidden />
    </button>
  );
}

export function AddToCartButton({
  product,
  colorKey,
  className = btnPrimary,
  compact = false,
  disabled = false,
  onMissingColor,
}: {
  product: StoreProduct;
  colorKey?: string;
  /** Set on the product page: adding without a colour is refused and this runs instead. */
  onMissingColor?: () => void;
  className?: string;
  compact?: boolean;
  disabled?: boolean;
}) {
  const { p, lang } = useT();
  const { add } = useCart();
  const [flash, setFlash] = useState(false);
  const chosen = product.colors.find((c) => c.colorKey === colorKey) ?? product.colors[0];
  return (
    <button
      type="button"
      disabled={disabled || !chosen}
      className={`${className} !border-[#ff6a00] !bg-[#ff6a00] !text-white`}
      aria-label={compact ? `${p.common.addToCart}: ${product.name[lang]}` : undefined}
      onClick={() => {
        if (!chosen) return;
        if (onMissingColor && product.colors.length > 1 && !colorKey) return onMissingColor();
        add(product, chosen, 1, !!colorKey);
        setFlash(true);
        window.setTimeout(() => setFlash(false), 1600);
      }}
    >
      {flash ? <Check className="size-4" aria-hidden /> : <ShoppingBag className="size-4" aria-hidden />}
      {compact ? (
        <span className="sr-only" aria-live="polite">
          {flash ? p.common.added : ""}
        </span>
      ) : (
        <span aria-live="polite">{flash ? p.common.added : p.common.addToCart}</span>
      )}
    </button>
  );
}

export function Price({
  product,
  className = "",
}: {
  product: Pick<StoreProduct, "price" | "oldPrice">;
  className?: string;
}) {
  const { lang } = useT();
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 ${className}`}>
      <span className="font-bold text-fg">{formatEGP(product.price, lang)}</span>
      {product.oldPrice ? (
        <span className="text-sm text-muted line-through">
          <span className="sr-only">{lang === "ar" ? "السعر السابق" : "Was"} </span>
          {formatEGP(product.oldPrice, lang)}
        </span>
      ) : null}
    </p>
  );
}

/** Product or category photo in a fixed landscape frame. */
export function ProductImage({
  src,
  className = "",
  sizes = "100vw",
}: {
  src: string | null;
  className?: string;
  sizes?: string;
}) {
  return (
    <div className={`aspect-[800/490] overflow-hidden rounded-input bg-white ${className}`}>
      {src ? (
        <img
          src={src}
          {...productSrcSet(src, sizes)}
          alt=""
          loading="lazy"
          width={800}
          height={490}
          className="size-full object-contain p-1"
        />
      ) : (
        <div className="grid size-full place-items-center text-muted">
          <Glasses className="size-10" aria-hidden />
        </div>
      )}
    </div>
  );
}

/** Round card button: adds a single-colour product at once, otherwise opens the product page to pick a colour. */
function QuickAdd({ product, href }: { product: StoreProduct; href: string }) {
  const { lang, p } = useT();
  const className = `${btnPrimary} size-9 shrink-0 !rounded-none !border-[#ff6a00] !bg-[#ff6a00] !p-0 !text-white`;
  if (product.inStock && product.colors.length > 1) {
    return (
      <Link to={href} aria-label={`${p.common.chooseColor}: ${product.name[lang]}`} className={className}>
        <ShoppingBag className="size-4" aria-hidden />
      </Link>
    );
  }
  return <AddToCartButton product={product} compact disabled={!product.inStock} className={className} />;
}

export function ProductCard({
  product,
  layout = "card",
  compact = false,
}: {
  product: StoreProduct;
  layout?: "card" | "row";
  compact?: boolean;
}) {
  const { lang, p } = useT();
  const pct = discountPct(product);
  const href = `/${lang}/p/${product.slug[lang]}`;
  const badge = pct ? `-${pct}%` : product.featured ? p.common.bestSeller : null;
  const colors = product.colors.map((c) => c.colorKey);
  const row = layout === "row";
  return (
    <article
      className={`relative flex h-full overflow-hidden rounded-card border border-sand bg-surface transition hover:shadow-soft ${row ? "gap-1 p-2" : "flex-col"}`}
    >
      <div className={`relative ${row ? "w-28 shrink-0 self-center sm:w-40" : "p-2 pb-0"}`}>
        {row ? (
          <ProductImage src={product.image} className="!aspect-square" sizes="(min-width: 640px) 10rem, 7rem" />
        ) : (
          <div
            className={`relative overflow-hidden rounded-input bg-white ${compact ? "aspect-[4/3] sm:aspect-auto sm:h-40" : "aspect-[3/2] sm:aspect-auto sm:h-56"}`}
          >
            {product.image ? (
              <img
                src={product.image}
                {...productSrcSet(product.image, "(min-width: 1024px) 25vw, 50vw")}
                alt=""
                loading="lazy"
                width={480}
                height={480}
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <div className="grid size-full place-items-center text-neutral-500">
                <Glasses className="size-10" aria-hidden />
              </div>
            )}
          </div>
        )}
        {badge ? (
          <span
            className={`absolute rounded-none bg-red-600 px-2 py-0.5 text-xs font-bold text-white ${row ? "start-0 top-1" : "start-2 top-4"}`}
          >
            <bdi dir={pct ? "ltr" : undefined}>{badge}</bdi>
          </span>
        ) : null}
        {row ? null : <WishlistButton productId={product.id} className="absolute end-3 top-2 z-10" />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-2 sm:p-3">
        <h3 className="line-clamp-2 text-sm font-semibold sm:text-base">
          <Link to={href} viewTransition className="after:absolute after:inset-0 hover:underline">
            {product.name[lang]}
          </Link>
        </h3>
        <p className="line-clamp-1 text-xs text-muted">{product.sub[lang]}</p>
        {compact ? null : <p className="mt-1 line-clamp-2 text-xs text-muted">{product.description[lang]}</p>}
        <div className="mt-2">
          <Swatches colors={colors} />
        </div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div className="min-w-0">
            {pct ? <p className="text-xs font-semibold text-cta">{p.common.save(pct)}</p> : null}
            <Price product={product} />
          </div>
          <div className="relative z-10 flex shrink-0 items-center gap-2">
            {row ? <WishlistButton productId={product.id} /> : null}
            <QuickAdd product={product} href={href} />
          </div>
        </div>
      </div>
    </article>
  );
}

export function PageHero({
  eyebrow,
  title,
  body,
  image,
  children,
}: {
  eyebrow?: string;
  title: string;
  body?: string;
  image: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="relative isolate overflow-hidden bg-[#f1f0ee] text-[#171514]">
      <img
        src={image}
        alt=""
        fetchPriority="high"
        className="absolute inset-0 -z-10 size-full object-cover object-right"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#f1f0ee] via-[#f1f0ee]/80 to-transparent" />
      <div className={`${container} py-12 sm:py-16 lg:py-20`}>
        <div className="mr-auto max-w-xl">
          {eyebrow ? <p className="text-sm font-semibold text-cta">{eyebrow}</p> : null}
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">{title}</h1>
          {body ? <p className="mt-3 max-w-md text-base text-[#171514] sm:text-lg">{body}</p> : null}
          {children ? <div className="mt-6 flex flex-wrap gap-3">{children}</div> : null}
        </div>
      </div>
    </section>
  );
}
