import { Truck } from "lucide-react";
import type { CSSProperties } from "react";
import { useSite } from "~/lib/site";
import { useT } from "~/i18n/context";

/** Moving strip above the header. Four copies keep the loop seamless; only the first is read and focusable. */
export function AnnouncementBar() {
  const { p, lang } = useT();
  const site = useSite();
  if (site.announcementOff) return null;
  const style = { "--marquee-duration": `${site.announcementSeconds}s` } as CSSProperties;
  return (
    <div className="announcement" style={style}>
      <div className="announcement-marquee">
        {[0, 1, 2, 3].map((copy) => (
          <div key={copy} className="announcement-message" aria-hidden={copy ? true : undefined}>
            <Truck size={15} aria-hidden />
            <span>{site.announcement(lang) ?? p.common.announcement}</span>
            <a href={site.announcementLink ?? `/${lang}/shop`} tabIndex={copy ? -1 : undefined}>
              {site.announcementCta(lang) ?? p.common.announcementCta}
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
