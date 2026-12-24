/** Photo of each store category that has one, keyed by category key. */
export const CATEGORY_IMAGE: Record<string, string> = {
  sunglasses: "/assets/categories/sunglasses-photo.webp",
  prescription: "/assets/categories/optical-photo.webp",
  kids: "/assets/categories/kids-photo.webp",
  lenses: "/assets/categories/lenses-photo.webp",
};

/**
 * srcSet for the bundled product photos; uploaded images keep the plain src.
 * shortcut: every bundled source is 1254px wide and has a `-480` copy; add both when adding a photo.
 */
export function productSrcSet(src: string, sizes: string): { srcSet?: string; sizes?: string } {
  const name = /^(\/assets\/products\/[^/]+)\.webp$/.exec(src)?.[1];
  return name ? { srcSet: `${name}-480.webp 480w, ${src} 1254w`, sizes } : {};
}
