# Barbit

Book a haircut as a customer. Switch to the barber to see it on the calendar, then open the owner's view to see how that appointment affects the shop. The three roles use one Fastify API and one private, disposable PostgreSQL workspace per visitor.

![Barbit demo role picker](docs/screenshots/roles-1440.png)

## Run the demo

**Windows x64, tested locally.** Install Node 22.21 or later in the 22.x line and npm 11. From a clean checkout, run this in PowerShell.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\demo.ps1
```

Open [the local demo](http://127.0.0.1:54173) after the ready message. The script installs both lockfiles, caches a pinned PostgreSQL 17.12 binary in `.local`, builds both packages and creates a new temporary cluster. It reserves loopback ports 54173 (web), 53002 (API) and 55463 (database). Use Ctrl+C to stop the processes and remove that cluster. Run only on a trusted local machine. The disposable loopback database uses trust authentication.

**Docker Compose.** Requires Docker Engine and Compose v2 or newer. The [local Docker check](docs/verification.md#docker-compose-recheck) covered a fresh database, all three health checks and the browser journeys through Nginx.

```sh
docker compose -p barbitv2 up --build --wait
# Open http://127.0.0.1:54173
docker compose -p barbitv2 down
```

The web container proxies `/api`. The API applies packaged migrations before listening. The database uses tmpfs on an internal network with no published database port. Use a distinct project name and set `BARBIT_PORT` when running multiple copies. Neither path requires provider credentials, an existing database or a manual seed.

## A 90-second tour

1. **Customer** → Officina Barber → Andrea Riva → Classic Cut → **Choose date & time**. Pick a date two or more days ahead and an available time. Choose **Continue**, **Send demo code**, **Use code**, then **Confirm booking**.
2. **Barber** opens on that date. Find Matteo Villa at the same time. To try recording an outcome, select yesterday and complete the 16:00 appointment. In Services, choose an icon when adding or editing a service. Customers see it when booking. Use Schedule to edit shifts.
3. **Owner** opens the shared calendar. Filter to Andrea, then open **Stats**. Select yesterday in Day view to see the completed service. Under **Barbers**, invite `alex@example.test` and open the envelope inbox to try the invitation.
4. Switch to **Customer** → **My appointments** to cancel. The circular arrow in the header resets only this visitor. Open the language menu and choose **Italiano** or **English**.

The showcase opens in English and the ordinary app starts in Italian. Each demo session lasts 45 minutes. Explore lists 12 fictional shops with 35 bookable professionals, 272 service offers and 1,000 appointments. Try searching for Roma, select a barber and proceed to date selection to switch the demo to that shop. When booking with a shop owner, use Owner to see their chair. All names, contact details, schedules and appointments are synthetic. New sessions are built relative to the shop's current day in Milan. A second independent browser context gets an independent copy of the directory. Set `DEMO_MAX_SESSIONS` (default 32, range 1–200) to bound database usage. At capacity, existing visitors can still switch roles or reset. Duplicating an existing tab can copy its session storage. Use a separate browser profile to demonstrate isolation.

| Choose a time | Check the calendar | Review the shop |
|---|---|---|
| ![Mobile booking](docs/screenshots/booking-360.png) | ![Barber day view](docs/screenshots/barber-360.png) | ![Owner statistics](docs/screenshots/stats-768.png) |

[All 13 browser captures](docs/screenshots) · [Italian report](docs/screenshots/statistiche-it.png) · [HTTP contract](docs/openapi.yaml) · [Engineering decisions](docs/decisions.md) · [Verification](docs/verification.md) · [Release guide](docs/release.md)

## Architecture

```mermaid
flowchart LR
  Client["React · Vite · Tailwind"] --> State["React Router · TanStack Query"]
  State -->|HTTP + scoped bearer| API["Fastify · TypeScript"]
  API --> Scope["Visitor scope and role guards"]
  Scope --> Services["Availability · bookings · shop reports"]
  Services -->|pg transactions| DB[("PostgreSQL 17")]
  Services --> Delivery["Notification adapter"]
  Delivery -->|demo only| Mail["Visitor inbox"]
  Mail --> DB
  Delivery -. explicit ordinary opt-in .-> Providers["SMS and email providers"]
