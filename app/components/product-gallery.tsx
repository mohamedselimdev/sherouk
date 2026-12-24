import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { productSrcSet } from "~/lib/images";

export type Shot = { src: string; pos: string; scale: number };

/** Slides the track to a photo (the offset is negative when the page is right-to-left). */
function slideTo(track: HTMLElement, index: number) {
  track.scrollTo({
    left: (getComputedStyle(track).direction === "rtl" ? -1 : 1) * index * track.clientWidth,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });
}

/** Snap-scroll photo track: touch swipes natively, mouse drags, arrows and thumbnails slide to a photo. */
export function ProductGallery({
  shots,
  alt,
  label,
  prevLabel,
  nextLabel,
  className = "",
}: {
  shots: Shot[];
  alt: string;
  label: (i: number, n: number) => string;
  prevLabel: string;
  nextLabel: string;
  className?: string;
}) {
  const [active, setActive] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const target = useRef<number | null>(null);
  const dragged = useRef(false);
  const many = shots.length > 1;

  // Arrows and thumbnails slide the track to the chosen photo.
  useEffect(() => {
    const t = track.current;
    if (!t?.clientWidth || Math.round(Math.abs(t.scrollLeft) / t.clientWidth) === active) return;
    target.current = active;
    slideTo(t, active);
  }, [active]);

  // A swipe moves the track by itself; photos passed on the way to a chosen one are not "open".
  const onScroll = () => {
    const t = track.current;
    if (!t?.clientWidth) return;
    const shown = Math.round(Math.abs(t.scrollLeft) / t.clientWidth);
    if (target.current !== null) {
      if (shown === target.current) target.current = null;
      return;
    }
    setActive(shown);
  };

  // Mouse drag (touch screens swipe natively).
  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const t = e.currentTarget;
    dragged.current = false;
    if (e.pointerType !== "mouse" || e.button !== 0 || !many) return;
    target.current = null;
    const x0 = e.clientX;
    const left0 = t.scrollLeft;
    const from = active;
    const move = (m: PointerEvent) => {
      const d = m.clientX - x0;
      if (!dragged.current && Math.abs(d) < 6) return;
      dragged.current = true;
      t.classList.add("is-dragging");
      t.scrollLeft = left0 - d;
    };
    const up = (u: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (!dragged.current) return;
      t.classList.remove("is-dragging");
      const d = u.clientX - x0;
      const fwd = getComputedStyle(t).direction === "rtl" ? d > 0 : d < 0;
      const far = Math.abs(d) > t.clientWidth * 0.15;
      const next = Math.min(shots.length - 1, Math.max(0, from + (far ? (fwd ? 1 : -1) : 0)));
      target.current = next;
      slideTo(t, next);
      setActive(next);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const arrow =
    "absolute top-1/2 z-10 hidden size-10 -translate-y-1/2 place-items-center rounded-full border border-sand bg-surface text-fg shadow-soft hover:bg-panel sm:grid";

  return (
    <section aria-label={label(active + 1, shots.length)} className={`grid gap-3 sm:grid-cols-[5rem_1fr] ${className}`}>
      {many ? (
        <ul className="order-2 flex gap-2 sm:order-1 sm:flex-col">
          {shots.map((s, i) => (
            <li key={i} className="flex-1 sm:flex-none">
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={label(i + 1, shots.length)}
                aria-current={active === i}
                className={`block w-full overflow-hidden rounded-input border-2 transition-colors ${active === i ? "border-gold" : "border-transparent"}`}
              >
                <span className="block aspect-square overflow-hidden bg-surface">
                  <img
                    src={s.src}
                    {...productSrcSet(s.src, `${Math.round(5 * s.scale)}rem`)}
                    alt=""
                    loading="lazy"
                    className="size-full object-contain"
                    style={{ objectPosition: s.pos, transform: `scale(${s.scale})` }}
                  />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="relative order-1 self-start overflow-hidden rounded-card bg-surface sm:order-2">
        <div
          ref={track}
          onScroll={onScroll}
          onPointerDown={startDrag}
          className="product-track flex aspect-[4/3] overflow-hidden"
        >
          {shots.map((s, i) => (
            <div key={`${s.src}-${i}`} className="product-slide aspect-[4/3] flex-[0_0_100%] overflow-hidden" aria-hidden={i !== active}>
              <img
                src={s.src}
                alt={i === active ? alt : ""}
                fetchPriority={i === 0 ? "high" : undefined}
                loading={i === 0 ? "eager" : "lazy"}
                decoding="async"
                width={800}
                height={600}
                draggable={false}
                className="size-full select-none object-contain p-3"
                style={{ objectPosition: s.pos, transform: `scale(${s.scale})` }}
              />
            </div>
          ))}
        </div>
        {many ? (
          <>
            <button type="button" className={`${arrow} start-3`} aria-label={prevLabel} onClick={() => setActive((c) => (c - 1 + shots.length) % shots.length)}>
              <ChevronLeft className="size-5 rtl:rotate-180" aria-hidden />
            </button>
            <button type="button" className={`${arrow} end-3`} aria-label={nextLabel} onClick={() => setActive((c) => (c + 1) % shots.length)}>
              <ChevronRight className="size-5 rtl:rotate-180" aria-hidden />
            </button>
            <span dir="ltr" className="absolute start-3 top-3 rounded-none bg-surface/90 px-2 py-1 text-xs">
              {active + 1} / {shots.length}
            </span>
          </>
        ) : null}
      </div>
    </section>
  );
}
