import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "~/i18n/context";
import { useSite } from "~/lib/site";
import { btnPrimary } from "~/components/ui";

const AUTOPLAY_MS = 5500;
const SWIPE_THRESHOLD = 40;

/** Full-width ad slider: swipe, arrow keys, dash buttons; autoplay pauses on hover, focus and touch. */
export function PromoSlider() {
  const { p, lang } = useT();
  const site = useSite();
  const reduce = useReducedMotion();
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const ar = lang === "ar";

  // Both pictures keep their left side empty for the text, in both languages.
  const slides = [
    {
      image: "/assets/banners/campaign-women.webp",
      title: site.banner(1, lang) ?? p.home.banner.styleTitle,
      cta: p.home.heroCta,
      to: `/${lang}/shop`,
      tone: "text-[#191715]",
    },
    {
      image: "/assets/banners/store-concept.webp",
      title: site.banner(2, lang) ?? p.home.branchesTitle,
      cta: p.home.branchesCta,
      to: `/${lang}/branches`,
      tone: "text-white",
    },
  ];
  const count = slides.length;
  const go = (index: number) => setCurrent((index + count) % count);
  /** Moves one slide in the reading direction when the movement goes towards the physical left. */
  const step = (leftward: boolean) => go(current + (leftward === ar ? -1 : 1));

  useEffect(() => {
    if (paused || reduce) return;
    // Depends on `current`, so a manual change restarts the wait.
    const timer = window.setTimeout(() => {
      if (document.visibilityState === "visible") setCurrent((x) => (x + 1) % count);
    }, AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [current, paused, reduce, count]);

  const PrevIcon = ar ? ChevronRight : ChevronLeft;
  const NextIcon = ar ? ChevronLeft : ChevronRight;
  const arrow =
    "absolute top-1/2 hidden h-16 w-11 -translate-y-1/2 place-items-center rounded-input bg-black/35 text-white hover:bg-black/55 md:grid";

  return (
    // The listeners only catch events bubbling up from the links and buttons inside the carousel.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <section
      className="relative touch-pan-y select-none overflow-hidden bg-[#1c1613]"
      aria-roledescription="carousel"
      aria-label={p.home.banner.label}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(e) => {
        touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        setPaused(true);
      }}
      onTouchEnd={(e) => {
        const start = touchStart.current;
        touchStart.current = null;
        setPaused(false);
        if (!start) return;
        const dx = e.changedTouches[0].clientX - start.x;
        const dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) >= SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) step(dx < 0);
      }}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        // An arrow key points where the reader wants to go, the opposite of a swipe.
        step(e.key === "ArrowRight");
      }}
    >
      <div
        className="flex transition-transform duration-700 ease-out"
        style={{ transform: `translateX(${(ar ? 1 : -1) * current * 100}%)` }}
      >
        {slides.map((slide, i) => (
          <div
            key={slide.image}
            className="w-full shrink-0"
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} / ${count}`}
            aria-hidden={i !== current}
          >
            <Link
              to={slide.to}
              tabIndex={i === current ? undefined : -1}
              draggable={false}
              className="relative block aspect-[32/15] max-h-[34rem] w-full focus-visible:-outline-offset-4"
            >
              <img
                src={slide.image}
                alt=""
                width={1600}
                height={750}
                draggable={false}
                // Not lazy: an off-screen slide would still be blank when it slides in.
                fetchPriority={i ? "low" : "high"}
                className="absolute inset-0 size-full object-cover object-[right_20%]"
              />
              <span className={`absolute inset-y-0 left-0 flex w-[39%] flex-col items-start justify-center gap-2 px-3 sm:gap-4 sm:px-8 md:px-16 ${slide.tone}`}>
                <span className="text-sm font-bold leading-snug sm:text-3xl lg:text-5xl">{slide.title}</span>
                <span className={`${btnPrimary} !px-2.5 !py-1.5 !text-[0.7rem] sm:!px-5 sm:!py-3 sm:!text-sm`}>{slide.cta}</span>
              </span>
            </Link>
          </div>
        ))}
      </div>

      <button type="button" className={`${arrow} start-2`} aria-label={p.home.banner.previous} onClick={() => go(current - 1)}>
        <PrevIcon className="size-7" aria-hidden />
      </button>
      <button type="button" className={`${arrow} end-2`} aria-label={p.home.banner.next} onClick={() => go(current + 1)}>
        <NextIcon className="size-7" aria-hidden />
      </button>
      <div className="absolute inset-x-0 bottom-0 flex justify-center">
        {slides.map((slide, i) => (
          <button
            key={slide.image}
            type="button"
            className="grid h-7 w-10 place-items-center"
            aria-label={p.home.banner.slide(i + 1)}
            aria-current={i === current}
            onClick={() => go(i)}
          >
            <span className={`block h-[3px] rounded-full shadow ${i === current ? "w-8 bg-brand" : "w-5 bg-white/80"}`} />
          </button>
        ))}
      </div>
    </section>
  );
}
