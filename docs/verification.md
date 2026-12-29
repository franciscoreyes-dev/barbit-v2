# Local verification record

Windows x64, 28–29 December 2026. Application commit `5f216a8`. Subsequent documentation changes do not alter the runtime.

## Provenance and baseline

The T3 project started clean at `2723126` on master, with a scaffold README and icon, no configured remote and no application. The selected clean local source and GitHub main both resolved to `d4d5b0eb2dab9ff1e14ce2ec121cfb98cdf52720`. A separate older Nuxt checkout had user edits and was excluded. Comparing Git trees at import `28b0560` showed only the preserved scaffold icon in addition to the snapshot. No v1 migrations changed.

| Original command in its package | Observed outcome |
|---|---|
| Backend and frontend `npm ci --no-fund --no-audit` | Both passed using their respective locks |
| Backend `npm run build` | TS2345 at availability route line 45, nullable exception fields |
| Backend `npm test` | 276/278, incorrect expectations for the raw slots array and nested shop profile |
| Frontend `npm run build` | Passed |
| Frontend `npm run lint` | Failed, ESLint was missing |
| Two synchronized PostgreSQL clients, migrations 001–013 | Both old guards read zero matching rows. Both inserts committed. The initial red test stopped at the missing v2 migration. |

## Clean local release check

A separate local clone without hardlinks or untracked files ran `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\demo.ps1 -Verify`. The command exited 0, served the compiled code on loopback and shut down the temporary cluster. Node 22.21.0, npm 11.6.2, PostgreSQL 17.12 and Playwright Chromium 141.0.7390.37 were used. Chrome 158 and Edge 159 were detected separately. No live SMS or email transport ran.

| Check | Result |
|---|---|
| Both `npm ci`, both `npm run typecheck`, frontend `npm run lint` | Passed. npm emitted deprecation warnings for scmp and ESLint 9 |
| Backend `npm test` | 368/368 across 20 files |
| Frontend `npm test` | 27/27 across 4 files |
| Both `npm run build` | Passed. Backend dist contains 16 SQL files |
| `node backend/dist/db/migrate.js` | All 16 applied to an empty database. A separate repeat migration completed without reapplying files |
| Backend `npm run integration` | 8/8 on real PostgreSQL, including v1 upgrade, overlap, ordinary auth, OTP, visitor reset, transitions, exceptional hours and reports |
| Frontend `npm run e2e` | 6/6 in Chromium, browser time zone America/Los_Angeles, shop Europe/Rome |
| OpenAPI | Swagger Parser validated 3.0.3. All 38 documented method/path pairs matched Fastify route registrations in demo or ordinary mode |
| `docker compose config --quiet` | Passed with Compose 5.0.2 |
| `docker compose -p barbitv2check up --build --wait` | Blocked before image build by HTTP 500 from Docker Desktop Linux engine. Docker client 29.2.1, no WSL distribution available |
| GitHub Actions, hosting, DNS, production notifications | Not run |

### Browser and review evidence

[Captures](screenshots) come from actual browser runs with synthetic data. Widths 360, 768 and 1440 cover role selection, booking, barber and reporting. The suite checks document width, Tab focus, IT/EN navigation, OTP, booking visibility after role switches, cancellation, stale time recovery, direct entry, failed slot fetch and retry, empty search, schedule, exception, service, past outcome, shop settings and invite acceptance. The conflict test sends an extra real request just before the UI submits, then checks that the taken time is excluded and another time succeeds. OTP and invitation contents are excluded from screenshots. Other browser engines and assistive technologies were not tested.

A separate reviewer used a second disposable PostgreSQL cluster. On `96f1e7c` the reviewer verified the two-customer race, one matching appointment across three roles, 50 concurrent isolated reads, reset scope and the cancellation threshold down to one millisecond. They reproduced simultaneous active OTPs, inactive barber role access, reserved shop slugs and invalid report filters. A second review on `29ceed5` confirmed the fixes and passed all seven integration cases then present. The additional ordinary-mode test now checks the inactive staff login issue raised in that review, independent of protected route authorization.

## Release status

Local showcase verified. Container execution and remote Linux CI remain outstanding. The private destination was created empty on request. No source was pushed. There is no verified public site.
