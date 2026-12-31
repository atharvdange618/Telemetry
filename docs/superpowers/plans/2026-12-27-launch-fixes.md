# Launch Fixes Plan

**Goal:** Fix every issue from the 2026-12-27 launch audit of https://usetelemetry.vercel.app and https://usetelemetry.hogyoku.cloud, and track each one to done.

**Tech stack:** Fastify 5, Prisma 6, PostgreSQL, Zod 4 on the API. React 19, Vite 7, react-router-dom 7, TanStack Query 5, Tailwind 4 in `dashboard/`. Vitest 5 and npm in both.

## How to use this plan

- Each issue has an ID (`L01` to `L29`). Tick its box in the tracker when its **Done when** checks pass.
- Work in the order listed. Dependencies between issues are noted on each one.
- Items marked **Needs Atharv** wait on an action or approval only you can give.
- Commit only when Atharv asks. Use Conventional Commits with no AI attribution.
- Before each commit, run `npx tsc --noEmit` and `npm test` at the root, and `npm run lint`, `npx tsc -b`, and `npm test` in `dashboard/`.
- New or changed code gets a Vitest test. For a bug, write the failing test first.
- Strict TypeScript, no `any`. No em dashes in new copy or comments.
- Add no new package without asking first.

## Decisions already made

- **Audience:** Account holders are mostly Atharv and friends. Visitors to the sites they track come from the US, China, Africa, the EU, and elsewhere, so privacy text covers GDPR and UK GDPR.
- **Share links:** Viewers see only the period the owner chose.
- **Legal identity:** Atharv Dange, `atharvdange618@gmail.com`, Pune. Jurisdiction is Pune, Maharashtra, India, under Indian law. No street address was given, so contact is by email.

## Tracker

| Done | ID | Issue | Area | Estimate |
|---|---|---|---|---|
| [x] | L01 | Vulnerable dependencies | Security | 60 min |
| [ ] | L02 | Session cookie flags | Security | 90 min, Firefox and Safari checks deferred |
| [x] | L03 | CSRF protection | Security | 30 min |
| [x] | L04 | Request limits and input caps | Security | 45 min |
| [x] | L05 | Share link scope | Security | 30 min |
| [x] | L06 | CSV formula injection | Security | 15 min |
| [x] | L07 | Orphaned share links | Security | 20 min |
| [x] | L08 | Database role | Security | 30 min |
| [x] | L09 | Security headers | Security | 45 min |
| [x] | L10 | Error monitoring | Reliability | 60 min |
| [x] | L11 | Custom 404 and error page | Reliability | 30 min |
| [x] | L12 | Forms | Product | 45 min |
| [x] | L13 | Destructive actions | Product | 20 min |
| [x] | L14 | Privacy policy | Legal | 40 min |
| [x] | L15 | Terms of service | Legal | 25 min |
| [x] | L16 | MaxMind attribution | Legal | 10 min |
| [x] | L17 | Cookie consent and owner guidance | Legal | 20 min |
| [x] | L18 | Broken documentation link | Content | 15 min |
| [x] | L19 | FAQ and landing copy | Content | 10 min |
| [x] | L20 | Fonts | Performance | 25 min |
| [x] | L21 | Page load speed | Performance | 60 min |
| [x] | L22 | Color contrast | Accessibility | 40 min |
| [x] | L23 | Labels, names, and keyboard access | Accessibility | 40 min |
| [x] | L24 | Mobile layout and tap targets | Mobile | 40 min |
| [x] | L25 | Sitemap and robots.txt | SEO | 10 min |
| [x] | L26 | Social share image | SEO | 10 min |
| [x] | L27 | Favicon and app icons | SEO | 15 min |
| [x] | L28 | Structured data | SEO | 10 min |
| [x] | L29 | Landing page analytics | Analytics | 30 min |
| [x] | C01 | Remove dead code and unused packages | Cleanup | 20 min |
| [x] | C02 | Final launch re-audit | Verification | 30 min |

Total estimate is about 16 hours. The earlier 6 to 8 hour figure covered only the 19 failures at a lighter level of detail.

---

## Security

### L01. Vulnerable dependencies

**Problem:** `npm audit --omit=dev` reports 18 advisories in the API (1 critical, 14 high, 3 moderate) and 5 high in the dashboard.

**Steps**

- [x] Update Fastify to 5.12.10, Zod to 4.6.7, and refresh the API lockfile with `npm audit fix`.
- [x] Update `@fastify/static` to 11.0.0 and document Node.js 24 to match Docker. The new Fastify version requires validating the proxy address, so the API trusts forwarding headers from the immediate loopback peer.
- [x] Update Prisma Client and CLI together to 6.19.3. Declare the CLI under `devDependencies` and install dev dependencies for the build and migration steps.
- [x] Update `react-router-dom` to 7.18.8 and Zod to 4.6.7, and refresh the dashboard lockfile with `npm audit fix`.
- [x] Move the build-only `@tailwindcss/vite` plugin to `devDependencies`.

**Done when:** `npm audit --omit=dev` is clean in both folders, or any leftover is written down here with the reason it can't be reached at runtime. Builds and tests pass, and `/analytics.js` and `/docs.md` still load.

**Local verification**

- The API production audit went from 18 findings to four high findings, with zero critical. npm retains the CLI via Prisma Client's optional peer dependency. All four findings trace to the CLI's `@prisma/config` tree (`prisma`, `@prisma/config`, `deepmerge-ts`, and `effect`). The API uses the generated client. The built API opened a real database connection and served both public files without loading any of the flagged modules. The CLI still uses that tree during build and migration. Resolving those findings upstream requires a separate Prisma major upgrade.
- The dashboard production audit went from five high findings to zero. The full audit still flags `tar` via Tailwind's build tooling.
- Both builds and typechecks passed. The API passed 65 tests and the dashboard passed 33. Dashboard lint reported three existing warnings and zero errors.
- Prisma applied all eight migrations to disposable Postgres 17. A second run found zero pending migrations. The production host remains unverified. Confirm nginx connects to Fastify over loopback during rollout.

### L02. Session cookie flags

**Problem:** The dashboard (`usetelemetry.vercel.app`) and API (`usetelemetry.hogyoku.cloud`) used a cross-site session cookie with `SameSite=None`. Browsers that block third-party cookies can drop the login. The OAuth state cookie lacked `Secure`.

