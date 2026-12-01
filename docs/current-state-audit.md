# Current state audit (Phase 0, read-only)

Date: 2026-12-01. Target: https://shrouk-eyewear-staging.mohamedselim.workers.dev
Evidence: `artifacts/baseline-screenshots/manifest.json` (120 captures, all HTTP 200), plus a scripted probe at 360x800 dark (22 page loads).

## Context

- Staging runs the `main` build (last commit `19e45c1`) on Neon Postgres via Hyperdrive.
- Local branch `d1-migration` holds 62 uncommitted files moving the data layer to D1. It is not deployed.
- No code was changed in Phase 0.

## Verified findings

| ID | Sev | Route | Finding | Evidence |
|---|---|---|---|---|
| V1 | P0 (process) | all | `wrangler.jsonc` on `d1-migration` points staging at D1 with `database_id: REPLACE_WITH_STAGING_D1_ID`. Deploying that branch now would break staging. | `wrangler.jsonc:32` |
| V2 | P1 | all | Header and footer use `logo-horizontal-*-outlined.svg` from the older brand set. The approved kit ships `shrouk-logo-*` files with different names and content. | `app/components/header.tsx:26,33`, `footer.tsx:14` |
| V3 | P2 | `/ar/products/:slug`, `/en/products/:slug` | Kit routes return 404. The repo uses `/p/:slug`. Same gap for `/shop?category=` vs `/c/:category` (the query is ignored, page still 200). | probe: `404 ar/products/classic-sunglasses` |
| V4 | P2 | any 404 | Not-found page has an empty `<title>`. | probe: `"t":""` |
| V5 | P2 | `/ar/admin/login` | Title is only `SHROUK`, no page name. | probe |
| V6 | P2 | HTML responses | No explicit `Cache-Control` on SSR HTML. Acceptable for dynamic pages; make it explicit (`private, no-store` for cart/account, short `s-maxage` for public). | header probe |

Passing checks (verified):

- `lang`/`dir` correct on every page (`rtl` for `/ar`, `ltr` for `/en`).
- Exactly one `<h1>` per page. No image without `alt`.
- No horizontal overflow at 360px on any of the 22 probed pages.
- Security headers present: CSP with nonce, HSTS 1y + subdomains, `X-Frame-Options: DENY`, `nosniff`, strict referrer, permissions policy.
- `system` theme follows the OS before first paint (`app/lib/theme.ts:16`).
- `npm audit --omit=dev`: 0 vulnerabilities.

## Suspected (code-reviewed, not reproduced at runtime)

These four bugs exist in the deployed Postgres code. They are fixed only on the uncommitted `d1-migration` branch and still need regression tests.

| ID | Sev | Area | Defect | Repro (planned) | Fix | Risk |
|---|---|---|---|---|---|---|
| S1 | P0 | inventory | Re-holding a pending order's stock could leak reserved units. | Start checkout, let the hold refresh, compare `reserved` before/after. | Release before re-reserve in one batch. | Phantom out-of-stock. |
| S2 | P0 | orders cron | Expiry could cancel an order that was paid between the read and the update. | Pay at the 30-minute boundary while the cron runs. | Guard the update on `rev` and payment status. | Paid order cancelled, stock released. |
| S3 | P1 | payments | Failed payment attempts never expired, so stock stayed held. | Fail a Paymob sandbox payment, wait past the hold. | Include `failed` in the expiry scan. | Stock lock-up. |
| S4 | P0 | refunds | A refund API failure could overwrite a refund the webhook had already marked `succeeded`. | Webhook success arrives before the API error returns. | Conditional update on current status. | Wrong refund state, double refund. |

Acceptance test for each: an integration test in `tests/integration/` that runs the race and asserts final stock, order and refund state.

The two console errors seen in the probe were 404 resources. They are most likely from the deliberate `/products/` probes. NOT VERIFIED.

## Not testable now

| Item | Why |
|---|---|
| Paymob online payment end to end | No sandbox keys configured. |
| COD | `ENABLE_COD=false` on staging, pending business approval. |
| Turnstile bot protection, GA4 | Keys not provided. |
| Custom domain, DNS | No domain yet. |
| Admin pages visually | Staff login requires TOTP. The user asked to drop MFA; that decision is still open. |
| Real catalog, branches, articles | Staging holds demo seed data only. |
