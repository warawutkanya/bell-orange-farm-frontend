# Orange Farm

React/Vite frontend with an Express API and a MySQL-compatible database.

## Run locally

1. Install frontend dependencies from the repository root with `npm install`.
2. Copy the root `.env.example` to `.env` and set `VITE_API_BASE_URL` to your backend URL. For a local backend, use `http://127.0.0.1:3000`.
3. In `backend`, run `npm install`, copy `backend/.env.example` to `backend/.env`, and set the local MySQL values.
4. Run `backend/sql/schema.sql` against your local MySQL database.
5. Start the API with `npm run dev` from `backend`, then start the frontend with `npm run dev` from the repository root.

If `VITE_API_BASE_URL` is unset during development, the Vite development server proxies `/api` requests to `http://127.0.0.1:3000`.

## Deploy with Vercel, Render, and TiDB Cloud

TiDB Cloud Starter's MySQL-compatible plan is suitable for trying this app without a payment card when the spending limit is set to `$0`. It includes monthly quotas; if a quota is reached, new connections are denied until the quota resets. See the [TiDB Starter plan limits](https://docs.pingcap.com/tidbcloud/select-cluster-tier/#starter).

1. Create a **MySQL-compatible TiDB Cloud Starter** instance with a `$0` spending limit. Save its generated password securely, then run `backend/sql/schema.sql` in TiDB Cloud's SQL editor.
2. Create a Render **Web Service** from this repository with root directory `backend`, build command `npm ci`, and start command `npm start`.
3. In the Render service's **Connect > Outbound** page, copy its outbound IP ranges and add them to the TiDB public endpoint firewall. The initial Render deploy might fail until this firewall rule is in place.
4. In Render's environment settings, add `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `DB_SSL=true` using TiDB's connection details. Set `CORS_ORIGINS` to `https://bell-orange-farm-frontend.vercel.app`, then redeploy the service.
5. In Vercel's environment settings, set `VITE_API_BASE_URL` to `https://<your-render-service>.onrender.com` (without `/api/oranges`), then redeploy the frontend.

Keep database credentials in the hosting providers' environment settings, never in Git or frontend variables. Render's free web services sleep after 15 minutes without traffic and can take about a minute to wake up; free service limits are documented [here](https://render.com/docs/free).

Orange changes are broadcast over a WebSocket at `/api/oranges/events` and clients reload the current list after a change or reconnect. Keep the frontend origin in Render's `CORS_ORIGINS` setting so the realtime connection is accepted.