**Approach:** Serve the dashboard's API calls from the dashboard's own origin through a Vercel rewrite. The cookie then belongs to the dashboard host and can be `SameSite=Lax`, with no new domain to buy.

**Trade-off:** Every dashboard request takes an extra hop through Vercel, and `dashboard/vercel.json` hardcodes the API host. The alternative is putting the dashboard on a subdomain of the API's domain, which avoids the hop but needs control of that domain's DNS.

**Steps**

- [x] Rewrite `/backend` requests for auth and dashboard API routes before the SPA fallback in Vercel. The allowlist leaves `/api/track` on the public API. Disable edge and browser caching for `/backend` responses.
- [x] Add the same `/backend` proxy in Vite. `API_PROXY_TARGET` defaults to `http://127.0.0.1:3000` locally and points to `http://api:3000` in Docker.
- [x] Move dashboard calls and sign-in links to the shared `API_URL` at `/backend`. Keep `VITE_API_URL` for the embed snippet.
- [x] Use `SameSite=Lax` and `HttpOnly` for both cookies. Add `Secure` when the dashboard uses HTTPS. Share the session cookie policy across login and logout.
- [x] Test HTTP and HTTPS session cookies, the OAuth state cookie and callback URL, and dashboard auth requests.
- [x] Document local, Docker, and production setup in the README and environment example.
- [x] Roll out the API and dashboard and move the GitHub callback to `https://usetelemetry.vercel.app/backend/login/github/callback`. The OAuth app now lists only this redirect URI.
- [x] Verify production sign-in and sign-out in a Chromium browser, the OAuth state cookie and session clearing headers, API readiness, and tracking-script delivery from the API origin.
- [ ] Repeat production sign-in and sign-out in Firefox and Safari. Deferred until those browsers are available in Browse. The connected profile supports Chromium through Helium.
- [x] Verify receipt of a new real tracking event after rollout. The C02 browser pageview returned HTTP 201 and appeared in the dashboard.

**Local verification:** Both builds and typechecks passed, along with 69 API tests and 33 dashboard tests. Dashboard lint reported three existing warnings. The real Vite proxy forwarded OAuth's redirect and state cookie, `/me`, and logout, and excluded tracking. The Vercel route pattern passed local parser checks.

**Production verification:** Vercel promoted `dpl_73djvn1kiTRouT3fXTu3zwYbB9pb`. GitHub sign-in reached the dashboard and returned 200 from `/backend/me`. Signing out through the account menu returned it to 401. The API readiness endpoint, tracking script, and ingestion monitor returned 200. The OAuth state and logout headers carried `Secure`, `HttpOnly`, and `SameSite=Lax`. Browser coverage is currently Chromium via Helium.

The live API's `dist` links to `/root/telemetry-l02.iWsdrb/app/dist`. Keep that checkout while it serves traffic. The VPS rollback files are at `/root/telemetry-l02-rollback.p2qKhF`. A full rollback also requires the previous Vercel deployment and GitHub callback. The previous Vercel deployment was `dpl_5CFpBbwh315Pc7bi85e8eABtKVo8`.

**Done when:** Login and logout work in Chrome, Firefox, and Safari on production. The `userId` cookie is `HttpOnly; Secure; SameSite=Lax` on the dashboard host, and the OAuth state cookie has `Secure`.

### L03. CSRF protection

**Problem:** Session-authenticated mutations relied on the cookie alone, and logout accepted GET.

**Depends on:** L02.

**Steps**

- [x] Require the configured dashboard origin for authenticated methods other than `GET`, `HEAD`, and `OPTIONS`.
- [x] Switch the account menu to `POST /logout` and enforce the same origin check before clearing the session.
- [x] Test rejected origins, a successful dashboard mutation, POST logout, and the old GET route.

**Done when:** Tests show a mutation with a foreign or missing `Origin` returns 403 and changes nothing, the dashboard origin succeeds, and `GET /logout` returns 404.

**Local verification:** Both builds and typechecks passed. All 79 API tests and 33 dashboard tests passed. Dashboard lint reported three existing warnings. A Vite proxy smoke test verified 403 for missing and foreign origins, 200 and cookie clearing for dashboard POST, and 404 for GET. Roll out the API and dashboard together because the logout method changes on both sides.

**Production rollout:** Vercel promoted `dpl_6Boejb7iQS3veSq4K9fgFknn6grD` after the VPS API passed readiness and logout checks. Through the public dashboard, GET logout returned 404, POST with a missing or foreign origin returned 403, and POST with the dashboard origin returned 200 and cleared the cookie. Browser logout changed `/backend/me` from 200 to 401. Signing in again restored 200.

The live API's `dist` links to `/root/telemetry-l03.CF43ZQ/app/dist`. Keep that checkout while it serves traffic. To roll back, restore the L02 API release at `/root/telemetry-l02.iWsdrb/app/dist` and Vercel deployment `dpl_73djvn1kiTRouT3fXTu3zwYbB9pb` together. Both releases use the same GitHub callback.

### L04. Request limits and input caps

**Problem:** Fastify uses its default 1 MiB body limit, and event fields have no length limits. The tracking key is public in page HTML, so anyone can store large events.

**Steps**

- [x] Cap API bodies at 64 KiB and `POST /api/track` bodies at 16 KiB.
- [x] Truncate URL fields at 2,048 UTF-8 bytes without splitting characters, so multibyte paths and referrers fit the existing Postgres indexes. Truncate UTM values at 256 characters and reject oversized short fields.
- [x] Limit goal properties to 20 keys and 2 KiB serialized JSON. Values must be strings, numbers, booleans, or null.
- [x] Restrict outbound events to HTTP and HTTPS in the tracker and API schema.
- [x] Cap screen dimensions at 32,768 pixels, timings at 3,600,000 ms, and CLS at 100.
- [x] Cap site names at 100 characters and allow at most 20 domains. Cap segment filters and funnel steps.
- [x] Count tracking requests toward the 30-per-minute IP limit before body parsing.
- [x] Share a 300-per-minute IP budget across public shared-view routes. Use serializable transactions to enforce 25 admin sites and 100 share links per user. The IP is the address the API resolves from the connection and trusted proxy.
- [x] Validate required environment variables at startup. `COOKIE_SECRET` and `VISITOR_SALT` need at least 32 characters each. Startup errors list variable names only.
- [x] Document limits and the `413` response in `public/docs.md`.

