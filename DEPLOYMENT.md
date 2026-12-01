# Deployment

## Vercel

`vercel.json` forwards `/api/*` requests through the same site to the existing Render API. The frontend checks its session and submits login credentials to that API; orange data endpoints require the server-issued, HTTP-only session cookie. Push the changes to the branch connected to Vercel and Render to trigger their deployments.

Render deploys commits pushed to `main`. Verify the running backend commit with `curl -i https://bell-orange-farm-frontend.onrender.com/api/health` and check that the `X-Backend-Commit` response header matches the deployed commit SHA.

The backend accepts `APP_USERS_JSON` for multiple role-based accounts, for example:

```json
[
  { "username": "admin", "password": "1234", "role": "admin" },
  { "username": "order_taker", "password": "1234", "role": "order_taker" },
  { "username": "staff", "password": "1234", "role": "staff" }
]
```

The backend includes these demo accounts by default. `APP_USERS_JSON` adds
configured accounts; if a configured username matches a demo account, the
configured entry replaces that demo account. Replace the demo passwords before
public deployment.

## VPS with Docker Compose

1. Install Docker Engine and the Docker Compose plugin on the VPS.
2. Point the domain's DNS A/AAAA records at the VPS and allow inbound TCP ports 80 and 443.
3. Copy `.env.docker.example` to `.env`. Set `DOMAIN`, `APP_PASSWORD`, `MYSQL_ROOT_PASSWORD`, and `DB_PASSWORD` to deployment-specific values.
4. Start the stack with `docker compose up -d --build`.
5. View service status with `docker compose ps` and logs with `docker compose logs -f`.

Caddy provisions HTTPS automatically for the configured domain. The frontend and backend are not directly exposed; MySQL data is kept in the `orange_farm_data` Docker volume. The initial schema is imported when the database volume is first created.

The demo password is intentionally simple and must be replaced before public VPS deployment.
