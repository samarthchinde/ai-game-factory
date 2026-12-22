# Multi-User Authentication & Multi-Machine Deployment

## Environment Configuration

All authentication and storage settings are configured via environment variables (never hardcoded):

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATA_DIR` | `./data` | Directory for `factory.db`, generated builds, exports, assets, and `.session-secret`. |
| `SESSION_SECRET` | Auto-generated in `DATA_DIR/.session-secret` | HMAC-SHA256 key used to hash session tokens. Set explicitly in shared/central deployments. |
| `SESSION_TTL_HOURS` | `168` (7 days) | Session cookie lifetime in hours. |
| `COOKIE_SECURE` | `auto` | `auto` (sets `Secure` on HTTPS), `true` (always), or `false` (HTTP localhost/LAN). |
| `WEB_ORIGIN` | `http://localhost:5173` | Comma-separated allowed frontend origins for CORS with `credentials: true`. |
| `ADMIN_USERNAME` | *(optional)* | Optional initial admin username for headless/automated first-run bootstrap. |
| `ADMIN_EMAIL` | *(optional)* | Optional initial admin email for headless/automated first-run bootstrap. |
| `ADMIN_PASSWORD` | *(optional)* | Optional initial admin password for headless/automated first-run bootstrap. Never commit real passwords. |

## First-Run Admin Migration (Existing Databases)

When upgrading an existing single-admin `factory.db`:
1. Migration `004_auth_and_ownership.sql` adds `users`, `sessions`, `login_attempts`, and nullable `owner_id` columns on `projects`, `jobs`, and `assets`, preserving all existing rows.
2. If `ADMIN_PASSWORD` is provided on startup when `users` is empty, the initial admin account is created and all existing unowned `projects`, `jobs`, and `assets` are automatically assigned to that admin.
3. Otherwise, opening the web app presents the **Initialize Administrator Account** screen so the admin sets their own credentials on first run, which automatically claims all existing local projects, versions, jobs, and assets.

## Deployment Modes

### 1. Independent Laptop Installations
Each Windows/macOS/Linux laptop runs its own local Fastify server (`PORT=8787`), game server (`GAMES_PORT=8788`), Vite frontend (`5173`), and local SQLite database (`DATA_DIR/factory.db`).
- Each laptop has its own independent user accounts, sessions, and projects.
- **Note:** Independent local SQLite databases do **not** automatically synchronize accounts or projects across machines.

### 2. Shared Team Server Deployment
One central machine hosts the Fastify API, game server, built frontend (`STATIC_WEB_DIR`), and central `factory.db`:
- Set `HOST=0.0.0.0`, `PUBLIC_BASE_URL=http://<server-ip>:8787`, `WEB_ORIGIN=http://<server-ip>:8787`, and a fixed `SESSION_SECRET`.
- Team members connect from their laptops via browser; each person logs in with their own admin-created credentials and sees only their own isolated projects, versions, jobs, and assets.
- Behind an HTTPS reverse proxy (Caddy/Nginx), set `COOKIE_SECURE=true` (or `auto` with `X-Forwarded-Proto: https`).