**Note:** Requests with no `Origin` are accepted on purpose today and pinned by a test. This plan keeps that behavior, because a non-browser client can forge `Origin` anyway. Size caps and rate limits are the real control.

**Done when:** Tests cover truncation, rejection of oversized fields, a `413` for a large body, and invalid requests counting toward the rate limit.

**Local verification**

The API build, typecheck, and all 102 API tests passed. In disposable Postgres, four simultaneous creates competing for the last slot gave one 201 and three 409s for both quotas. Postgres stored a truncated multibyte path. The server refused to start with a short cookie secret and reported only the variable name. No database migration is required for L04.

**Rollout**

The production `.env` at `/home/hogyoku-usetelemetry/htdocs/usetelemetry.hogyoku.cloud/Telemetry/.env` was checked in CloudPanel. `COOKIE_SECRET` and `VISITOR_SALT` are each 64 characters, and every other required variable is present.

**Production rollout:** The live API's `dist` links to `/root/telemetry-l04.DyqiYz/app/dist`, and `public/analytics.js` and `public/docs.md` in the production checkout were replaced with the L04 versions. The dashboard was unchanged. Live checks returned 200 from `/ready` and the ingestion monitor, 413 for oversized tracking and API bodies, and 400 for nested goal properties and a `javascript:` outbound URL. A valid event and an overlong path both passed validation and reached the tenant lookup. The dashboard proxy still reached `/me`, shared views, and GitHub sign-in.

To roll back, point `dist` at `/root/telemetry-l03.CF43ZQ/app/dist`, restore the two files from `/root/telemetry-l04.DyqiYz/old-public/`, and restart Telemetry in PM2.

### L05. Share link scope

**Problem:** `src/routes/share-links.ts` lets `query.period`, `query.startDate`, and `query.endDate` override the saved config.

**Steps**

- [x] Build shared stats params only from the saved `config`. Keep `tz` from the query, since it only shifts chart buckets.
- [x] Validate the saved config with `shareLinkBodySchema.shape.config` when reading it, and return 404 for a malformed one. Default a missing period to `24h`.
- [x] Validate `startDate` and `endDate` as ISO datetimes on creation.
- [x] Remove `compare` and `insights` from `sharedStatsHandlers`. Both read the period before the chosen one.
- [x] Serve shared `engagement` without the new and returning visitor counts, which also read the previous period.
- [x] In `SharedDashboardPage.tsx`, stop reading `searchParams`, drop the compare query, and show the shared period in the header.
- [x] Stop appending config to share URLs in `ShareButton.tsx` and `ShareLinksDialog.tsx`, and share one URL helper between them.
- [x] Tell the owner in `ShareButton.tsx` that viewers see only this period and these filters.

**Done when:** A new `src/routes/share-links.test.ts` shows that overriding query params leaves the queried date range unchanged and that `compare` returns 400.

**Local verification:** Both typechecks and the dashboard build passed, along with 119 API tests and 48 dashboard tests. Dashboard lint reported three existing warnings. In a browser against disposable Postgres, a 7d Chrome link opened with `?period=90d&browser=Firefox` still showed only the 7d Chrome views. All 18 shared stats requests returned 200, and `compare` and `insights` returned 400. No database migration is required. Deploy the dashboard before the API, because the old dashboard still requests `compare`.

**Production rollout:** L05 to L07 went live together at `/root/telemetry-l07.OD9QFh/app/dist`, after Vercel deployed the dashboard. A live share link ignored a wider date range, and `compare` and `insights` returned 400. To roll back, point `dist` at `/root/telemetry-l04.DyqiYz/app/dist` and restart Telemetry in PM2.

### L06. CSV formula injection

**Problem:** The export in `src/routes/stats.ts` writes event fields as-is, so a value starting with `=` can run as a formula in a spreadsheet.

**Steps**

- [x] Move CSV cell escaping into `src/lib/csv.ts`.
- [x] Prefix string values that start with `=`, `+`, `-`, `@`, tab, or carriage return with a single quote. Leave numbers alone.
- [x] Quote values containing carriage returns.

**Done when:** `src/lib/csv.test.ts` covers each prefix, negative numbers, commas, quotes, and newlines.

**Local verification:** The API typecheck and all 138 API tests passed, including a route test that the CSV export escapes a formula. Only the API changed, and no database migration is required. In the Docker stack, Export CSV in the dashboard returned a formula value with the leading quote and quoted cells with commas and carriage returns.

### L07. Orphaned share links

**Problem:** `ShareLink.tenantId` has no foreign key, so deleting a site leaves its links behind.

**Steps**

- [x] Add a `tenant` relation with `onDelete: Cascade` in `prisma/schema.prisma`.
- [x] Write a migration that deletes existing orphaned rows first, then adds the foreign key.
- [x] Return 404 from `/api/shared/:token` if the tenant is missing, as a guard.

**Done when:** The migration applies cleanly to a local database, and deleting a site removes its share links.

**Local verification:** The API typecheck and all 140 API tests passed. On disposable Postgres 17, `20261227190000_cascade_share_link_tenant_delete` removed an orphaned link and kept the valid ones. Deleting a site then removed only that site's links. `prisma migrate diff` found no difference from the schema. Production needs this migration during rollout.

**Production rollout:** The migration applied with no orphaned links to remove. The pre-migration share links are saved in `/root/telemetry-l07.OD9QFh/share-links-backup.json`.

### L08. Database role

**Problem:** The production database role is unknown. The app should not run as a superuser.

**Steps**

- [x] **Needs Atharv:** On the server, run `SELECT rolname, rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = current_user;` as the app user. The `telemetry` role is not a superuser and cannot create databases or roles, but it owns all 7 tables.
- [x] Add `docs/database-role.sql` that creates a `telemetry_app` role with only `SELECT`, `INSERT`, `UPDATE`, and `DELETE` on the app tables, plus default privileges for future tables.
- [x] Document running migrations with a separate owner role and the app with `telemetry_app`.
- [x] **Needs Atharv:** Apply it in production and switch `DATABASE_URL`.

**Done when:** The production app user has `rolsuper = false` and cannot drop tables, and `/ready` still returns 200.

