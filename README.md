# Telemetry

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Dashboard](https://img.shields.io/badge/Dashboard-usetelemetry.vercel.app-blue.svg)](https://usetelemetry.vercel.app)
[![API Server](https://img.shields.io/badge/API-usetelemetry.hogyoku.cloud-green.svg)](https://usetelemetry.hogyoku.cloud)
[![Privacy First](https://img.shields.io/badge/Privacy-Cookieless-success.svg)](#why-telemetry)

Telemetry is a professional, privacy-first, open-source web analytics platform. Cookieless by design, with no raw IPs stored and a tracking script around 3KB gzipped, it reports page views, visitors, referrers, funnels, and Core Web Vitals from a single line of code.

Drop the cookie banner from your stack, keep your site lightning fast, and retain ownership of your data.

**Get Started on the Cloud:** [usetelemetry.vercel.app](https://usetelemetry.vercel.app)

---

## Why Telemetry?

- **Zero Cookies, Zero Banner Code**: Telemetry does not use cookies, local storage, or persistent cross-site tracking. The only thing it stores in the browser is a random session ID in `sessionStorage`, which the browser deletes when the tab closes. There's no consent dialog to ship for it, though whether your site needs one for the rest of its stack is your call.
- **Pseudonymous Visitor IDs**: The server hashes IP, User-Agent, and tenant ID with a salt that rotates every quarter. It looks up country and city in a local MaxMind GeoLite2 database, so the IP never leaves your server, then discards the raw IP without writing it to the database. Country and city are stored too, since the dashboard charts them, so treat the data as personal and decide what to disclose yourself.
- **Small Script (~3KB gzipped)**: One small script, loaded asynchronously in milliseconds. Events go out as cookieless keepalive requests, so sending them never blocks the page and never gets dropped when a visitor navigates away.
- **Your Data, Your Server**: Self-host it on your own server or run it securely on our managed cloud. Nothing is shared with advertising networks.

---

## Key Features

### Dashboard

A clean, visual dashboard designed for immediate clarity. See page views, unique visitors, referral traffic, and engagement metrics, computed from raw events each time you open it.

### Core Web Vitals Tracking

Monitor performance indicators (LCP, INP, CLS, TTFB, FCP) directly from your users' actual sessions. Find speed bottlenecks before they impact your search rankings.

### Funnels & Conversion Analytics

Define multi-step user paths (e.g., Landing Page → Pricing → Sign Up) to track conversion drop-offs and optimize your product flows.

### Cohort Retention Matrices

Visualize weekly user retention cohorts to measure long-term engagement and product stickiness over time.

### Period-Over-Period Insights

When you open the dashboard, it compares the period you selected against the one immediately before it and cards anything worth a second look: page views or visitors moving more than 10%, a top-five page growing more than 50%, or a referrer pulling in over ten visits. Fixed thresholds, recomputed on each load, no model.

### Ingestion Alerts

If `ALERT_WEBHOOK_URL` is set, the server checks hourly and posts to that webhook when a site's last 24 hours fall under 30% of its 7-day average. Sites under 20 events a day are skipped, since normal swings look like outages at that volume. One alert per site per day. Set it to a Discord webhook to get pinged when tracking quietly breaks.

Use **Refresh tracking status** on the Sites page after installing a snippet. A site with events shows its latest event time. This also works for sites below the alert threshold.

### Server monitoring

- Probe `GET /health` for process liveness and `GET /ready` to check Postgres connectivity.
- When ingestion alerts are enabled, monitor `GET /health/ingestion-alerts` independently. It returns `503` until a check succeeds and when the last success is at least two hours old. A check only succeeds once it has queried Postgres and delivered any required alert.
- When `ALERT_WEBHOOK_URL` is set, 5xx API responses and dashboard errors are posted to it, at most once per route every 15 minutes. Alerts carry the route template and error name, plus the error code for the API or script locations for the dashboard.
- Server logs are JSON. Group tracking requests by `outcome` to distinguish bot filtering, bad keys, disallowed origins, and ingestion failures. Request logs use route templates and omit query strings, headers, bodies, and IP addresses. Configure any reverse proxy or log collector that records requests to omit those fields too.

### Location & Device Analytics

Understand your audience. Aggregate browser type, operating systems, languages, screen resolutions, and country/city-level geolocation.

### Engagement Metrics

Automatically capture scroll depth (max percentage) and clicks on outbound links to see how visitors interact with your content.

---

## Quick Start (Cloud & Managed)

To start tracking your website using the hosted service:

1. Sign up/Log in at the Telemetry Dashboard: [usetelemetry.vercel.app](https://usetelemetry.vercel.app).
2. Register a new site under **Settings** to receive your unique **Tenant ID**.
3. Paste the snippet before the closing `</body>` tag on the public pages you want to measure. For sites with a signed-in app, follow the [internal page guidance](public/docs.md#keep-internal-pages-out-of-analytics).

```html
<script
  async
  defer
  src="https://usetelemetry.hogyoku.cloud/analytics.js"
  data-tenant-id="YOUR_TENANT_ID"
  data-api-key="YOUR_API_KEY"
></script>
```

### Custom Event & Goal Tracking

```javascript
// Track conversions (e.g., signups)
window.telemetry?.goal("signup");

// Track rich custom properties (e.g., purchases)
window.telemetry?.goal("purchase", { plan: "pro", amount: 49 });
```

---

## Security

Telemetry includes built-in protections for the event ingestion endpoint:

- **Bot Detection**: Known bots, crawlers, and scrapers (Googlebot, GPTBot, curl, etc.) are automatically blocked from sending events.
- **Ingestion Alerts**: If `ALERT_WEBHOOK_URL` is set, an hourly check posts to that webhook when a site's last 24 hours fall under 30% of its 7-day average. Catches tracking that broke silently. Off when the variable is unset.
- **Rate Limiting**: The `/api/track` endpoint is rate-limited to 30 requests per minute per IP address. Dashboard API calls are not affected.
- **API Key Authentication**: Each tenant has a unique API key (`tlv_1_...`). When set, only requests with a valid key are accepted. Legacy tenants without a key remain accessible for backwards compatibility.

---

## Self-Hosting & Development

For developers looking to host their own Telemetry instance:

### Prerequisites

- Node.js 24 (matches the Docker setup)
- PostgreSQL database

### 1. Clone & Install

```bash
git clone https://github.com/atharvdange618/Telemetry.git
cd Telemetry
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the root directory:

```env
PORT=3000
DATABASE_URL=postgresql://user:password@localhost:5432/telemetry

# GitHub OAuth Setup (Get Client ID/Secret at github.com/settings/developers)
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret

# Security Secrets (Generate using: openssl rand -base64 32)
COOKIE_SECRET=your_random_32_char_string
VISITOR_SALT=another_random_32_char_string

# Application URLs
# The browser reaches OAuth through the dashboard proxy.
BASE_URL=http://localhost:5173/backend
FRONTEND_URL=http://localhost:5173
GITHUB_URL=https://api.github.com

# Optional: where the GeoIP database lives (defaults to ./GeoLite2-City.mmdb)
GEOIP_DB_PATH=./GeoLite2-City.mmdb
```

### 3. Download the GeoIP Database

Country and city come from MaxMind's free GeoLite2 City database, read locally. Create a free [MaxMind account](https://www.maxmind.com/en/geolite2/signup), download `GeoLite2-City.mmdb`, and put it in the repo root. Without it the server still runs, but events have no location.

The file is gitignored: MaxMind's license doesn't allow redistributing it.

### 4. Run Migrations & Start

```bash
# Push database schema
npx prisma migrate dev

# Run backend (Express/Fastify)
npm run dev

# Run frontend dashboard
cd dashboard
npm install
npm run dev
```

Visit `http://localhost:5173` to access your self-hosted dashboard.

Set the callback URL on your local GitHub OAuth app to `http://localhost:5173/backend/login/github/callback`. Add `VITE_API_URL=http://localhost:3000` to `dashboard/.env.local` for the tracking snippet. Vite forwards dashboard API requests to the local API on port 3000. Set `API_PROXY_TARGET` in the environment that starts Vite if the backend listens elsewhere.

### Or: Run Everything with Docker

Skip steps 1 and 4. With the GeoIP database in the repo root (step 3) and a `.env` holding your GitHub OAuth and security secrets (step 2), run:

```bash
docker compose up
```

This starts Postgres, the API on `:3000`, and the dashboard on `:5173`, with migrations applied and hot reload on both. The dashboard proxies API calls to the API service over the Docker network. Your GitHub OAuth app's callback URL must be `http://localhost:5173/backend/login/github/callback`.

Reset the database with `docker compose down -v`.

### Production Deployments

For production hosting on a VPS or cloud provider, build the production bundle:

```bash
# Install the build and migration tools from the lockfile
npm ci --include=dev

# Compile TypeScript and generate Prisma clients
npm run build

# Apply database migrations before the new server starts
npm exec --no -- prisma migrate deploy

# Start the Node.js production server
npm start
```

Serve the dashboard over HTTPS and proxy its `/backend` requests to Fastify. Use the routes in `dashboard/vercel.json` and strip the `/backend` prefix upstream. Set `FRONTEND_URL` to the dashboard origin and `BASE_URL` to that origin plus `/backend`. Set the GitHub OAuth callback URL to `BASE_URL` plus `/login/github/callback`. Set `VITE_API_URL` to the public API origin when building the dashboard so the tracking snippet points directly to the API.

#### Database roles

Run the API as a role that can only read and write rows, and keep the table owner for migrations. After the first migration, run this as a Postgres superuser, with `owner` set to the role that owns the tables:

```bash
psql -d telemetry -v owner=telemetry -f docs/database-role.sql
```

Set a password for the new role with `\password telemetry_app` in `psql`, then point the API's `DATABASE_URL` at `telemetry_app`. Keep the owner's URL in a separate file the API never loads, such as `.env.migrate`, and use it for migrations:

```bash
(set -a; . ./.env.migrate; set +a; npm exec --no -- prisma migrate deploy)
```

Tables that later migrations create get the same row access automatically.

Alternatively, process managers like PM2 can be used:

```bash
pm2 start ecosystem.config.cjs
```

#### Deploying updates on a VPS

`scripts/deploy-api.sh` builds each release in its own folder under `/root/telemetry-releases`, points the PM2 app's `dist` symlink at it, and checks the live API. A failed check switches back to the old release. Only the live release and the one before it are kept.

```bash
# On the server, as the user that runs PM2
bash /root/telemetry-releases/deploy-api.sh deploy
bash /root/telemetry-releases/deploy-api.sh rollback
bash /root/telemetry-releases/deploy-api.sh status
```

`deploy` uses `main` by default and also accepts a branch name or a full commit SHA. It stops when migrations are pending unless you pass `--migrate`. To deploy commits that are not on GitHub yet, create a bundle locally with `git bundle create release.bundle origin/main..main`, copy it to the server, and run `deploy --bundle release.bundle`. Each successful deploy updates the installed copy of the script.

MaxMind updates GeoLite2 twice a week. On the server, install MaxMind's [geoipupdate](https://github.com/maxmind/geoipupdate), put your account ID and license key in `/etc/GeoIP.conf`, and run it from cron:

```bash
# Tuesdays and Fridays at 06:00
0 6 * * 2,5 geoipupdate
```

geoipupdate writes to `/usr/share/GeoIP` by default, so set `GEOIP_DB_PATH=/usr/share/GeoIP/GeoLite2-City.mmdb` in `.env`. The server watches the file and reloads it when it changes, with no restart.

---

## API Reference (Integration)

Telemetry exposes a rich HTTP REST API for exporting metrics or posting events directly:

| Endpoint              | Method | Description                                         |
| --------------------- | ------ | --------------------------------------------------- |
| `/api/track`          | POST   | Log pageviews, custom goals, or performance metrics |
| `/api/stats/summary`  | GET    | Basic stats (views, visitors, bounce rate)          |
| `/api/stats/pages`    | GET    | Most-visited pages                                  |
| `/api/stats/funnels`  | POST   | Query conversion funnel reports                     |
| `/api/stats/cohorts`  | GET    | Retrieve user cohort retention metrics              |
| `/api/stats/insights` | GET    | Compare the selected period against the previous one |
| `/api/export/events`  | GET    | Export raw event datasets as CSV/JSON               |

For full endpoint definitions and query options, see the [PROJECT_DETAILS.md](PROJECT_DETAILS.md) file.

---

## Tech Stack

- **Backend**: Fastify, Prisma, PostgreSQL
- **Frontend**: React, Vite, Tailwind CSS, shadcn/ui
- **Deployment**: Vercel (Dashboard), CloudPanel / Hostinger KVM VPS (API backend)
- **License**: MIT

This product includes GeoLite2 data created by MaxMind, available from [https://www.maxmind.com](https://www.maxmind.com).
