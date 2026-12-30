# Decision records

## ADR 01 · Keep the booking invariant in PostgreSQL

**Accepted.** In a synthetic v1 database two clients began transactions and both completed the old overlap query before either inserted. Both saw zero rows to lock. Both committed. The executable reproduction remains in [the upgrade test](../backend/integration/upgrade.test.mjs).

Migration 014 installs `btree_gist` in public, checks positive intervals, disallows null statuses and excludes overlapping half-open `tstzrange` values for the same barber whenever status differs from cancelled. Adjacent appointments and different barbers are independent. Confirmed, completed and no-show rows preserve occupancy. SQLSTATE 23P01 becomes HTTP 409 with `SLOT_TAKEN`.

Application locks alone require every writer to cooperate. The service also locks the barber and reads the shop, customer and service under the booking transaction. Schedule and exception writes lock the same barber, including when there was no previous exception. This trades parallel writes for one barber for a stable availability decision. The database guard remains effective for direct inserts.

A duplicate request can receive a conflict after a successful first commit. A retry never triggers a second confirmation for the occupied interval. No general idempotency ledger exists. The browser prevents repeated submits and retains the verified customer when offering another start. Notifications occur after commit and a delivery failure leaves the booking intact.

Customer cancellation requires a confirmed booking and at least 12 elapsed hours until its start, inclusive. Staff may mark a confirmed visit completed or no-show only after its end. These transitions lock and recheck the row. All three final states are terminal.

## ADR 02 · Distinguish wall time from instants

**Accepted.** A weekly shift uses weekday 0 for Sunday and local HH:mm. The exception for a date wins, including explicit opening on a normally closed day. One same-day shift per barber is supported. A closure has no times. An opening has both times in ascending order. The grid advances by service duration from the opening. New shifts do not rewrite previously accepted appointments.

Shop dates use the IANA zone from the shop. The API accepts offset-bearing instants and emits UTC ISO strings. Each local day begins at its own midnight and ends at the next local midnight, even for 23- and 25-hour days. The browser formats the instant using the shop zone. Slot generation skips repeated or missing local starts. Service duration is elapsed time. An ambiguous closing uses its earlier occurrence. A nonexistent closing ends at the transition. Availability checks interval overlap, including appointments spanning midnight. Reports and calendars attribute an appointment to its local start date. Reminders use a rolling 55–65 minute lead window and display the shop-local date and time.

## ADR 03 · Isolate visitors by schema

**Accepted for a small demo.** A shared fixture leaks edits between visitors. Duplicating the database server per browser is expensive. Instead each visit owns a PostgreSQL schema, generated from the same SQL as the app and populated in one transaction. Schema creation is heavier than a shared tenant column but keeps existing queries and constraints isolated.

`DEMO_MODE=true` requires a database named `barbit_demo` or that prefix with lowercase alphanumeric underscore-separated suffixes. The server verifies the database name on connection checkout. The visitor holds an opaque random session ID in session storage. The schema name contains a digest and deadline. Requests use `X-Demo-Session` and an audience-bound JWT for protected operations. The header grants access to the demo role switcher and inbox. Treat it as sensitive. The server sets search_path on every checkout without public as a fallback. SQL migrations use a separate administrative connection.

Switching roles issues another role token, retains the shop, clears browser caches and retains the selected date. Reset replaces only the current visitor schema. The old ID stops resolving. Access expires after 45 minutes. Each API process removes up to four expired schemas every minute without overlapping cleanup runs. A transaction advisory lock serializes provisioning and reset across replicas. Admission counts all visitor schemas including expired ones until removed. Each process admits at most three provisioning requests including waiters, leaving pool capacity for browsing. Excess requests return 503 DEMO_BUSY with Retry-After 60. Per observed client IP, the API allows 20 creates, six resets and 60 switches per minute in separate buckets. Clients behind the same reverse proxy share those limits. Role switches reuse the schema and only select identities in the requested shop. Owner-operated chairs remain accessible through Owner. Tokens issued before a role switch remain valid for that visitor until expiry or reset. This is intentional since the visitor can select all roles.

OTP codes last ten minutes. A transaction-scoped lock serializes sends per phone and shop, including the first one. A conditional update consumes a code once. Demo inbox writes share the issuance transaction. Password registration and login are unavailable in demo. The ordinary app has no demo handlers. Live transport requires explicit opt-in and is blocked by demo context and test guards. The demo never starts the reminder worker.

## ADR 04 · Freeze service terms

**Accepted.** Migration 015 snapshots the service label and numeric price on insert. Older records inherit the catalog value at upgrade time. Historical prices before that point are unknowable. Null prices contribute no amount and still count as appointments. Service deactivation preserves history. Hard deletion rejects any referenced service.

One SQL snapshot supplies all aggregates for an inclusive local date range and optional barber UUIDs. Completed value is revenue. Confirmed value is the outstanding estimate, including elapsed appointments awaiting an outcome. No-shows and cancellations contribute neither. The no-show rate divides no-shows by completed visits plus no-shows. Volume counts all non-cancelled appointments. Average volume includes selected active staff and selected inactive staff with visits. The optional adjusted forecast applies the observed rate for the selected period. Displayed amounts are estimates in EUR, with no payment processing.