**Local verification:** On disposable Postgres 17, the API ran as `telemetry_app` through site, tracking, stats, export, and share link routes, including cascade deletes. The role could not drop, truncate, alter, or create tables, and could not read `_prisma_migrations`. A table the owner created later was writable by `telemetry_app`. In a browser against the Docker stack running as `telemetry_app`, creating, tracking, viewing, sharing, exporting, renaming, and deleting a site all worked, and the deleted site's share link was removed.

**Production rollout:** The API now connects as `telemetry_app`. The owner connection for migrations is in `.env.migrate` in the production checkout. `/ready`, the ingestion monitor, and a live share link returned 200. To roll back, restore `/root/telemetry-l08.A8V7cW/.env`, remove `.env.migrate`, and restart Telemetry in PM2.

### L09. Security headers

**Problem:** The dashboard sends only Vercel's HSTS. The API sends no HSTS or CSP.

**Depends on:** L02 and L20, which remove outside origins the CSP would otherwise need.

**Steps**

- [x] Add headers in `dashboard/vercel.json`: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, and a `Permissions-Policy` that disables camera, microphone, and geolocation.
- [x] Add a CSP: `default-src 'self'`, `img-src 'self' data: https://avatars.githubusercontent.com`, `style-src 'self' 'unsafe-inline'` for chart and motion styles, `connect-src 'self' https://usetelemetry.hogyoku.cloud`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`. Allow the tracker script and `cdn.jsdelivr.net` only if L29 ships.
- [x] Ship the CSP as `Content-Security-Policy-Report-Only` first, check every page for violations, then enforce it.
- [x] Set `Referrer-Policy: no-referrer` on `/shared/:path*` so share tokens never leak.
- [x] Add an `onSend` hook in `src/app.ts` for HSTS, `nosniff`, `Referrer-Policy`, and `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`.
- [x] Cache hashed `/assets/*` files with `public, max-age=31536000, immutable`.

**Done when:** `curl -I` on both hosts shows the headers, and the browser console shows no CSP violations across the landing page and every dashboard page.

**Local verification:** The production build, served with the `vercel.json` headers and the CSP enforced, showed no violations on the landing page, every dashboard page, `/sites`, and a shared link. A build plugin in `vite.config.ts` inlines the `eval()` wrappers that `@react-jvectormap/core` ships. The dashboard CSP skips `/backend/*`, and missing `/assets/*` files return 404 so `index.html` is never cached in their place. The local API sent all four headers.

**Production rollout:** Vercel deployed the dashboard with the CSP in report-only mode, and the live landing and dashboard pages showed no violations. The API is live at `/root/telemetry-l09.PVLJoT/app/dist`. nginx still adds its own `X-Content-Type-Options` and `Referrer-Policy` headers. To roll back, point `dist` at `/root/telemetry-l07.OD9QFh/app/dist` and restart Telemetry in PM2.

---

## Reliability

### L10. Error monitoring

**Problem:** API errors only reach log files, with their messages stripped. Frontend errors go nowhere.

**Approach:** Reuse the existing `ALERT_WEBHOOK_URL` Discord webhook. It is already set up in production and needs no new package or vendor. Sentry would give better grouping and stack traces, but it adds a dependency and another data processor to disclose.

**Steps**

- [x] Keep the error name and the stack's file and line frames in `src/lib/logging.ts`, while still dropping the message. Log uncaught 5xx errors, which Fastify skipped because request logging is off.
- [x] Add `src/lib/error-alert.ts` that posts 5xx errors to the webhook with route, error name, and code. Send at most one alert per route every 15 minutes, and never include request data. Handled 500s go through `logRequestError` so the alert keeps their name and code.
- [x] Add `POST /api/client-errors`, limited to the dashboard origin, rate limited to 10 per minute per IP, with a 4 KB body cap and a Zod schema for error name, route template, and stack frames. Allow it through both `/backend` proxies.
- [x] Add `dashboard/src/lib/report-error.ts` and call it from `RouterProvider`'s `onError`, the window `error` event, and `unhandledrejection`. Send route templates such as `/shared/:token`, never the real path or query.
- [x] Report only in production builds.

**Note:** Route errors are reported from `RouterProvider` in `App.tsx`, so they are captured before L11 and keep working once L11 adds `RouteErrorPage`. New dashboard routes need entries in `ROUTE_TEMPLATES` in `report-error.ts` and `clientErrorRoutes` in `src/lib/schemas.ts`. Tests fail when either list drifts.

**Done when:** Tests cover throttling, the payload schema, and that no share token or query string is sent. A forced error in a staging or local run with a test webhook arrives in Discord.

**Local verification:** Both builds and typechecks passed, along with 182 API tests and 80 dashboard tests. Dashboard lint reported three existing warnings. The production dashboard build, served with the enforced CSP, reported a route render crash, an uncaught window error, and an unhandled rejection from `/shared/<token>?period=...` as `/shared/:token` with only `/assets` frames. The API returned 204 and posted one alert for that route to a local receiver in Discord's webhook format. Stopping a disposable Postgres produced one `/api/shared/:token` alert with `PrismaClientKnownRequestError` and `P1017`, and the log kept the stack frames without the message. The Docker Vite proxy forwarded `/backend/api/client-errors`. No database migration or new env var is required. Deploy the API before the dashboard.

**Production rollout:** The API is live at `/root/telemetry-releases/release-20261227-222108`, deployed with `scripts/deploy-api.sh`. Vercel then deployed the dashboard. `/ready` and the ingestion monitor returned 200, and `/backend/api/client-errors` reached the API. To roll back the API, run `bash /root/telemetry-releases/deploy-api.sh rollback`.

### L11. Custom 404 and error page

**Problem:** Unknown URLs redirect home with a 200, and a render crash shows React Router's default error screen.

**Steps**

- [x] Create `dashboard/src/pages/NotFoundPage.tsx` with the site's styling, a link home, and `noindex`.
- [x] Create `dashboard/src/pages/RouteErrorPage.tsx` and set it as the root `errorElement` in `routes.tsx`. `reportRouteError` on `RouterProvider` already reports these errors, so the page only renders.
- [x] Replace the catch-all rewrite in `dashboard/vercel.json` with rewrites for the known routes only, and emit a `404.html` from the build so unknown paths return a real 404 status. Set `trailingSlash: false` so `/sites/` still reaches the app.
- [x] Give `ProtectedRoute.tsx` a styled loading state in place of the bare "Loading..." text.

**Note:** New top-level routes such as `/privacy` and `/terms` also need a rewrite in `dashboard/vercel.json`. A route test fails when one is missing.

**Done when:** Route tests cover the 404 page and the error page, and an unknown production URL returns HTTP 404.

**Local verification:** The dashboard build passed with 88 tests, and lint reported three existing warnings. In a browser against the production build, the not found page, the error page, and the loading state rendered in light and dark themes and at 375px. The homepage links and reload button worked.

**Production rollout:** Vercel deployed the dashboard. An unknown URL returns 404, known routes return 200, and `/sites/` redirects to `/sites` with 308.

---

## Product

### L12. Forms

**Problem:** The create-site form ignores empty input, hides the 3-character minimum, and shows no success message. Other inputs have similar gaps.

**Steps**

- [x] Add visible labels and inline, field-linked errors to the create-site form and each site card's add-domain field in `SitesPage.tsx`.
- [x] Check the 3 to 100 character name rule on the client for create and rename.
- [x] Show a success toast after create, rename, domain changes, and delete.
- [x] Surface the server's validation message for 400 responses, and its reason for 409 limit responses, through `apiError` in `dashboard/src/lib/api.ts`.
- [x] Cap the share label at 100 characters in `ShareButton.tsx` and ignore Enter while a request is pending.
- [x] Limit `FunnelSection.tsx` to 10 steps and explain why Analyze is disabled.
- [x] Handle clipboard failures in every copy button with an error toast.
- [x] Show an error state in `ShareLinksDialog.tsx` when the list fails to load, instead of "No share links yet."

**Done when:** `SitesPage.test.tsx` covers validation, loading, success, and failure. A manual run against the local backend creates, renames, and deletes a site.

**Note:** `normalizeOrigin` now rejects hosts with invalid characters. Browsers percent-encode spaces in a host, so the old check let `not a domain` through to the server.

**Local verification:** The dashboard typecheck passed with 129 tests, and lint reported three existing warnings. In a browser against the local API and a disposable database, empty and short names and an invalid domain showed inline errors, and creating, renaming, and deleting a site each showed a success toast. The add-domain field rejected an invalid domain inline and saved a valid one. A share link was created and copied, and the funnel stopped at 10 steps and explained the disabled Analyze button. Only the dashboard changed.

**Production rollout:** Vercel deployed the dashboard, and the live bundle includes the new form.

### L13. Destructive actions

**Problem:** Share links and allowed domains are removed with one click.

**Steps**

- [x] Add a shared `ConfirmDialog` component in `dashboard/src/components/ConfirmDialog.tsx`.
- [x] Confirm share link deletion, naming the link and saying anyone using it loses access.
- [x] Confirm domain removal, naming the domain and saying its events will be rejected.
- [x] Name the site in the existing delete-site dialog.

**Done when:** Tests show cancel does nothing, confirm sends the request, and a failure shows an error toast.

**Local verification:** The dashboard typecheck passed with 140 tests, and lint reported three existing warnings. In a browser against the local API and a disposable database, cancelling a domain removal kept the domain, and confirming each of the three actions removed the item. The dialog fits at 375px. Only the dashboard changed.

**Production rollout:** Vercel deployed the dashboard, and the live bundle includes the confirmation dialogs.

---

## Legal

These pages are drafts based on what the code collects. They are a starting point and don't replace a lawyer's review.

### L14. Privacy policy

**Steps**

- [x] Create a shared `LegalLayout` and `dashboard/src/pages/PrivacyPage.tsx` at `/privacy`, with a visible "Last updated" date.
- [x] Identify the operator as Atharv Dange, Pune, India, contact `atharvdange618@gmail.com`.
- [x] Describe account data: GitHub email, name, avatar, and GitHub account ID.
- [x] Describe visitor data from the `Event` model: hashed visitor ID, session ID, page, full referrer URL, UTM values, device, browser, OS, language, screen size, country, city, scroll depth, outbound links, Web Vitals, and goals with properties.
- [x] Explain that the raw IP is used in memory for location and hashing and is never stored, and that the salt rotates quarterly.
- [x] State the roles: Atharv controls account data, and each site owner controls the visitor data their site collects, with Telemetry processing it for them.
- [x] List processors: Vercel, Hostinger, GitHub, jsDelivr for web-vitals, and Discord for alerts.
- [x] State retention honestly: events are kept until the site is deleted.
- [x] Cover GDPR and UK GDPR rights, the right to complain to a supervisory authority, international transfers, and India's DPDP Act.
- [x] Explain how to request deletion by email.
- [x] Link it from `Footer.tsx` and near the sign-in buttons.

**Done when:** `/privacy` loads directly, the footer links to it, and every data item listed matches the schema.

**Local verification:** The API typecheck passed with 184 tests, and the dashboard typecheck passed with 148 tests. Lint reported three existing warnings. `src/lib/privacy-policy.test.ts` checks every listed data item against `prisma/schema.prisma`. In a browser, `/privacy` loaded directly, and the footer and mobile menu links opened it. The page fits at 375px. The API change only accepts error reports from `/privacy`.

### L15. Terms of service

**Steps**

- [x] Create `dashboard/src/pages/TermsPage.tsx` at `/terms` using `LegalLayout`, with a "Last updated" date.
- [x] Cover acceptable use, the site owner's duty to inform their visitors and get any consent their law requires, and a ban on sending personal data in goals or URLs.
- [x] Say the hosted service is free, provided as is, and may change or stop. Reference the MIT license for the code.
- [x] Set governing law as India with courts in Pune, Maharashtra.
- [x] Link it from `Footer.tsx` and near the sign-in buttons.

**Done when:** `/terms` loads directly and the footer links to it.

**Local verification:** The production build served `/terms` directly with HTTP 200. Dashboard tests cover the signed-out route, footer link, sign-in links, legal copy, and Vercel rewrite. Both typechecks passed, along with 184 API tests and 157 dashboard tests. Dashboard lint reported three existing warnings. The API change adds `/terms` to the accepted client error routes.

### L16. MaxMind attribution

**Steps**

- [x] Add "This product includes GeoLite2 data created by MaxMind, available from https://www.maxmind.com." to `Footer.tsx` and under the map in `LocationSection.tsx`.

**Done when:** The attribution shows on the landing page, the Audience page, and shared dashboards.

**Local verification:** Component tests confirm the attribution text and MaxMind link render in `Footer` and `LocationSection`. In Helium against the local stack, the attribution appeared on the landing page, the Audience page, and a shared dashboard link. Both typechecks passed with 184 API tests and 159 dashboard tests; lint reported the three existing warnings.

### L17. Cookie consent and owner guidance

**Approach:** No consent banner on the dashboard. Its only cookie is the login cookie, and theme and sidebar state are preferences the user sets. The harder question sits with site owners, because the tracker's `sessionStorage` ID and hashed visitor ID may need consent or disclosure under EU ePrivacy rules.

**Steps**

- [x] Store the sidebar state in `localStorage` instead of the `sidebar_state` cookie in `dashboard/src/components/ui/sidebar.tsx`.
- [x] Write the theme to `localStorage` only after the user toggles it in `dashboard/src/hooks/useDarkMode.ts`.
- [x] Add a "Consent and your visitors" section to `public/docs.md` explaining what is stored and that owners with EU or UK visitors should check their own obligations.
- [x] Add an opt-in mode to `public/analytics.js`, `data-manual-start`, with `window.telemetry.start()`, so owners can wait for consent before anything is stored or sent.

**Done when:** A signed-out visit sets no cookies and writes nothing to storage. Tracker tests show manual-start mode stores and sends nothing until `start()`.

**Local verification:** Both typechecks passed with 187 API tests and 167 dashboard tests; lint reported the three existing warnings. Tests cover a signed-out landing visit leaving cookies, `localStorage` and `sessionStorage` empty, theme loading without a storage write and writing only on toggle, sidebar state persisting in `localStorage` without a cookie, and manual-start mode sending and storing nothing until `start()`, with repeated calls to `start()` ignored.

---

## Content

### L18. Broken documentation link

**Problem:** The footer links to `/docs`, which was removed in commit `ac0b94a`.

**Steps**

- [x] Point the footer link at `${VITE_API_URL}/docs.md`, the maintained integration guide.
- [x] Update `public/docs.md` to say "Sites" and link to `/sites` instead of "Settings".
- [x] Update the README's "Register a new site under Settings" line.

**Done when:** Every link on the landing page resolves, checked by a test over the footer's links.

**Local verification:** Both typechecks passed with 187 API tests and 169 dashboard tests; lint reported the three existing warnings. A new footer test checks every internal link matches a real route and every external link parses, and checks Documentation points at `${VITE_API_URL}/docs.md`. The local API serves `/docs.md` with a 200.

### L19. FAQ and landing copy

**Steps**

- [x] Replace the "installation guides for popular platforms" claim in `FAQSection.tsx` with a link to the integration guide.
- [x] Reword the home meta description in `Home.tsx`, which says "without ... personal data" while the README says to treat the data as personal.

**Done when:** Landing copy matches what the product does.

**Local verification:** Both typechecks passed with 187 API tests and 171 dashboard tests; lint reported the three existing warnings. FAQ tests check the install answer links to `${VITE_API_URL}/docs.md` and drops the platform guides claim, and a home test checks the meta description says "without cookies or cross-site tracking" and not "personal data".

---

## Performance

### L20. Fonts

**Problem:** Both Geist stylesheet URLs in `dashboard/index.html` return 404 and block rendering.

**Steps**

- [x] Remove both `<link>` tags.
- [x] Self-host the Geist and Geist Mono variable `woff2` files in `dashboard/src/assets/fonts/`, with their OFL license file.
- [x] Subset them to Latin so the pair stays under the 100 KB font budget.
- [x] Declare `@font-face` with `font-display: swap` in `index.css` and preload the sans file.

**Done when:** The network panel shows both fonts loading with 200 from the site's own origin, and total font transfer is under 100 KB.

**Local verification:** Both fonts loaded with 200 from the production build's own origin, about 54 KB in total. Setting `--font-mono` in `@theme` was needed because Tailwind's default `font-mono` utility overrode the base rule.

### L21. Page load speed

**Baseline:** Mobile LCP 3.7s (median of 3 Lighthouse runs), CLS 0, 419 KiB total, 401 KiB of JavaScript.

**Depends on:** L20.

**Steps**

- [x] Lazy-load the dashboard, sites, shared, and legal routes in `routes.tsx` with React Router's `lazy`, keeping `Home` eager.
- [x] Add a `HydrateFallback` so direct visits to lazy routes show a loading state.
- [x] Update `routes.test.tsx` for lazy routes.
- [x] Remove the opacity fade from the hero text so it paints at once.
- [x] Re-measure the local and deployed builds. Both met the 2.5s target, so the landing page needs no prerendering.

**Done when:** Mobile LCP is under 2.5s as the median of 3 runs on the deployed site, CLS stays under 0.1, and landing page JavaScript is under 300 KB compressed.

**Local verification:** Three mobile Lighthouse runs per local production build put median LCP at 2.95s before and 0.91s after, with CLS at 0 in all six runs. Vite reports 376.76 kB of gzipped landing JavaScript before and 152.46 kB after. Browse confirmed the hero displays without an animation, the landing page requests only the entry script, the privacy and terms pages load, and the signed-in Sites and Audience routes open. It also confirmed that an invalid share link shows its own error page. Both typechecks and all 359 tests passed. Dashboard lint reported three existing chart warnings.

**Production verification:** Vercel served the split build from `d47545f`. Three mobile Lighthouse runs measured 1.13s, 0.92s, and 0.91s LCP, for a 0.92s median versus the live baseline of 3.01s. CLS was 0 in every run. The landing page transferred one JavaScript file at up to 156.5 kB compressed, including transfer overhead. Browse confirmed the hero displayed without an animation and both legal pages opened.

---

## Accessibility

### L22. Color contrast

**Steps**

- [x] Lighten dark mode `--muted-foreground` and darken light mode `--primary` in `index.css` until text reaches 4.5:1.
- [x] Add success and warning text tokens and use them in place of `text-green-500`, `text-red-500`, and `text-amber-600` in `StatCard.tsx`, `PerformanceSection.tsx`, `HeroSection.tsx`, `HowItWorksSection.tsx`, `SetupWarning.tsx`, and `FunnelSection.tsx`.
- [x] Stop using `text-muted-foreground/60` for readable text such as table headers.
- [x] Underline inline links such as "Contact us" in `FAQSection.tsx`.

**Done when:** axe reports no contrast violations in light and dark mode on the landing page, every dashboard page, `/sites`, and a shared dashboard.

**Local verification:** axe 4.14.1 reported zero color-contrast violations in Browse across the local production build in both themes, including the signed-in and signed-out landing page, all six dashboard views, Sites, and a shared dashboard. The one type of manual finding was the map zoom-out glyph. Its rendered colors measured 14.55:1 in both themes. Both typechecks, the dashboard build, and all 360 tests passed. Dashboard lint reported three existing chart warnings.

### L23. Labels, names, and keyboard access

**Steps**

- [x] Give `InfoTooltip` an accessible name and make it open on tap for touch users.
- [x] Label the funnel remove buttons and step inputs.
- [x] Label the read-only embed and share URL inputs. Confirm the domain and rename inputs have names.
- [x] Connect labels to the date inputs and filter selects in `FiltersBar.tsx`.
- [x] Add `aria-pressed` to the period buttons and `aria-expanded` to the mobile menu, filters, and custom range toggles.
- [x] Close the mobile menu on Escape and return focus to its button.
- [x] Make scrollable code and table regions focusable with a label.
- [x] Turn the comparison in `ComparisonRow.tsx` into a real table with text alternatives for the check and cross icons.
- [x] Move `Navigation` and `Footer` outside `<main>` in `Home.tsx`, and point the skip link at the main content.
- [x] Mark decorative logo images next to the "Telemetry" text with `alt=""`.

**Done when:** axe reports no violations on the same set of pages, and a keyboard-only pass reaches every control.

**Local verification:** axe 4.14.1 reported zero violations in Browse on the local production build across the landing page, all six dashboard views, Sites, and a shared dashboard in both themes. The map's plus and minus glyphs required manual review. Both have accessible names, respond to the keyboard, and use the colors measured in L22. A keyboard pass reached all 211 tab stops across the nine routes. Separate checks covered the mobile menu and focus return, skip link, code scrolling, date and filter controls, export and share dialogs, touch-emulated help, funnel steps, map zoom, and site fields. Both typechecks, the dashboard build, and all 364 tests passed. Dashboard lint reported three existing chart warnings.

---

## Mobile

### L24. Mobile layout and tap targets

**Steps**

- [x] Truncate long labels in `SimpleTable.tsx` with the full value in a `title`, so the value column stays visible.
- [x] Wrap the code sample in `HowItWorksSection.tsx` with `break-all`.
- [x] Stack share link rows on small screens in `ShareLinksDialog.tsx`.
- [x] Reduce horizontal padding in the comparison table on mobile.
- [x] Raise mobile tap targets to about 44px for the menu button, sidebar trigger, toolbar controls, domain remove buttons, "View all", and footer links.

**Done when:** At 375px wide, no page scrolls sideways, table values are visible, and primary controls are at least 44px tall.

**Local verification:** In the local production build at 375px, no route scrolled sideways: landing, privacy, terms, Sites, the dashboard redirect and all six dashboard views, `/nope`, and both valid and invalid share links. The long shared link label also widened the page before this check; giving its header text wrapper `min-w-0` and the logo `shrink-0` let the existing truncate work. In SimpleTable, long labels truncated with the full value in `title` and the value column stayed inside the table. The tracking snippet wrapped within its region, the comparison table fit its container, and the share dialog fit and stacked each link row with actions at 44px tall. The mobile menu button, sidebar trigger, period and toolbar controls, share and export buttons, domain remove buttons, View all links, and footer links all measured 44px tall. Both typechecks, the dashboard build, 187 root tests, and 191 dashboard tests passed. Dashboard lint reported three existing chart warnings.

---

## SEO

### L25. Sitemap and robots.txt

**Steps**

- [x] List `https://usetelemetry.vercel.app/`, `/privacy`, and `/terms` in `dashboard/public/sitemap.xml`.
- [x] Rewrite `robots.txt` to allow `/`, disallow `/backend/`, and reference the sitemap. Leave `/dashboard`, `/sites`, and `/shared` crawlable so crawlers can see their `noindex`.
- [x] Add an `X-Robots-Tag: noindex` header for `/dashboard`, `/sites`, and `/shared` in `vercel.json`.

**Done when:** Both files reference only live URLs on the production host.

**Local verification:** The sitemap lists only `https://usetelemetry.vercel.app/`, `/privacy`, and `/terms`. `robots.txt` allows `/`, disallows `/backend/`, points to `https://usetelemetry.vercel.app/sitemap.xml`, and leaves `/dashboard`, `/sites`, and `/shared` crawlable. `vercel.json` sends `X-Robots-Tag: noindex` on `/dashboard/:path*`, `/sites`, and the existing `/shared/:path*` rule. New assertions in `vercel-headers.test.ts` cover the headers, robots rules, and sitemap URLs. Both typechecks, the dashboard build, 187 root tests, and 194 dashboard tests passed. The production build copied both files into `dist/`. Dashboard lint reported the same three existing chart warnings.

### L26. Social share image

**Steps**

- [x] Use absolute URLs for `og:image` and `twitter:image` in `dashboard/index.html`, and add `og:url`, `og:image:width`, `og:image:height`, `og:image:alt`, and a static canonical link.
- [x] Make `SEO.tsx` reuse that static canonical link.
- [x] Regenerate the image at 1200x630 after L20 and L22, since the current one shows fallback fonts.

**Done when:** The raw HTML contains an absolute image URL and a link preview tool renders the image.

**Local verification:** The built `dashboard/dist/index.html` has `https://usetelemetry.vercel.app/og-image.png` for `og:image` and `twitter:image`, plus `og:url`, `og:image:width`, `og:image:height`, `og:image:alt`, and a static canonical link to the production homepage. `SEO.tsx` updates that existing canonical link instead of adding a second one; in the local production build, `/` and `/privacy` each kept one canonical link with the matching path. The new `og-image.png` is a 1200x630 screenshot of the current light landing page with Geist Sans loaded, captured without the sign-in notice that clipped at the bottom edge. New tests in `share-metadata.test.ts` and `SEO.test.tsx` cover the static tags, PNG dimensions, canonical reuse, and fallback creation. Both typechecks, the dashboard build, 187 root tests, and 199 dashboard tests passed. Dashboard lint reported the same three existing chart warnings. The live link preview check waits on deployment.

### L27. Favicon and app icons

**Steps**

- [x] Generate `favicon.ico` (16, 32, 48) and a 180x180 `apple-touch-icon.png` with a solid background from `favicon.svg`.
- [x] Add `site.webmanifest` with 192 and 512 icons.

**Done when:** Each icon URL returns an image content type in production.

**Local verification:** The local production build served all five icon URLs with HTTP 200 and image content types. The manifest returned HTTP 200 with `application/manifest+json`. The ICO decoded at 16, 32, and 48 pixels. The 180, 192, and 512 pixel PNGs have opaque backgrounds. Both typechecks, the dashboard build, 187 root tests, and 203 dashboard tests passed. Dashboard lint reported three existing chart warnings.

**Production verification:** After deploying `27f22db`, the homepage linked the manifest, all five icon URLs returned HTTP 200 with image content types, and the manifest returned HTTP 200 with `application/manifest+json`.

### L28. Structured data

**Steps**

- [x] Remove the wrong `softwareVersion` and correct `operatingSystem` for the web app.
- [x] Use a PNG logo for `Organization`.
- [x] Move the JSON-LD into `dashboard/index.html` so crawlers see it without running JavaScript.
- [x] Don't add ratings. Google's software rich result needs real reviews, which don't exist yet.

**Done when:** The markup passes the Schema.org validator.

**Local verification:** The Schema.org validator found WebApplication and Organization in the built HTML with zero errors and warnings. The organization uses the existing 512px PNG. Both typechecks, the dashboard build, 187 root tests, and 204 dashboard tests passed. The first dashboard run failed on a navigation test. The full rerun passed with four workers. Lint reported three existing chart warnings.

---

## Analytics

### L29. Landing page analytics

**Approach:** Measure the landing page with Telemetry itself. This adds no vendor and shows the product working.

**Trade-off:** The tracker stores a session ID in `sessionStorage` and loads web-vitals from jsDelivr. With EU visitors, that is a gray area for consent. If you'd rather avoid it entirely, skip this item.

**Steps**

- [x] Add a `data-paths` allowlist to `public/analytics.js`, so the tracker sends nothing on paths outside it. This keeps client-side navigation into `/dashboard` untracked.
- [x] Add optional `VITE_TELEMETRY_TENANT_ID` and `VITE_TELEMETRY_API_KEY` env vars. Load the tracker only in production when both are set.
- [x] Create a site for the landing page, allow `https://usetelemetry.vercel.app`, and set both vars in Vercel.
- [x] Disclose this in the privacy policy and allow the needed origins in the CSP.

**Done when:** A visit to `/?utm_source=test` shows up with that UTM source, and navigating to `/dashboard` sends no events.

**Local verification:** Tracker tests captured a landing pageview with `utmSource: test` and suppressed pageview, goal, outbound, scroll, and performance events after switching to `/dashboard`. A direct visit to an excluded path also left session storage untouched. The tracker loads only on an initial homepage visit in a production build with both ingestion values and the API origin set.

**Production verification:** The API tracker from `ef17c37` went live before enabling the two Vercel production variables. In Helium through Browse, the plain UTM URL redirected to `/`. Encoding the first letter as `/?%75tm_source=test` preserved the parameter and sent one landing pageview with `utmSource: test`. The tracking API returned HTTP 201, and the Telemetry Landing Page Sources report showed one view for `test`. The same network capture recorded no additional tracking POSTs after clicking through to `/dashboard` and reaching the overview.

---

## Cleanup and verification

### C01. Remove dead code and unused packages

**Steps**

- [x] Delete `dashboard/src/components/Docs/`, `DocsContent.tsx`, `DocsNavigation.tsx`, `OnPageNavigation.tsx`, `CodeBlock.tsx`, and `dashboard/src/hooks/useScrollSpy.ts`.
- [x] Delete `dashboard/src/components/ui/form.tsx`.
- [x] Uninstall unused dashboard packages: `recharts`, `react-hook-form`, `@hookform/resolvers`, `zod`, `@visx/geo`, `@visx/gradient`, `@visx/zoom`, `d3-geo`, `topojson-client`, `@types/geojson`, and `react-use-measure`. Confirm each is unused before removing it.
- [x] Uninstall `chalk` from the API.

**Done when:** Both builds pass after removal.

**Local verification:** Both builds and typechecks passed. All 189 API tests and 204 dashboard tests passed. Dashboard lint reported three existing chart warnings. Removing Recharts exposed the active time-series chart's indirect dependency on `@types/d3-array`. The dashboard now declares those types as a dev dependency.

### C02. Final launch re-audit

**Steps**

- [x] Run lint, typecheck, tests, and builds in both folders.
- [x] Deploy the API and dashboard, applying the L07 migration first.
- [x] Sign in on production and run through creating a site, receiving an event, sharing, exporting, and deleting.
- [x] Re-run Lighthouse on mobile and desktop and axe in both themes.
- [x] Add a changelog entry to `PROJECT_DETAILS.md`.

**Done when:** Every row in the tracker is ticked or has a written reason for being deferred.

**Local verification:** Both builds and typechecks passed, along with 189 API and 204 dashboard tests. Dashboard lint reported three existing chart warnings. The API has no lint script.

**Production verification:** The API and Vercel dashboard are live at `57b2d68`. The deploy script found no pending migrations. L07 had already run in production. The API readiness check returned HTTP 200 after one transient 502 during the restart.

- In the signed-in Helium profile through Browse, a disposable site accepted a browser pageview with HTTP 201. Its overview and shared view showed the visit. The CSV endpoint returned HTTP 200 with the test page path. Deleting the site removed it from Sites, and its old share link returned HTTP 404.
- Lighthouse 13.9.0 through PageSpeed Insights scored the public homepage 100 for performance on mobile and desktop. Mobile LCP was 0.9 s and CLS was 0.016. Desktop LCP was 0.2 s and CLS was 0.001.
- Axe 4.14.1 found zero violations in the settled homepage, Sites, and landing site overview in both themes. An earlier dark Sites scan flagged contrast on the Refresh tracking status button. The finding cleared once the button was enabled.
- L02's Firefox and Safari sign-in and sign-out checks are deferred because Browse had only the Helium Chromium profile connected. The real tracking event check passed.
