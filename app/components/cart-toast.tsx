import { useEffect } from "react";
import { Link } from "react-router";
import { CircleCheck, X } from "lucide-react";
import { useT } from "~/i18n/context";
import { useCart } from "~/lib/cart";
import { btnOutline, btnPrimary } from "~/components/ui";

/** Confirmation that appears under the header after an item is added to the cart. */
export function CartToast() {
  const { lang, p } = useT();
  const { lastAdded, dismissAdded } = useCart();

  useEffect(() => {
    if (!lastAdded) return;
    const timer = window.setTimeout(dismissAdded, 6000);
    return () => window.clearTimeout(timer);
  }, [lastAdded, dismissAdded]);

  if (!lastAdded) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-50 px-3">
      <div
        role="status"
        className="pointer-events-auto mx-auto w-full max-w-md rounded-card border border-sand bg-surface p-4 shadow-soft"
      >
        <div className="flex items-start gap-3">
          {lastAdded.image && (
            <img
              src={lastAdded.image}
              alt=""
              width={64}
              height={64}
              className="size-16 shrink-0 rounded-input bg-panel object-contain"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-cta">
              <CircleCheck className="size-4" aria-hidden />
              {p.common.added}
            </p>
            <p className="mt-1 line-clamp-2 font-semibold">{lastAdded.name[lang]}</p>
            <p className="text-sm text-muted">
              {p.cart.qty}: {lastAdded.qty}
            </p>
          </div>
          <button
            type="button"
            onClick={dismissAdded}
            aria-label={p.cart.remove}
            className="text-muted hover:text-fg"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={dismissAdded} className={btnOutline}>
            {p.cart.continue}
          </button>
          <Link to={`/${lang}/cart`} onClick={dismissAdded} className={btnPrimary}>
            {p.cart.checkout}
          </Link>
        </div>
      </div>
    </div>
  );
}
