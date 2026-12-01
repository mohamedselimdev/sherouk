# Architecture decisions (redesign)

| # | Decision | Reason |
|---|---|---|
| AD1 | Keep React Router 8 SSR on Cloudflare Workers, Tailwind 4, drizzle. | Working stack, tests in place; the brief is a refactor, not a rewrite. |
| AD2 | Map the kit tokens onto the existing `[data-theme]` CSS variables in `app/styles/app.css`. | The theme script and toggle already handle light, dark and system. |
| AD3 | Use the kit `shrouk-logo-*` SVGs as the only logo source. Keep the `<img>` light/dark pair in the header. | Approved brand. Plain SVG, scanned clean, no runtime cost. |
| AD4 | Keep `/p/:slug` and `/c/:category`. Add 301 redirects from `/products/:slug` and `/shop?category=`. | No broken links, no SEO loss. |
| AD5 | No new dependencies for the redesign. Use `motion` (installed) sparingly, with reduced-motion respected. | Bundle size, review cost. |
| AD6 | Images: serve WebP at displayed size, `width`/`height` set, lazy below the fold, `fetchpriority="high"` on the hero. | Core Web Vitals on mobile in Egypt. |
| AD7 | Pricing, stock and payment logic stay server-side and unchanged by UI phases. | Money safety. |
| AD8 | Kit demo images are labeled as demo and never presented as real stock, brands or branches. | Truthful storefront. |
| AD9 | Data layer and redesign ship in separate deploys. | Clear rollback. |
