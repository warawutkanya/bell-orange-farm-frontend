# Orange Farm

Orange Farm is a React/Vite application with an Express API, a MySQL-compatible
database, and a WebSocket event endpoint.

## Run locally

1. Copy `.env.docker.example` to `.env` and set unique passwords and a domain.
2. Start the stack with `docker compose up --build -d`.
3. Open the configured domain and sign in with the credentials configured in
   `.env`.

The Compose stack initializes a new database volume with
[`backend/sql/schema.sql`](backend/sql/schema.sql). For local development without
Docker, install dependencies in the repository root and `backend`, configure
`backend/.env`, run the schema against MySQL, then start `npm run dev` in both
directories. The Vite development server proxies `/api` and WebSocket requests
to `http://127.0.0.1:3000`.

## Backend endpoints

All business endpoints require an authenticated session cookie:

| Method | Path | Purpose |
|---|---|---|
| `GET`, `POST` | `/api/orders` | List orders and create an order |
| `PATCH` | `/api/orders/:id` | Advance an order to `ready` or `sent` |
| `POST` | `/api/orders/:id/cancel` | Cancel an order and restore its reserved stock |
| `GET`, `POST` | `/api/inventory` | Read inventory and receive a stock lot |
| `GET`, `POST` | `/api/customers` | List customers and create a customer |
| WebSocket | `/api/events` | Receive order and inventory events |
| `GET` | `/api/health` | Check API and database connectivity |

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

The browser suite mocks the authentication HTTP endpoints and WebSocket
connection, then exercises the frontend's local-storage workflow and
same-origin tab synchronization. It does not validate live backend credentials,
database transactions, or server-to-client WebSocket delivery.

## Current persistence and deployment notes

The existing React workflows still use browser `localStorage` for business
state. The backend REST API and WebSocket endpoints are available, but the
order-entry, receiving, and customer screens are not yet wired to use them as
the shared source of truth. Do not treat frontend local data as synchronized
across devices.

The TV monitor keeps realtime WebSocket connections disabled by default.
Set `VITE_REALTIME_EVENTS_ENABLED=true` only when the deployed host supports
the authenticated `/api/events` WebSocket endpoint; otherwise the monitor
shows that it is using local-only data and does not retry a missing endpoint.

`backend/sql/schema.sql` creates the ERP tables for a new database. It is not a
migration for an existing database or old `oranges` data. Back up existing data
and apply a reviewed migration before reusing a production database. Configure
database and login credentials only in the backend/VPS environment; never put
secrets in Vite variables or commit them to Git.
