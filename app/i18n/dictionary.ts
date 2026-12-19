import type { Locale } from "./config";

const ar = {
  brand: "شروق",
  brandEn: "SHROUK",
  tagline: "نظرة جديدة لكل يوم مشرق",
  skipToContent: "تخطي إلى المحتوى",
  nav: {
    sunglasses: "النظارات الشمسية",
    prescription: "النظارات الطبية",
    lenses: "العدسات اللاصقة",
    kids: "نظارات الأطفال",
    about: "من نحن",
    blog: "المدونة",
    branches: "الفروع",
    order: "تتبع طلبك",
    contact: "تواصل معنا",
  },
  actions: { language: "English", theme: "المظهر" },
  theme: { light: "فاتح", dark: "داكن", system: "حسب الجهاز" },
  footer: { rights: "جميع الحقوق محفوظة لدى بصريات شروق" },
  home: {
    title: "شروق | نظارات لكل يوم مشرق",
  },
  notFound: { title: "الصفحة غير موجودة", body: "الرابط الذي طلبته غير متاح.", back: "العودة للرئيسية" },
};

export type Dictionary = typeof ar;

const en: Dictionary = {
  brand: "شروق",
  brandEn: "SHROUK",
  tagline: "A brighter view, every day",
  skipToContent: "Skip to content",
  nav: {
    sunglasses: "Sunglasses",
    prescription: "Prescription",
    lenses: "Contact lenses",
    kids: "Kids",
    about: "About",
    blog: "Blog",
    branches: "Branches",
    order: "Track order",
    contact: "Contact",
  },
  actions: { language: "العربية", theme: "Theme" },
  theme: { light: "Light", dark: "Dark", system: "System" },
  footer: { rights: "All rights reserved to Shrouk Eyewear" },
  home: {
    title: "SHROUK | Eyewear for a brighter day",
  },
  notFound: {
    title: "Page not found",
    body: "The page you asked for is not available.",
    back: "Back to home",
  },
};

export const dictionaries: Record<Locale, Dictionary> = { ar, en };
