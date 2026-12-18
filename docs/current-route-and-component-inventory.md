# Route and component inventory

Source: `app/routes.ts`. All storefront and admin routes sit under `/:lang` (`ar` | `en`).

## Routes

| Path | File | Layout | Kit route | Action |
|---|---|---|---|---|
| `/` | root-redirect | none | `/ar` | keep |
| `/:lang` | home | storefront | `/ar`, `/en` | redesign (Phase 3) |
| `/:lang/shop` | shop (id `shop`) | storefront | `/ar/shop` | redesign (Phase 4) |
| `/:lang/c/:category` | shop (id `category`) | storefront | `/ar/shop?category=` | keep; add query to path redirect |
| `/:lang/p/:slug` | product | storefront | `/ar/products/:slug` | keep; add 301 alias |
| `/:lang/cart` | cart | storefront | same | Phase 5 |
| `/:lang/checkout` | checkout | storefront | same | Phase 5 |
| `/:lang/checkout/result/:ref` | order-result | storefront | none | Phase 5 |
| `/:lang/order/:ref?` | order | storefront | none | Phase 5 |
| `/:lang/branches`, `/about`, `/contact`, `/blog`, `/blog/:slug` | same names | storefront | same | Phase 6 |
| `/:lang/account`, `/account/login`, `/account/register` | account* | storefront | none | restyle only |
| `/:lang/admin/login`, `/admin/mfa`, `/admin/accept-invite` | admin-* | admin-public | none | restyle (Phase 7) |
| `/:lang/admin` + 14 sections | admin-* | admin | `/admin` | Phase 7 |
| `/:lang/admin/logout`, `/admin/finance.csv`, `/:lang/api/quote` | resource routes | none | none | keep |
| `/webhooks/paymob` | webhook-paymob | none | none | do not touch without tests |
| `/media/*`, `/sitemap.xml`, `/robots.txt` | resource routes | none | none | keep |
| `/:lang/*`, `*` | not-found | storefront / none | none | add page title |

## Components (`app/components`)

| Component | Role | Redesign impact |
|---|---|---|
| `header.tsx` | logo (light/dark `<img>` pair), nav, language, theme, cart | swap logo files; restyle |
| `footer.tsx` | logo, links, "Developed by" credit with MS logo | swap logo; keep the credit as is |
| `theme-toggle.tsx` | light / dark / system via cookie | keep logic |
| `ui.tsx` | `btnPrimary`, `btnOutline`, `container` class strings | move to new tokens |
| `form.tsx` | `Field`, `FormError`, `inputCls` | restyle |
| `order-summary.tsx` | cart totals display | restyle only; totals stay server-side |
| `post-form.tsx` | admin article fields | restyle |

Layouts: `layouts/storefront.tsx`, `layouts/admin.tsx`, `layouts/admin-public.tsx`.
Libraries kept as they are: `CartProvider`, `formatEGP`, `useQuote`, `PageSeo`/`productJsonLd`, `buildCsp`, i18n `useT` + dictionaries.

## Assets

- `public/assets/` already holds an older brand set, hero, lifestyle, product and background images.
- The kit adds `brand/shrouk-logo-*`, `brand/favicons/*`, `categories/*`, `banners/*`, `branches/shrouk-storefront-concept.webp` and new product concepts.
- Shared file `backgrounds/warm-sunrise-gradient.svg` is byte-identical in both.
- Kit SVGs were scanned: no `<script>`, event handlers, `javascript:` or external references.
