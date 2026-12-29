# Local verification record

Windows x64, 28–29 December 2026. The initial local check used `5f216a8`. See the [Docker Compose recheck](#docker-compose-recheck) for `35dc0ed` and the later working copy.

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

## Docker Compose recheck

On 29 December 2026, Docker Engine 29.10.2 and Compose 5.8.1 ran on WSL 2 with the Windows hypervisor active. The earlier HTTP 500 was resolved. Both runs used a disposable Compose project, loopback port 54386 and simulated notifications. PostgreSQL 17.12, Fastify and Nginx passed their health checks. The runtime contained all 16 SQL files and applied them to a fresh database with `btree_gist` 1.7.

| Source tested | Result |
|---|---|
| Working copy based on `35dc0ed`, including local UI and test changes | Both builds and type checks passed. Frontend lint passed. Linux test containers passed 368 backend, 36 frontend and 8 PostgreSQL integration tests. Chromium passed 8/8 browser tests through Nginx. |
| Tracked files only, exported from `35dc0ed` | After tearing down the first stack, Compose rebuilt and started all services. The new database had 16 migrations and zero visitor schemas before testing. All 6 browser tests in that commit passed through Nginx. |

To repeat the browser check from PowerShell, use a unique project name and an unused port. Install Playwright's browser with `npx playwright install chromium` from the frontend directory if needed.

```powershell
$env:BARBIT_PORT = '54386'
$env:WEB_URL = "http://127.0.0.1:$env:BARBIT_PORT"
docker compose -p barbitv2check up --build --wait --wait-timeout 120
npm ci --prefix frontend
npm run e2e --prefix frontend
docker compose -p barbitv2check down
```

## Release status

Local showcase and Docker Compose verified. Remote CI and public hosting were not verified in these checks.
