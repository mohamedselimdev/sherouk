import { Truck } from "lucide-react";
import { useSite } from "~/lib/site";
import { useT } from "~/i18n/context";

/** Moving strip above the header. Four copies keep the loop seamless; only the first is read and focusable. */
export function AnnouncementBar() {
  const { p, lang } = useT();
  const site = useSite();
  return (
    <div className="announcement">
      <div className="announcement-marquee">
        {[0, 1, 2, 3].map((copy) => (
          <div key={copy} className="announcement-message" aria-hidden={copy ? true : undefined}>
            <Truck size={15} aria-hidden />
            <span>{site.announcement(lang) ?? p.common.announcement}</span>
            <a href={site.whatsapp} tabIndex={copy ? -1 : undefined}>
              {p.common.announcementCta}
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
