# Data and deployment map

## Environments

| Env | Worker | Database | Media | Status |
|---|---|---|---|---|
| local | `shrouk-eyewear` | D1 `shrouk-dev` (on `d1-migration`); Postgres on `main` | R2 `shrouk-media-dev` | dev only |
| staging | `shrouk-eyewear-staging` | **Live: Neon Postgres via Hyperdrive.** Branch config: D1 `shrouk-staging`, id not set yet | R2 `shrouk-media` | deployed from `main` |
| production | `shrouk-eyewear-production` | D1 `shrouk-production`, id not set | R2 `shrouk-media-production` | never deployed |

- Cron `*/5 * * * *`: expires holds and pending payments.
- Staging vars: `APP_ENV=staging`, `SITE_URL`, `ENABLE_COD=false`. Secrets are set with `wrangler secret`, never in the repo. Only `.env.example` and `.dev.vars.example` are tracked.

## Data model (`db/schema`)

Catalog (categories, products, variants, translations, images), branches + hours + inventory + stock movements, carts, orders + lines, payment attempts, refunds, ledger, coupons, posts, users, sessions, roles (21 permissions), audit entries, rate limits, support tickets.

- Money: integer piasters, shown with `formatEGP`.
- Time: stored UTC; reporting groups by Africa/Cairo day (`server/time.ts` on the D1 branch).
- Migrations: `db/migrations` (D1 branch: single `0000_init.sql`).

## Deploy commands

```sh
CLOUDFLARE_ENV=staging npm run build
npx wrangler deploy
```

## Rules for the redesign

- The redesign does not need schema changes. Phases 2–7 are UI work on top of existing loaders and actions.
- Do not deploy `d1-migration` until the staging D1 database exists, the data copy is checked and all tests pass.
- Keep Neon and Hyperdrive until the owner approves removal.