```

- [Booking service](backend/src/services/appointment.ts) shares [slot generation](backend/src/services/availability.ts) with the public calendar. [Migration 014](backend/src/db/migrations/014_prevent_overlap.sql) enforces non-overlap even when the slot starts empty.
- [Visitor context](backend/src/demo/context.ts) follows requests through asynchronous work. [The pool](backend/src/db/pool.ts) selects a schema on every checkout. The client clears cached data when switching identities.
- [Historical service terms](backend/src/db/migrations/015_capture_service.sql) keep reports stable after edits. [Shop statistics](backend/src/services/shop.ts) use one statement for all totals and breakdowns.

## Shop local time

Registration requires a street address and city. In ordinary mode the backend sends those two fields to [Photon](https://photon.komoot.io/) on registration and location edits. It maps the returned coordinates to an IANA time zone using [geo-tz](https://github.com/evansiroky/node-geo-tz). Bookings, notifications and reports use that saved zone, including daylight saving changes. Moving a shop preserves existing appointment instants. Unresolved locations and lookup failures leave the previous settings intact.

Set `PHOTON_URL` to your own Photon search endpoint before production use or a bulk upgrade. The default public endpoint is intended for light usage. Geographic data comes from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The offline demo uses [GeoNames](https://www.geonames.org/) city data via `i18n-cities` (CC BY 4.0 for the data). For a shared city name, include the region in the city field, for example `Portland, Maine`. The demo otherwise prefers the largest match and does not verify street numbers.

Run `npm run migrate --prefix backend` before starting an upgraded deployment. Migration 017 also looks up existing addresses. For older registrations without streets it uses offline city data and requires a unique time zone. If a location cannot be resolved, the migration prints the shop ID and stops before changing any zones. Correct that shop's street and city or qualify the city with a region or country, then rerun the migration.

## Data model

```mermaid
erDiagram
  SHOPS ||--o{ USERS : employs
  SHOPS ||--o{ BARBERS : lists
  USERS ||--o{ BARBERS : operates
  SHOPS ||--o{ CUSTOMERS : serves
  SHOPS ||--o{ INVITE_TOKENS : issues
  SHOPS ||--o{ OTP_CODES : scopes
  BARBERS ||--o{ WEEKLY_SCHEDULE : works
  BARBERS ||--o{ SCHEDULE_EXCEPTIONS : overrides
  BARBERS ||--o{ BARBER_SERVICES : offers
  SERVICE_CATALOG o|--o{ BARBER_SERVICES : suggests
  SHOPS ||--o{ APPOINTMENTS : hosts
  BARBERS ||--o{ APPOINTMENTS : performs
  CUSTOMERS ||--o{ APPOINTMENTS : books
  BARBER_SERVICES ||--o{ APPOINTMENTS : snapshots
  APPOINTMENTS {
    uuid id PK
    uuid shop_id FK
    uuid barber_id FK
    uuid customer_id FK
    uuid barber_service_id FK
    timestamptz start_time
    timestamptz end_time
    string status
    string service_name
    numeric service_price
  }
```

## Verification and development

Run the entire Windows suite from a clean checkout. The verification path uses the same server startup as the demo and installs Chromium through Playwright.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\demo.ps1 -Verify
```

Individual checks from the repository root use separate lockfiles.

```sh
npm ci --prefix backend
npm ci --prefix frontend
npm run typecheck --prefix backend
npm run typecheck --prefix frontend
npm run lint --prefix frontend
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix backend
npm run build --prefix frontend
```

For manual integration work, provision a **new disposable** PostgreSQL database named `barbit_demo_dev` with `btree_gist` available. Set `DATABASE_URL` to that instance, `DEMO_MODE=true`, `NOTIFICATION_TRANSPORT=fake`, `VITE_DEMO_MODE=true` and `VITE_API_URL=http://127.0.0.1:53002`. Rebuild the frontend after changing Vite variables. Leave ports 53002 and 54173 free for Playwright. Run these steps from the root.

```sh
node backend/dist/db/migrate.js
npm run integration --prefix backend
npm run build --prefix frontend
cd frontend
npx playwright install chromium
npm run e2e
```

Set `CAPTURE=true` for the browser command to refresh the screenshots. Run unit tests without demo environment variables. [GitHub Actions](.github/workflows/verify.yml) defines equivalent checks on a disposable service container. Local runs do not establish remote CI status.

## Scope

This is a low-traffic, single-process portfolio demo. There are no payments or settlement records. Revenue uses the value of completed services. Real notification delivery is disabled by default and was never exercised during verification. The ordinary app keeps password login and registration, with separate customer authorization. Both demo flags are opt-in. The planned hostname is unverified and no public deployment is claimed.
