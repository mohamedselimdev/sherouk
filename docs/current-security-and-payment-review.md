# Security and payment review (Phase 0)

## Ranked pre-launch checklist

| # | Item | Result | Note |
|---|---|---|---|
| 1 | Secret keys out of code and git | PASS | Only example env files tracked. |
| 2 | Row-level access (RLS equivalent) | N/A | No client DB access; every query runs server-side. |
| 3 | Per-request role check / IDOR | PASS (code) | Admin loaders check permissions; order pages need a signed access token. Runtime admin walk-through not repeated in Phase 0. |
| 4 | Server-side validation | PASS (code) | zod on actions; totals recomputed on the server (`/api/quote`). |
| 5 | Webhook signatures | PASS (code) | Paymob HMAC verified with a constant-time compare. Not exercised live: no sandbox keys. |
| 6 | Rate limits | PASS | DB-backed fixed window on login, contact, checkout. |
| 7 | Spend limit | N/A | No paid API usage. |
| 8 | `npm audit` | PASS | 0 production vulnerabilities. |
| 9 | Test payments | BLOCKED | Paymob sandbox keys missing. |
| 10 | Backups | PARTIAL | Postgres drill script exists. No D1 backup or Time Travel drill yet. |
| 11 | Error tracking | FAIL | Errors go to `console.error` only. No alerting. |
| 12 | Rollback | PASS | `wrangler rollback` available; previous staging versions kept. |

## Headers (verified on staging)

CSP with per-request nonce, HSTS, `X-Frame-Options: DENY`, `nosniff`, `strict-origin-when-cross-origin`, permissions policy. Passing.

## Auth

- Staff: password only (two-step verification removed by owner decision, see decision 035), sessions in DB, lockout after repeated failures, invite flow.
- Customers: password accounts. Guest checkout uses an order access cookie.
- Risk accepted by the owner: a leaked staff password alone now opens the admin. Use long unique passwords.

## Payments

- Flow: server builds the Paymob intention, the customer pays on the hosted page, the webhook confirms. The return URL never confirms payment.
- Amount, currency and order ref are checked against the stored attempt. Duplicate webhooks are idempotent.
- Known issues S1–S4 (see `current-state-audit.md`) affect stock and refund state under races. Fixed on the D1 branch, with regression tests in `tests/integration/orders.test.ts` and `payments.test.ts`.
- Status: MOCK (unit tests with a Paymob stub). SANDBOX and LIVE are not verified.
