# Orange Farm

Orange Farm is a React/Vite application with an Express API, a MySQL-compatible
database, and a WebSocket event endpoint.

## Run locally

1. Copy `.env.docker.example` to `.env` and set unique passwords and a domain.
2. Start the stack with `docker compose up --build -d`.
3. Open the configured domain and sign in with the credentials configured in
   `.env`.

The Compose stack initializes a new database volume with
[`backend/sql/schema.sql`](backend/sql/schema.sql). For local development without Docker, install dependencies in the repository
root and `backend`, then configure `backend/.env`. TiDB requires
`TIDB_HOST`, `TIDB_PORT=4000`, `TIDB_USER`, `TIDB_PASSWORD`,
`TIDB_DATABASE`, and `DB_SSL=true`. Create the database in TiDB, then run
`npm run migrate` and `npm run seed` from `backend`. Local MySQL migrations
are disabled unless `ALLOW_LOCAL_DATABASE_MIGRATIONS=true` is explicitly set.
Start `npm run dev` in both directories. The Vite development server proxies
`/api` and WebSocket requests to `http://127.0.0.1:3000`.

For a deployed backend, set `PORT=3000`, the TiDB variables above,
`APP_USERS_JSON` (initial credentials for all three roles), and
`CORS_ORIGINS` in the hosting provider's secret environment. Run
`npm run migrate && npm run seed` as the release/deployment command and
`npm start` as the service command. For Render's Docker web service, use the
repository root as the build context, `backend/Dockerfile` as the Dockerfile,
and `/api/health` as the health-check path. `TIDB_SSL_CA_PATH` is optional when
the provider requires a custom CA certificate. Configure the frontend host to
rewrite `/api/*` to the backend; the frontend and backend must share the
browser-visible origin for session cookies, and the hosting proxy must support
WebSockets for `/api/events`. In production, the backend issues a host-only,
`HttpOnly`, `Secure`, `SameSite=Lax` session cookie so the same-origin Vercel
rewrite can forward it without setting a cookie domain.

## Backend endpoints

All business endpoints require an authenticated session cookie:

| Method | Path | Purpose |
|---|---|---|
| `GET`, `POST` | `/api/orders` | List orders and create an order |
| `PATCH` | `/api/orders/:id` | Advance an order to `ready` or `sent` |
| `POST` | `/api/orders/:id/cancel` | Cancel an order and restore its reserved stock |
| `GET`, `POST` | `/api/inventory` | Read inventory and receive a stock lot |
| `GET`, `POST` | `/api/customers` | List customers and create a customer |
| `GET`, `PUT` | `/api/state` | Load or atomically save the versioned farm state |
| `GET`, `POST`, `PATCH`, `DELETE` | `/api/users` | Admin-only user management; passwords are hashed |
| `POST` | `/api/auth/login`, `/api/auth/logout` | Create or revoke an authenticated session |
| `GET` | `/api/auth/session` | Check the current authenticated session |
| `GET`, `POST`, `PUT` | `/api/preorders`, `/api/claims`, `/api/transfers`, `/api/harvest-forecasts` | Pre-order, claim, transfer, and forecast operations |
| `GET`, `POST`, `PUT` | `/api/receiving-records`, `/api/outbound-records`, `/api/basket-movements` | Receiving, outbound, and basket workflows |
| `GET`, `POST`, `PUT` | `/api/products`, `/api/payables`, `/api/refunds` | Product/pricing and AP/refund workflows |
| `GET`, `PUT` | `/api/stock`, `/api/finance`, `/api/settings` | Stock, accounting, and system settings |
| `GET` | `/api/sales`, `/api/audit` | Admin-only cash-basis report and audit history |
| WebSocket | `/api/events` | Receive order and inventory events |
| `GET` | `/api/health` | Check API and database connectivity |

Module write requests use `{ "revision": n, "data": ... }`, where `revision` is
the value returned by the corresponding `GET`. Writes are applied through the
same transactional state validation and normalized-table synchronization as
`PUT /api/state`. `GET /api/sales` recognizes collected payments and deposits
only, and subtracts resolved AR reductions.

Order events are `ORDER_CREATED`, `ORDER_STATUS_CHANGED`, and `ORDER_CANCELLED`.
The WebSocket endpoint checks the session cookie and request origin.

## Tests and checks

Run frontend checks from the repository root:

```powershell
npm run lint
npm run build
node --test
```

Run backend tests from `backend`:

```powershell
npm test
```

Run the browser journey in headed Google Chrome mode (configured with a
500 ms interaction delay):

```powershell
npx playwright install chrome
npx playwright test --headed
```

The browser suite mocks the authentication and state HTTP endpoints and
WebSocket capability check. It exercises the frontend's API-backed workflow
and same-origin tab synchronization. It does not validate live database
transactions or server-to-client WebSocket delivery.

## Current persistence and deployment notes

The frontend loads and saves business state through the authenticated
`/api/state` endpoint. TiDB stores a versioned state snapshot and updates the
normalized ERP tables in one transaction;
`localStorage` is only a browser cache. Concurrent edits with a stale revision
are rejected and the latest server state is reloaded instead of silently
overwritten.

The app checks `/api/health` before opening the authenticated `/api/events`
WebSocket. If the API does not advertise realtime support, it shows Local-only
and does not send repeated WebSocket requests.

See [DATABASE_FLOWCHART.md](./DATABASE_FLOWCHART.md) for the relational model,
state synchronization boundary, and order-to-finance flow. Configure TiDB
credentials only in `backend/.env` or the backend deployment environment; never
put database secrets in Vite variables or commit them to Git.

For the Thai role-by-role user guide, screen workflows, TiDB table glossary,
flowcharts, and read-only SQL checks, see [USER_GUIDE_TH.md](./USER_GUIDE_TH.md)
and the printable [PDF user guide](./docs/orange-farm-user-guide-th.pdf).

For one printable guide combining all role-based usage workflows, the full
system test plan, safe Staging-only test guidance, SQL verification, and the
27-table TiDB dictionary, see the
[full system guide PDF](./docs/orange-farm-full-system-guide-th.pdf).
The source guides remain available in
[USER_GUIDE_TH.md](./USER_GUIDE_TH.md),
[USER_TEST_GUIDE_TH.md](./USER_TEST_GUIDE_TH.md), and
[DATABASE_DICTIONARY_TH.md](./docs/DATABASE_DICTIONARY_TH.md).
