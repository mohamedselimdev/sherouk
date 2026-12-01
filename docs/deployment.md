# Deployment and environments

Status after Phase 3: runs locally in `workerd` against a local D1 database and a local R2 simulation. **Nothing is deployed.** Cloud resources below do not exist yet and need an account owner's approval and real credentials.

## Resources per environment

| Resource | Dev (local) | Staging | Production |
|---|---|---|---|
| Worker | `npm run dev` | `shrouk-eyewear-staging` | `shrouk-eyewear-production` |
| D1 `DB` | local D1 under `.wrangler/state` (tests use an in-memory copy) | `shrouk-staging` | `shrouk-production`, Time Travel for point-in-time restore |
| R2 `MEDIA` | local simulation | `shrouk-media-staging` | `shrouk-media-production` |
| Secrets | `.dev.vars` (gitignored) | `wrangler secret put --env staging` | `wrangler secret put --env production` |

IDs in `wrangler.jsonc` under `env.staging` and `env.production` are placeholders (`REPLACE_WITH_…`) and make a deploy fail on purpose until real resources are created.

## Data access policy

- One D1 binding, `DB`, for every read and write. D1 reads are consistent within a request, so admin edits show immediately.
- Multi-step writes (checkout, stock, payments, refunds) go through `atomically()` in `server/atomic.ts`: a single D1 batch with guard statements and a re-plan on conflict.
- Never cache stock, price validation or payment state.

## Secrets (never in git)

| Name | Purpose | Generate |
|---|---|---|
| `SESSION_SECRET` | HMAC key for CSRF tokens | 32+ random bytes, base64url |
| `MFA_ENCRYPTION_KEY` | AES-256-GCM key for TOTP secrets at rest | exactly 32 random bytes, base64 |

Later phases add Paymob keys and HMAC secret, Turnstile secret, email provider key. Rotating `MFA_ENCRYPTION_KEY` requires re-encrypting stored secrets (or forcing re-enrolment); plan this before launch.

## First-time bring-up (checklist for the account owner)

1. `npx wrangler d1 create shrouk-<env>`; put the id in `wrangler.jsonc` under that env.
2. `npx wrangler d1 migrations apply DB --env <env> --remote`.
3. `wrangler r2 bucket create shrouk-media-<env>`; keep the bucket private (the Worker serves only `products/` keys through `/media/*`).
4. Set secrets with `wrangler secret put --env <env>`.
5. Create the first HQ admin with a one-off command and explicit approval; the dev seed only targets the local database.
6. `CLOUDFLARE_ENV=<env> npm run build && npx wrangler deploy`, then smoke tests.

## Backups

D1 Time Travel keeps 30 days of point-in-time history (`wrangler d1 time-travel info|restore`). `wrangler d1 export` gives a SQL dump. `npm run db:backup-drill` proves a full export restores into a fresh migrated database with identical rows.

## Local commands

```bash
npm run dev:init      # once: creates .dev.vars with random local secrets
npm run db:migrate    # apply migrations to the local D1
npm run db:seed       # roles, demo catalog, demo branches, first HQ admin
npm run dev           # app in workerd on :5173
npm run test:integration && npm run test:e2e
```

The seed admin e-mail and a random password are written to `.dev.vars`. The first login enrols TOTP (shows a setup key; no QR library yet).

## Known gaps (tracked)

No CSP yet (needs nonces; Phase 8). Rate limiting is D1-backed per IP/account only; Cloudflare edge rules come in Phase 9. Turnstile is not wired because no site key exists. No password reset or e-mail verification yet (needs the e-mail provider).

## Cron

`wrangler.jsonc` schedules `*/5 * * * *` which runs `expireStaleOrders`. Add the same `triggers.crons` entry under `env.staging` and `env.production` when those environments are created, because only the top-level block is local.

`ENABLE_COD` is a plain variable (`false` by default). Do not set it to `true` in staging or production until the business has approved cash on delivery.

## Payment secrets (Phase 5)

`wrangler secret put` for each environment: `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_HMAC_SECRET`, `PAYMOB_INTEGRATION_ID`, optionally `PAYMOB_API_KEY`. Use Paymob **test** keys on staging and live keys only on production after the authorised live smoke test. Never set `PAYMOB_BASE_URL` outside local development (the app refuses to start with it).

Paymob must be given `https://<site>/webhooks/paymob` as the processed-callback URL; the intention also sends it per payment. After a release that changes roles run `npm run db:sync-roles`.

## Backup and restore drill

`npm run db:backup-drill` (script `scripts/backup-drill.ts`) exports every public table to NDJSON, restores it into a scratch database built from the checked-in migrations, and compares row counts and a content checksum per table. It exits non-zero on any difference and drops the scratch database afterwards. Last run against the development database: 37 tables, 1181 rows, all identical.

Limits to know:
- The restore step sets `session_replication_role = replica` to load tables in any order, which needs a superuser. It works on the local development database. Managed providers (for example Neon) refuse it for the application role, so run the drill there with an owner/admin connection or restore with the provider's own tools.
- The export holds personal data and password hashes. It is written under `artifacts/` (gitignored) and deleted unless `KEEP_DUMP=1`.
- For production rely on the provider's point-in-time recovery, keep at least 7 days of history, and repeat a restore into a separate project once before launch and after every schema change that touches money tables. Never point the drill at the live database.
