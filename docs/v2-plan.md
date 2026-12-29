# Barbit v2 integration plan

The local T3 scaffold at 2723126 had no application or remote. Import 28b0560 uses tracked files from clean main d4d5b0eb2dab9ff1e14ce2ec121cfb98cdf52720, identical to the requested snapshot. The scaffold icon remained separate. Original checkouts and branches stay untouched. The subsequently requested private GitHub repository was created empty.

## Baseline and decisions

Node 22.21.0, npm 11.6.2, Chrome 158, Edge 159, Docker 29.2.1 and Compose 5.0.2. Both npm ci succeeded. Backend build failed TS2345 on nullable exception times. Vitest passed 276/278 with mocked transports, mismatches on slots and shop shapes. Frontend built, npm run lint failed because ESLint was absent. Docker Desktop returned HTTP 500. A temporary loopback PostgreSQL 17.12 cluster reproduced two v1 commits after synchronized empty SELECT FOR UPDATE results.

Four independent read-only reviews cross-checked booking, isolation, client state and release. A and D preferred GiST over advisory application discipline. B identified pooled search_path leakage, so use isolated schemas with a connection context for every query and transaction. C identified staff headers overriding OTP, incorrect JWT padding and cached identities. Prefer a small shared bilingual formatter and role switch with cache clearing over duplicate demo screens.

|Priority|Owner and files|Depends on|Acceptance|
|---|---|---|---|
|P0|Lead, migrations 014–016, manifests, CI, registration, app shell, router, shared components, hooks, lib, docs and integration|verified import|fresh SQL, v1 upgrade, local build and browser journeys|
|P0|A, backend services + routes appointment(s) and availability, corresponding tests, lib/time|014–015, notifications|race, DST, active shop membership, 12h and transitions|
|P0|B, backend demo, pool, auth, invite, notifications, jobs, tests|016 and route contract|two visitors, reset, expiry, no delivery|
|P0|C1, public views plus customer tests|session and API helpers|search, OTP, 409 recovery, cancel and direct entry|
|P0|C2, staff views, staff layouts and owner components|hooks, language, stats DTO|calendar, filters, settings, schedule, services, exceptions, staff, outcomes|
|P1|Lead, shop, barber and catalog services, routes and tests|015|snapshot and local-date aggregates|
|P0|Independent reviewer|integrated commit|repeat race, roles and isolation|

## Frozen contracts

Keep v1 route paths and wire types, including slots as ISO string[] and profile as {shop,barbers}. Errors {code}, 422 VALIDATION_ERROR, 409 SLOT_TAKEN (also duplicate attempts), 401 UNAUTHORIZED, 403 FORBIDDEN. Create returns 201, never repeat side effects. Appointment history includes timezone. Instants have explicit offset, persisted as timestamptz. Shop days YYYY-MM-DD, Sunday 0, IANA, inclusive report dates, half-open day boundaries. Skip ambiguous and nonexistent starts. Explicit exception overrides weekly closure. Confirmed may cancel at least 12 hours ahead or become completed/no_show once elapsed. Trigger fills appointments.service_name and service_price. Stats totalConfirmed counts only confirmed, expectedRevenue confirmed only, revenue completed only, no-show rate over completed + no_show. GET /shops/mine works for both staff roles.

DEMO_MODE=true only on dedicated barbit_demo or barbit_demo_suffix database. VITE_DEMO_MODE=true for UI. POST /demo/session {role} creates or reuses X-Demo-Session, POST /demo/reset {role} rotates only that visitor. Both return DemoSession as in frontend/src/lib/demo.ts with role JWT. GET /demo/inbox returns InboxItem[] newest first. Other demo requests carry X-Demo-Session, and normal Bearer where required. Expired session 401 DEMO_EXPIRED. OTP retains /auth/otp/send and verify with phone and shopId. No provider or reminder worker in demo. Backend export registerDemo(app) from src/demo.ts installs hooks synchronously before other routes. sendConfirmation(phone, start:Date, timezone) after commit. No legacy seed.

UI routes / for role selection in demo, /explore for HomeView, /mine for MyAppointmentsView, existing paths otherwise. Role switch and inbox in global shell. Use lib/i18n t(en,it), locale, shopDay, shopTime. Store selectedDay(YYYY-MM-DD) at booking to open staff calendars on that day. Session helpers in lib/demo. Customer mutations use useCreateAppointment(token), useCancelAppointment(token). Design uses forest green, warm ivory, Fraunces headings, Manrope text, terracotta accents. Tailwind blue and slate palettes remapped globally. Outcomes recorded in [verification notes](verification.md).

## Integration outcome

The four isolated implementation branches started at c749173. A supplied the booking engine and synchronized its query interface with the new pool. B supplied visitor schemas and notification transport, then serialized OTP replacement and excluded inactive demo staff. C1 supplied the customer journey and its test fixture adjustment for identity-based cache keys. C2 supplied the staff layouts, controls, calendars and reports. The lead integrated the branches, corrected the maintenance connection, implemented snapshot reporting, wired both routers, added real database and browser tests and verified a clean local clone. All P0 and P1 application checks passed locally. The [Docker Compose recheck](verification.md#docker-compose-recheck) also passed. Public release and remote CI remain unverified.
