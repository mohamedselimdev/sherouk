import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { DIRECTION } from "~/i18n/config";
import { useT } from "~/i18n/context";
import { BRANCHES } from "~/demo/data";
import { useSite } from "~/lib/site";
import { container } from "./ui";

const SOCIAL_LINKS = [
  {
    key: "instagram",
    label: "Instagram",
    path: "M12 2.2c3.2 0 3.6 0 4.8.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-3.3-.1-4.8-1.7-4.9-4.9C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8C2.4 3.9 3.9 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2zM12 0C8.7 0 8.3 0 7.1.1 2.7.3.3 2.7.1 7.1 0 8.3 0 8.7 0 12s0 3.7.1 4.9c.2 4.4 2.6 6.8 7 7 1.2.1 1.6.1 4.9.1s3.7 0 4.9-.1c4.4-.2 6.8-2.6 7-7 .1-1.2.1-1.6.1-4.9s0-3.7-.1-4.9c-.2-4.4-2.6-6.8-7-7C15.7 0 15.3 0 12 0zm0 5.8a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.4-11.8a1.4 1.4 0 1 0 0 2.9 1.4 1.4 0 0 0 0-2.9z",
  },
  {
    key: "facebook",
    label: "Facebook",
    path: "M24 12.1C24 5.4 18.6 0 12 0S0 5.4 0 12.1c0 6 4.4 11 10.1 11.9v-8.4H7.1v-3.5h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9v2.3h3.4l-.5 3.5h-2.8V24C19.6 23.1 24 18.1 24 12.1z",
  },
  {
    key: "tiktok",
    label: "TikTok",
    path: "M12.5 0h4c.3 2.2 1.5 3.8 3.6 4.4.6.2 1.2.3 1.9.3v4c-2 0-3.8-.6-5.4-1.7v7.9c0 4-2.9 7.1-6.8 7.1A6.9 6.9 0 0 1 2.9 15c0-4.2 3.6-7.4 7.8-6.8v4.1c-1.9-.6-3.8.8-3.8 2.8 0 1.6 1.3 2.9 2.9 2.9s2.7-1.3 2.7-3.1V0z",
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    path: "M20.52 3.48A11.82 11.82 0 0 0 12.07 0C5.5 0 .16 5.34.16 11.91c0 2.1.55 4.15 1.6 5.95L.06 24l6.3-1.65a11.86 11.86 0 0 0 5.7 1.45h.01c6.57 0 11.91-5.34 11.91-11.91 0-3.18-1.24-6.16-3.46-8.41Zm-8.45 18.3h-.01a9.89 9.89 0 0 1-5.04-1.38l-.36-.21-3.74.98 1-3.65-.24-.38a9.86 9.86 0 0 1-1.52-5.23c0-5.45 4.44-9.89 9.9-9.89a9.83 9.83 0 0 1 7 2.9 9.82 9.82 0 0 1 2.9 7c0 5.46-4.44 9.9-9.89 9.9Zm5.42-7.42c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15s-.77.97-.94 1.17c-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.48-1.75-1.65-2.04-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z",
  },
] as const;

/** Floating WhatsApp button. It rises above the footer bar while that is on screen, so the credit stays visible. */
function WhatsAppFloat({ path }: { path: string }) {
  const { whatsapp } = useSite();
  const button = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const bar = document.querySelector(".footer-bar");
    if (!bar) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const lift = entry!.isIntersecting ? Math.round(entry!.intersectionRect.height) : 0;
        button.current?.style.setProperty("--wa-lift", `${lift}px`);
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  return (
    <a ref={button} href={whatsapp} aria-label="WhatsApp" className="wa-float">
      <svg viewBox="0 0 24 24" className="size-7" fill="currentColor" aria-hidden="true">
        <path d={path} />
      </svg>
    </a>
  );
}

