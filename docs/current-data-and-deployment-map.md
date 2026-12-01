# Data and deployment map

## Environments

| Env | Worker | Database | Media | Status |
|---|---|---|---|---|
| local | `shrouk-eyewear` | D1 `shrouk-dev` (local simulator) | R2 `shrouk-media-dev` | dev only |
| staging | `shrouk-eyewear-staging` | D1 `shrouk-staging` | R2 `shrouk-media` | deployed from `redesign` |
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
- All data lives on Cloudflare D1. PostgreSQL, Neon and Hyperdrive are no longer used.
