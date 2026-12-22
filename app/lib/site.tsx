import { createContext, useContext } from "react";
import { SOCIAL } from "~/demo/data";
import type { SiteSettings } from "../../server/settings/site";

const SiteContext = createContext<SiteSettings | null>(null);
export const SiteProvider = SiteContext.Provider;

/** Dashboard-edited values; an empty setting falls back to the built-in default. */
export function useSite() {
  const s = useContext(SiteContext);
  return {
    whatsapp: s?.whatsapp ? `https://wa.me/${s.whatsapp}` : SOCIAL.whatsapp,
    phone: s?.phone || null,
    instagram: s?.instagram || SOCIAL.instagram,
    facebook: s?.facebook || SOCIAL.facebook,
    tiktok: s?.tiktok || SOCIAL.tiktok,
    announcement: (lang: "ar" | "en") => (lang === "ar" ? s?.announcementAr : s?.announcementEn) || null,
    announcementCta: (lang: "ar" | "en") =>
      (lang === "ar" ? s?.announcementCtaAr : s?.announcementCtaEn) || null,
    announcementLink: s?.announcementLink || null,
    announcementOff: s?.announcementOff === "1",
    bannerCta: (lang: "ar" | "en") => (lang === "ar" ? s?.bannerCtaAr : s?.bannerCtaEn) || null,
    bannerCtaLink: s?.bannerCtaLink || null,
    bannerCtaOff: s?.bannerCtaOff === "1",
    /** Seconds per loop. */
    announcementSeconds: s?.announcementSpeed === "slow" ? 26 : s?.announcementSpeed === "fast" ? 8 : 14,
  };
}