export function Footer() {
  const { t, p, lang } = useT();
  const site = useSite();
  const phone = site.phone ?? BRANCHES[0]!.phone;
  const link = "hover:underline";
  return (
    <footer className="border-t-2 border-gold bg-footer-bg text-footer-fg">
      <div className={`${container} grid grid-cols-2 gap-x-6 gap-y-8 py-10 lg:grid-cols-4`}>
        <div className="col-span-2 lg:col-span-1">
          <img
            src="/assets/brand/shrouk-logo-dark.webp"
            alt=""
            width={600}
            height={131}
            loading="lazy"
            className="h-11 w-auto"
          />
          <p className="mt-3 text-sm opacity-80">{t.tagline}</p>
        </div>
        <nav aria-label={p.footer.shop}>
          <h2 className="mb-3 font-semibold">{p.footer.shop}</h2>
          <ul className="space-y-2 text-sm opacity-90">
            <li>
              <Link className={link} to={`/${lang}/c/sunglasses`}>
                {t.nav.sunglasses}
              </Link>
            </li>
            <li>
              <Link className={link} to={`/${lang}/c/prescription`}>
                {t.nav.prescription}
              </Link>
            </li>
            <li>
              <Link className={link} to={`/${lang}/c/lenses`}>
                {t.nav.lenses}
              </Link>
            </li>
            <li>
              <Link className={link} to={`/${lang}/c/kids`}>
                {t.nav.kids}
              </Link>
            </li>
          </ul>
        </nav>
        <nav aria-label={p.footer.info}>
          <h2 className="mb-3 font-semibold">{p.footer.info}</h2>
          <ul className="space-y-2 text-sm opacity-90">
            <li>
              <Link className={link} to={`/${lang}/about`}>
                {t.nav.about}
              </Link>
            </li>
            <li>
              <Link className={link} to={`/${lang}/contact`}>
                {t.nav.contact}
              </Link>
            </li>
            <li>
              <Link className={link} to={`/${lang}/blog`}>
                {t.nav.blog}
              </Link>
            </li>
            <li>
              <Link className={link} to={`/${lang}/branches`}>
                {t.nav.branches}
              </Link>
            </li>
            <li>
              <Link className={link} to={`/${lang}/order`}>
                {p.order.lookupTitle}
              </Link>
            </li>
          </ul>
        </nav>
        <div className="col-span-2 lg:col-span-1">
          <h2 className="mb-3 font-semibold">{p.footer.help}</h2>
          <p className="text-sm opacity-80">{p.footer.helpBody}</p>
          <a href={`tel:${phone.replace(/\s/g, "")}`} dir="ltr" className="mt-2 inline-block text-sm hover:underline">
            {phone}
          </a>
          <p className="mt-4 text-sm font-semibold">{p.footer.follow}</p>
          <ul className="mt-1 flex gap-1">
            {SOCIAL_LINKS.map(({ key, label, path }) => (
              <li key={key}>
                <a
                  href={site[key]}
                  aria-label={label}
                  title={label}
                  className="grid size-12 place-items-center text-[#ff7a1a] transition hover:text-[#ff9a4d]"
                >
                  <svg viewBox="0 0 24 24" className="size-7" fill="currentColor" aria-hidden="true">
                    <path d={path} />
                  </svg>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="footer-bar border-t border-white/15">
        <div
          dir="ltr"
          className={`w-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 py-3 text-xs`}
        >
          <span dir={DIRECTION[lang]} className="min-w-0">
            {t.footer.rights} {new Date().getFullYear().toLocaleString(lang === "ar" ? "ar-EG" : "en-US", { useGrouping: false })}
          </span>
          <a
            href="https://mohamedselim.dev/ar"
            aria-label="Developed by Mohamed Selim"
            className="ms-auto flex min-h-11 shrink-0 items-center gap-2 px-2"
          >
            <span aria-hidden="true">Developed by</span>
            {/* The transparent logo is used as a mask filled with the text colour, so it stays readable on any background. */}
            <span aria-hidden="true" className="ms-logo size-7" />
          </a>
        </div>
      </div>
      <WhatsAppFloat path={SOCIAL_LINKS[3].path} />
    </footer>
  );
}
