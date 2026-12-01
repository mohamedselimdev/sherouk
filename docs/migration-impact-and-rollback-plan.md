# Migration impact and rollback plan

## Two tracks, kept apart

1. **Data layer** (`d1-migration`): Postgres to D1. Needs a backup, a data copy and full tests before deploy.
2. **Redesign** (Phases 1–9): UI only. Branch from the commit that ends track 1, or from `main` if track 1 is paused.

They must not ship in the same deploy. One change at a time keeps rollback simple.

## Phases

| Phase | Scope | Risk | Gate to pass |
|---|---|---|---|
| 1 Safety | tests for S1–S4, route aliases, 404 title, cache headers | low | unit + integration green |
| 2 Design system | tokens, logo, favicons, base components | medium (whole-site look) | a11y suite, screenshot diff |
| 3 Home | hero, categories, banners | low | screens at 8 viewports |
| 4 Catalog, product | filters, gallery, sticky CTA | medium | e2e browse + add to cart |
| 5 Cart, checkout | layout only; pricing and payment logic untouched | high | orders + payments e2e |
| 6 Branches, about, blog | content pages | low | seo + a11y |
| 7 Admin | dashboard look | medium | admin e2e 9/9 |
| 8 Hardening | perf, error tracking, headers | low | Lighthouse, CWV |
| 9 Staging check | full matrix | — | evidence pack |

## Rollback

- Code: each phase is its own commit. `git revert <sha>` locally; `npx wrangler rollback` on staging to the last good version.
- Assets: new files are added next to old ones, so old paths still resolve until cleanup.
- Data: the redesign changes no schema. The D1 switch keeps Neon untouched as the fallback until the owner approves deletion.

## Stop points (need owner approval)

Destructive DB operations, real payments, production deploy or DNS, secret rotation, customer data deletion, removing MFA.
