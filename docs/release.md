# Release and rollback runbook

**Planning only.** The proposed hostname `barbit.fcoreyes.com` is unverified. No DNS, deployment, remote branch, tag or workflow run is implied.

## Before publishing

1. Approve a release commit, repository visibility and publication separately. Review the [verification record](verification.md). Run the workflow against that exact revision. On a working Docker host, also run `docker compose -p barbitv2check up --build --wait`, exercise all roles through the web proxy and tear down that disposable project. The local Compose file uses trust authentication and volatile storage. Keep it local.
2. Build the web bundle with `VITE_DEMO_MODE=true` and a same-origin API path. Build the API with Node 22, including `dist/db/migrations/*.sql`. Serve static assets with SPA fallback, proxy the API path with the prefix removed, disable request body and token logging, require HTTPS and validate the frontend origin. The local proxy disables access logs to avoid recording invitation URLs.
3. Provision a separate disposable PostgreSQL 17 database with authenticated private networking. Restrict its role to that database. Install `btree_gist` in public ahead of time or allow the migration role to install this trusted extension. The demo API needs schema creation privileges. It must have no access to production data. Never use the v1 slug-based seed.
4. Configure `DATABASE_URL`, `DEMO_MODE=true`, `NOTIFICATION_TRANSPORT=fake`, an independent random `JWT_SECRET`, `FRONTEND_URL`, `HOST` and `PORT` in the runtime environment. Omit provider secrets. The packaged local demo generates a new JWT secret on each boot. For a managed release use a secret store and start the compiled API directly. Keep reminders disabled in demo. Restrict egress, set edge request limits for session creation and OTP, and cap DB storage, connection count and visitor load. The app has an in-memory per-IP and route limit. Multiple instances do not share counters. Behind a proxy it can count the proxy address.
5. Apply `node dist/db/migrate.js` from the backend runtime, then `node dist/index.js`. Check `GET /health` and create two fresh synthetic sessions. Test role switching, a booking race, cancellation, isolated reset, inbox and report totals. Confirm that no provider requests leave the environment. Only after explicit authorization connect the hostname, issue TLS and verify DNS, certificate, HTTP status, deep links, mobile flow and application logs before advertising availability.

## Upgrade checks

For compatibility testing use a throwaway v1 database with synthetic records. Do not copy real data or run cleanup on an existing shop. Audit invalid intervals, missing statuses, null barber references and historical overlap before applying 014.

```sql
SELECT id FROM appointments
WHERE status IS NULL OR barber_id IS NULL OR end_time <= start_time;

SELECT a.id, b.id
FROM appointments a JOIN appointments b
  ON a.barber_id = b.barber_id AND a.id < b.id
WHERE a.status <> 'cancelled' AND b.status <> 'cancelled'
  AND a.start_time < b.end_time AND b.start_time < a.end_time;
```

The migration takes a table lock and builds an exclusion index. Conflicting rows fail the transaction. Preserve them for review and resolve legitimate conflicts through an authorized workflow before retrying. Migration 015 backfills only the last known price. Legacy unscoped OTPs cannot authenticate after 016. Ask for a new code. Migration bookkeeping and each SQL file commit together.

## Rollback

Keep the previous application images, configuration and compatible isolated DB available until acceptance. Stop new sessions and drain requests. Route the web and API together back to the previous verified pair, with its own database. For this disposable demo, rebuilding an empty compatible database is acceptable with explicit notice that sessions will expire. Do not point v1 at a migrated database or drop the exclusion constraint to make a release pass. Repeat the two-session smoke test, verify provider isolation, restore traffic only after success, and keep failed-release diagnostics free of session IDs, OTPs, JWTs and contact details.
