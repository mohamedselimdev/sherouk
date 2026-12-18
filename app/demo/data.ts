/**
 * Static store data: branch list, blog post seeds and colour display names.
 * Replace branch details with verified business data before launch.
 */
import type { Locale } from "~/i18n/config";

export type L10n = Record<Locale, string>;

export const COLORS = {
  black: { hex: "#171514", name: { ar: "أسود", en: "Black" } },
  brown: { hex: "#6b3f2a", name: { ar: "بني", en: "Brown" } },
  tortoise: { hex: "#8a4b22", name: { ar: "بني تورتواز", en: "Tortoise" } },
  olive: { hex: "#4b5a3a", name: { ar: "زيتي", en: "Olive" } },
  amber: { hex: "#d98a2b", name: { ar: "عنبري", en: "Amber" } },
  rose: { hex: "#d9a7a0", name: { ar: "وردي", en: "Rose" } },
  gold: { hex: "#c9a24a", name: { ar: "ذهبي", en: "Gold" } },
  silver: { hex: "#a9adb2", name: { ar: "فضي", en: "Silver" } },
  clear: { hex: "#e8e1da", name: { ar: "شفاف", en: "Clear" } },
  orange: { hex: "#e5641c", name: { ar: "برتقالي", en: "Orange" } },
} as const;
export type ColorKey = keyof typeof COLORS;

export function colorName(key: string, lang: Locale): string {
  return (COLORS as Record<string, { name: L10n }>)[key]?.name[lang] ?? key;
}
export function colorHex(key: string): string {
  return (COLORS as Record<string, { hex: string }>)[key]?.hex ?? "#999999";
}

export type DemoBranch = {
  slug: string;
  name: L10n;
  city: L10n;
  address: L10n;
  phone: string;
  /** Left out until the store confirms its opening hours. */
  hours?: L10n;
  image: string;
  main?: boolean;
  /** Search query for the directions link; real coordinates arrive with verified branch data. */
  mapQuery: string;
};

export const BRANCHES: DemoBranch[] = [
  {
    slug: "6-october-el-hosary",
    name: { ar: "فرع 6 أكتوبر", en: "6th of October branch" },
    city: { ar: "6 أكتوبر", en: "6th of October" },
    address: {
      ar: "الحصري، بجوار البنك العربي، 6 أكتوبر",
      en: "El Hosary, next to Arab Bank, 6th of October",
    },
    phone: "+20 100 213 7159",
    image: "/assets/branches/shrouk-storefront-concept.webp",
    main: true,
    mapQuery: "29.970900,30.941732",
  },
];

/** The store's public social accounts. */
export const SOCIAL = {
  instagram: "https://www.instagram.com/shorouk.optics/",
  facebook: "https://www.facebook.com/share/18sLG2ZXtM/",
  tiktok: "https://www.tiktok.com/@shorouk.optics",
  whatsapp: "https://wa.me/201002137159",
} as const;

export type DemoPost = {
  slug: string;
  category: "eye-care" | "fashion" | "guide" | "lifestyle" | "lenses";
  title: L10n;
  excerpt: L10n;
  image: string;
};

export const POST_CATEGORIES: { key: DemoPost["category"]; name: L10n }[] = [
  { key: "lifestyle", name: { ar: "أسلوب الحياة", en: "Lifestyle" } },
  { key: "lenses", name: { ar: "العدسات اللاصقة", en: "Contact lenses" } },
  { key: "fashion", name: { ar: "الموضة والإطلالات", en: "Fashion & looks" } },
  { key: "guide", name: { ar: "دليل الاختيار", en: "Buying guide" } },
  { key: "eye-care", name: { ar: "نصائح العناية بالعينين", en: "Eye-care tips" } },
];

export const POSTS: DemoPost[] = [
  {
    slug: "choose-frames-for-face-shape",
    category: "guide",
    title: { ar: "كيف تختارين النظارة المناسبة لشكل وجهك؟", en: "How to choose frames for your face shape" },
    excerpt: {
      ar: "دليل يساعدك على معرفة شكل وجهك وأفضل الإطارات التي تبرز ملامحك.",
      en: "A guide to your face shape and the frames that flatter it.",
    },
    image: "/assets/categories/women-fashion.webp",
  },
  {
    slug: "contact-lens-basics",
    category: "lenses",
    title: { ar: "كل ما تحتاجين معرفته عن العدسات اللاصقة", en: "Contact lens basics" },
    excerpt: {
      ar: "مقدمة عامة للاستخدام والعناية. استشيري طبيب العيون قبل الاستخدام.",
      en: "A general intro to use and care. Consult an eye doctor first.",
    },
    image: "/assets/categories/contact-lenses.webp",
  },
  {
    slug: "sunglasses-trends",
    category: "fashion",
    title: { ar: "أبرز صيحات النظارات الشمسية", en: "Sunglasses trends to watch" },
    excerpt: {
      ar: "نظرة على الأشكال والألوان الرائجة هذا الموسم.",
      en: "A look at the shapes and colours trending this season.",
    },
    image: "/assets/banners/campaign-women.webp",
  },
  {
    slug: "daily-eye-care",
    category: "eye-care",
    title: { ar: "نصائح يومية للحفاظ على صحة عينيك", en: "Daily habits for comfortable eyes" },
    excerpt: {
      ar: "عادات بسيطة تخفف إجهاد العين أمام الشاشات.",
      en: "Simple habits that ease screen-related eye strain.",
    },
    image: "/assets/categories/optical.webp",
  },
  {
    slug: "sun-protection",
    category: "eye-care",
    title: { ar: "دور النظارات الشمسية في حماية العينين", en: "How sunglasses help protect your eyes" },
    excerpt: {
      ar: "لماذا تعد حماية العينين من الأشعة فوق البنفسجية مهمة.",
      en: "Why UV protection matters for your eyes.",
    },
    image: "/assets/categories/men-fashion.webp",
  },
];

