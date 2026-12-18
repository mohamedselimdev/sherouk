# Inventory integration with the store's existing management system

Status: **PLANNED** (design only, nothing implemented).

## Feasibility

Yes. Stock changes are centralised in `server/inventory/service.ts`: each change is one `db.batch` that updates
`branch_inventory` (`on_hand`, `reserved`), appends a `stock_movements` row and writes an audit entry, guarded so
stock never drops below `reserved` or below zero. An external system can feed the same path, so no stock logic is
duplicated. `product_variants.sku` is unique and is the natural matching key.

## Prerequisite (client side)

Find out what the client's system offers. The method depends on it:

| Client system offers | Method |
|---|---|
| REST API / webhooks | Receive stock events, or pull from the API on the existing cron |
| Read-only database access | Scheduled pull from the Worker (needs a network-reachable endpoint) |
| CSV / Excel export only | Scheduled file import (upload to R2 `MEDIA`, parse in the cron) |
| Nothing | Cannot integrate; Shrouk stays the source of truth |

## Decision needed: who owns stock

- **A. Client system is master** (recommended when cashiers sell in the client system): it pushes stock to Shrouk;
  Shrouk only reports online sales back.
- **B. Two-way**: online sales are sent back so the client system stays correct.
- **C. Shrouk master**: the client system only reads. Not suitable if shops sell in the client system.

## Design

1. **Mapping**: match on `product_variants.sku`. Add a `branches.external_code` column (and `external_id` on
   variants only if the client uses different item codes).
2. **Inbound** route `webhooks/inventory` (same pattern as `webhooks/paymob`: HMAC check, dedupe table keyed by
   `(source, event_id)` so a replay is processed once):
   - Event: `{ eventId, branchCode, sku, onHand | delta, occurredAt }`.
   - Apply through the existing batch in `adjustStock` style (movement type `receipt` / `adjustment`, reason
     `external:<system>`, actor = a dedicated integration user).
   - Never below `reserved`: on conflict, store the event as `rejected` with the reason and show it in admin
     instead of failing silently.
3. **Outbound** (mode B): enqueue on each online sale/return/restock (`commitSaleStatements`, `restockStatements`)
   and push to the client API from the existing `*/5 * * * *` cron with retry and backoff.
4. **Reconciliation**: nightly cron compares per-branch stock with the client system and writes a discrepancy
   report in admin (extends `reconcileLedger`).
5. **Safety**: per-integration secret via `wrangler secret put`, audit entry per sync, kill switch setting,
   dry-run mode first.

## Steps

1. Get the client system name, API docs, and the ownership decision above.
2. Put the client system behind an `InventorySource` interface so it is one implementation.
3. Dry-run against a copy of the client data and review the discrepancy report.
4. Enable for one branch first, then the rest.

## Ready-made inbound endpoint (implemented)

`POST /webhooks/inventory`, disabled (503) until the secret is set.

1. `npx wrangler secret put INVENTORY_WEBHOOK_SECRET` (16+ chars; share it with the client's system).
2. Apply migration `0002_inventory_external_sync` (adds `branches.external_code` and `inventory_sync_events`).
3. Set each branch's `external_code` to the branch code used in the client's system. SKU matches `product_variants.sku`.
4. The client's system sends, with header `x-signature` = hex HMAC-SHA256 of the raw body:

```json
{ "source": "pos", "events": [{ "eventId": "unique-id", "branchCode": "MAADI-01", "sku": "SKU-1", "quantity": 12 }] }
```

`quantity` is the on-hand figure to set. Replays of the same `(source, eventId)` are ignored. Unknown branch/SKU, or a
figure below what unpaid orders hold, is stored as `rejected` in `inventory_sync_events`, never applied. Applied events
write a `stock_movements` row (`adjustment`, reason `external:<source>`) and an audit entry.

Not built yet: outbound push of Shrouk sales to the client's system, nightly reconciliation, admin screen for rejected events.
These depend on the client's API.
