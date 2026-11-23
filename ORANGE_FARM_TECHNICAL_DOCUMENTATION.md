# Orange Farm — Technical Overview

## Architecture

- The React/Vite application is under [`src/`](src/). Its business state and
  demo data are managed by [`OrangeFarmContext.jsx`](src/context/OrangeFarmContext.jsx)
  and persisted in browser `localStorage`.
- The Express API runs from [`backend/src/server.js`](backend/src/server.js),
  uses `mysql2` to connect to MySQL-compatible databases, and serves the API and
  WebSocket endpoint on the same HTTP server.
- [`backend/sql/schema.sql`](backend/sql/schema.sql) defines users, customers,
  products, stock lots, boxes, orders, baskets, payables, claims, transfers, and
  refund history.
- [`docker-compose.yml`](docker-compose.yml) starts the frontend, backend,
  MySQL, and Caddy reverse proxy. The frontend's Nginx configuration proxies
  `/api/` and WebSocket upgrades to the backend.

## Backend API

Business endpoints are protected by the session-cookie middleware:

| Method | Path | Purpose |
|---|---|---|
| `GET`, `POST` | `/api/orders` | List orders; create an order and reserve its ledger stock |
| `PATCH` | `/api/orders/:id` | Advance an order through `packing` → `ready` → `sent` |
| `POST` | `/api/orders/:id/cancel` | Cancel an unsent order and restore stock from its reservation |
| `GET`, `POST` | `/api/inventory` | Read stock and receive a stock lot |
| `GET`, `POST` | `/api/customers` | List customers and create a customer |
| `GET` | `/api/health` | Check API and database connectivity |

`/api/events` is an authenticated WebSocket endpoint. It broadcasts
`ORDER_CREATED`, `ORDER_STATUS_CHANGED`, `ORDER_CANCELLED`, and
`INVENTORY_UPDATED` messages. The TV monitor subscribes and applies order events
to its local context; the context also uses `BroadcastChannel` for same-origin
tabs.

Order creation and cancellation use database transactions. Orders store a
stock-reservation ledger so cancellation returns orange to its original lot
and boxes to their original stock types. External-lot receiving creates an AP
entry; own-orchard receiving does not.

## Authentication configuration

Backend login credentials currently come from `APP_USERS_JSON` or the
`APP_USERNAME`, `APP_PASSWORD`, and `APP_ROLE` environment variables. Although
the schema contains a `users` table, authentication does not currently read
that table. Set strong, unique credentials on the server and do not expose them
through Vite environment variables or commit them to Git.

The session-signing key is generated when the backend process starts. A restart
invalidates existing sessions, and multiple backend replicas will not share
sessions. A persistent secret/key-rotation design is needed before deploying
multiple replicas.

## Frontend/API boundary

The business screens currently use local context state backed by
`localStorage`; they do not yet load or mutate orders, inventory, and customers
through the new REST API. The REST endpoints can be called by authenticated
clients, and TV clients can receive their WebSocket events, but browser-local
records are not synchronized across devices or with the database. Do not treat
the system as a multi-device source of truth until that integration is
implemented.

The WebSocket client connects to the current page's origin at `/api/events`.
For development, Vite proxies `/api` requests and WebSocket upgrades to
`http://127.0.0.1:3000`; in deployment, keep the frontend and API on the same
origin or configure a corresponding reverse proxy.

## Database and migration notes

The SQL file creates the ERP schema with `CREATE TABLE IF NOT EXISTS`; it is a
fresh-install schema, not a migration from the former `oranges` table. Existing
volumes are not automatically upgraded by the Compose init script. Back up
existing data and apply a reviewed migration before reusing a database.
Database tables also need initial product, customer, inventory, and box data
before the API can process a stocked order.

## Verification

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

The backend tests validate request and stock-ledger behavior with test doubles;
they do not replace integration tests against the selected MySQL/TiDB service.
