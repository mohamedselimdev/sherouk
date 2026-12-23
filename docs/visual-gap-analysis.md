# Visual gap analysis

Reference: `design-references/01-homepage.jpg` … `09-admin-overview.jpg` from the approved kit (outside the repo, at `../_kit/redesign_full`).
Current: `artifacts/baseline-screenshots/` (`<lang>_<theme>_<viewport>_<route>.png`).

Global rule: the approved logo (sunrise + sunglasses, kit `brand/shrouk-logo-*`) wins over the older logo drawn on the boards.

Gap ratings are a first pass from the boards and the current build. Pixel-level comparison is NOT VERIFIED; it is done per phase.

## Global

| Element | Reference | Current | Gap | Phase |
|---|---|---|---|---|
| Logo | kit `shrouk-logo-horizontal-*` | older `logo-horizontal-*-outlined` | high | 2 |
| Favicons, manifest | kit `brand/favicons/*` | single `favicon.ico` + `brand/favicon.svg` | high | 2 |
| Tokens | orange #ff6b00, gold #ffb400, ink #191715, cream #fff8f0; accessible accent #bd4812 light / #ff9a4a dark | own palette in `app/styles/app.css` | medium | 2 |
| Theme switch | light / dark / system | present and working | none | - |
| Type | IBM Plex Sans Arabic + Inter | same fonts | low | 2 |
| Focus ring, reduced motion | 3px focus, reduced-motion rule | reduced motion present; focus style to check | low | 2 |

## Per page

| Page | Reference board | Main gaps | Data limits | Phase |
|---|---|---|---|---|
| Home `/ar` | 01 | art-directed hero (desktop and mobile images), category tiles, collection banners, lifestyle band | category tiles must link to real categories | 3 |
| Shop | 02 | filter sidebar and mobile sheet, sort, URL-synced filters, product card style | filters only on real attributes (shape, color, category) | 4 |
| Product | 03 | gallery, variant swatches, stock line, sticky mobile CTA | no UV, brand or spec claims beyond stored data | 4 |
| Cart | 04 | layout, summary card, empty state | totals stay server-computed | 5 |
| Checkout | 05 | step layout, payment method cards | Paymob sandbox only; COD hidden while disabled | 5 |
| Branches | 06 | branch cards, map area | storefront concept image is not a real branch; only verified details | 6 |
| About | 07 | brand story layout | no invented metrics | 6 |
| Blog | 08 | article grid and hero | real articles only | 6 |
| Admin overview | 09 | KPI cards, charts, sidebar | KPIs scoped by role; no fake numbers | 7 |

## Asset rules

- Product, banner and storefront images in the kit are placeholder concepts. Mark them as demo in admin; replace them with real photos before launch.
- Use real components and CSS. Never place a board image as page UI.
