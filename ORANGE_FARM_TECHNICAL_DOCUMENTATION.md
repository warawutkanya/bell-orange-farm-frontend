# Orange Farm — Technical Overview

Updated 3 December 2026. This document describes the deployed HTML application and its TiDB-backed API, not the earlier local-only prototype.

## Architecture

- The deployed web entry point is the root [`index.html`](./index.html), served by Vercel. It contains the active order, packing, inventory, customer, finance, and settings screens.
- Vite builds and serves the frontend. The `src/` directory contains reusable logic and unit tests used by the application; it is not the deployed UI's sole entry point.
- The Express API is started from [`backend/src/server.js`](./backend/src/server.js). `mysql2` connects to TiDB using TLS on port 4000 in the hosted environment. Render serves the API and same-origin `/api` requests from the frontend are proxied to it.
- The primary browser data path is `GET/PUT /api/customer-state`. The separate `/api/state` endpoint is available for the ERP state API; the active HTML UI uses the customer-state path.
- Authenticated realtime updates use `/api/events` WebSocket.

## Authentication and authorization

- Login verifies salted scrypt password hashes in `users`; session cookies are HttpOnly and contain a random token. Only a SHA-256 hash of the token is stored in `sessions`.
- Roles are `admin`, `order_taker`, and `staff`. The UI hides pages/actions by role and the API checks roles on protected mutations.
- User lifecycle endpoints are Admin-only under `/api/users`; deleting a user disables the account rather than removing its row.
- Known access-control gap: authenticated users can read the complete snapshot from `GET /api/customer-state` and `GET /api/state`; `GET /api/customers` is also not filtered by role. Hiding a screen in the frontend does not protect data returned by these APIs.

## State and transaction flow

1. The browser loads the latest `customer_app_state` snapshot and its `revision`.
2. On save, the browser sends the snapshot and revision to `PUT /api/customer-state`.
3. The backend locks the snapshot row, rejects stale revisions, checks role and state invariants, then starts the write transaction.
4. The backend updates `customer_app_state`, projects the data into `farm_state`, syncs normalized ERP tables, appends applicable audit data, and commits atomically.
5. A successful commit emits a realtime event. A stale revision returns HTTP 409; a validation or permission failure is returned as an explicit error.

`customer_app_state.state_json` is the primary snapshot for the active HTML UI. `farm_state.state_json` is the ERP snapshot. Tables such as `orders`, `order_items`, `stock_lots`, and `payables` are normalized projections for reporting and domain APIs. The current repository syncs these projections transactionally by rebuilding their rows from state; do not make manual SQL edits to only one projection.

There are no declared SQL foreign-key constraints in the current schema. ID columns express logical relationships and are validated/maintained by application code.

## Important data relationships

- `users` → `sessions`, `audit_logs`
- `customers` → `orders`, `baskets`, `basket_movements`, `claims`, `refund_history`
- `orders` → `order_items`, `stock_reservations`, `claims`, `transfers`, `refund_history`
- `products` → `channel_pricing`, `order_items`
- `stock_lots` → `stock_reservations`, `receiving_records`; `orange_kg_stock` is the by-grade total
- `inventory_boxes` and `box_stock` represent box stock and costs; reservations link order consumption by `box_type`
- `receiving_records` may point to a `payables` row; `harvest_forecasts` may point to the received `stock_lots` row
- `customer_app_state` and `farm_state` each store a versioned JSON snapshot; `schema_migrations` records applied migration files

See [`DATABASE_FLOWCHART.md`](./DATABASE_FLOWCHART.md) for the ER diagram and transaction flow, and [`docs/DATABASE_DICTIONARY_TH.md`](./docs/DATABASE_DICTIONARY_TH.md) for all 27 tables and every column.

## Main frontend-to-database mapping

| Web screen/workflow | Main database records |
|---|---|
| Login | `users`, `sessions` |
| POS, orders, packing board | `customer_app_state`, `orders`, `order_items`, `customers`, `products`, `channel_pricing`, `stock_reservations` |
| Receiving, stock, outbound | `stock_lots`, `orange_kg_stock`, `inventory_boxes`, `box_stock`, `basket_inventory`, `receiving_records`, `outbound_records` |
| Basket tracking | `baskets`, `basket_movements` |
| Claims, refunds, orange transfers | `claims`, `refund_history`, `transfers`, `orders` |
| AP/AR and sales | `payables`, `orders`, `refund_history`, stock cost fields |
| Audit/settings | `audit_logs`, `system_settings`, snapshot tables |

`orders.status` is the normalized status field: `pending`/`packing` = packing, `ready` = packed and waiting to ship, `shipped`/`completed` = shipped, and `cancelled` = cancelled. AR is stored on `orders` (`payment_status`, `deposit`, `remaining_due`, `due_date`); there is no separate AR table.

## API summary

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Checks API-to-database connectivity with `SELECT 1`; not a CRUD or data-integrity test |
| `POST`, `GET` | `/api/auth/login`, `/api/auth/session` | Login and current session |
| `POST` | `/api/auth/logout` | Destroy the current session |
| `GET`, `PUT` | `/api/customer-state` | Active HTML app snapshot and transactional projection |
| `GET`, `PUT` | `/api/state` | Separate ERP state endpoint |
| `GET`, `POST`, `PATCH`, `DELETE` | `/api/users...` | Admin account management |
| `GET`, `POST`, `PATCH` | `/api/orders...`, `/api/inventory...`, `/api/customers...` | Domain APIs for orders, inventory and customers |
| Various | `/api/preorders`, `/api/claims`, `/api/transfers`, `/api/receiving-records`, `/api/outbound-records`, `/api/basket-movements`, `/api/products`, `/api/payables`, `/api/refunds`, `/api/stock`, `/api/finance`, `/api/settings`, `/api/harvest-forecasts`, `/api/sales`, `/api/audit` | Module APIs protected by session and role guards |

## Known product gaps and operational notes

- The Settings page's password fields do not update the actual Login accounts in `users`. Use the Admin users API until a real account-management UI is implemented.
- Harvest forecast records have API support but no management page in the active UI.
- The current claim UI does not provide the full customer claim-credit and actual refund-payment workflow described in some business requirements.
- UI menu permissions are not sufficient to restrict snapshot/customer reads; enforce role filtering in API responses before treating the returned business data as private by role.
- Current Playwright E2E uses mocked auth/state API responses. It verifies browser workflows, not the deployed TiDB writes.
- Backend tests use test doubles. They verify application logic, not the live cluster's full CRUD/data integrity.
- `/api/health` returning 200 only proves that the backend can run `SELECT 1`; it does not prove that all migrations, tables, seed data, or every workflow are correct.
- Do not run migration or seed commands against production as a test. Test migrations and restore procedures on an isolated staging database first.

## Current verification snapshot

As of 3 December 2026:

- Root Node tests: 53 passed, 0 failed.
- Backend tests (`npm --prefix backend test`): 27 passed, 0 failed (included in the 53 root Node tests).
- Playwright E2E: 8 passed, 0 failed, 0 skipped.
- `npm run lint` and `npm run build`: passed.
- Vercel and Render health endpoints: HTTP 200; both reported backend commit `88e82cf5937ac2a501ab47630f9bc0916c9d4844`.
- Unauthenticated requests to production `/api/auth/session` and `/api/customer-state`: HTTP 401.
- Production CRUD was not exercised in this verification run to avoid changing real customer, order, finance, or inventory data.

Commands:

```powershell
node --test
npm --prefix backend test
npm run test:e2e -- --reporter=list
npm run lint
npm run build
```
