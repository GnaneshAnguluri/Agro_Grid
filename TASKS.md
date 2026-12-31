# Build guide implementation record

| Phase | What can be demonstrated | Evidence and remaining scope |
| --- | --- | --- |
| A Foundation | React, TypeScript, Vite, FastAPI, SQLAlchemy, seeded Argon2 accounts, server sessions, CSRF tokens, IndexedDB drafts | api/tests/test_api.py checks save, sign-out and ownership. One seeded organisation and one active trip per organisation. Local verification used SQLite. The PostGIS migration and CI service require a separate run. |
| B Planning | Exact three-farmer order search, offer windows, grade, capacities, buyer confirmation, freight and alternative groups | api/tests/test_planner.py checks market totals, closures, inclusive cutoff, overload, expiry and rounding. No real road extract or radius queries. |
| C Trip | Reapproval, expiring proposal, pickup, partial acceptance, linked adjustment, closure after loading, receipt | api/tests/test_incident.py and test_api.py. web/e2e/morning.spec.ts signs in through five account sessions. Verified stops determine manual reroutes. Quote validity follows buyer cutoff. |
| D Operations | Five role workspaces, elementary buyer intake, one chamber, simulated manual readings, GPS sample validation, WebSocket revisions and polling, separate five-farm OR-Tools assignment and split quote comparison | test_api.py and test_fleet.py. No multi-trip schedule, automated transfers, geospatial neighbourhood search, routing across a district, separate notification worker, or multi-chamber sensor gateway. Storage is a single tomato chamber with day intervals. |
| E Intelligence | Saved what-if snapshots, quality sensitivity, CSV validation and offline next-observation price experiment | test_ml.py uses synthetic rows only. No approved model, field accuracy result, external data, demand or quality training labels. Price experiment uses a random forest and one chronological validation and test split. Larger experiments, drift checks and automatic promotion are pending. |
| F Release | Reproducible install instructions, Dockerfile, PostGIS Compose, CI definition, smoke test, health and readiness routes | External CI run, PostgreSQL lock tests, staging, HTTPS, backup recovery on PostGIS and supervised pilot remain unverified. |

## Pilot boundaries

The current schema uses optimistic versions on a per-organisation trip snapshot, append-only event snapshots and separate accounts, sessions, latest positions and scenarios. It does not implement the full normalized operations schema from pages 8 and 17. Demo credentials are public. Do not expose this instance to real users. Complete durable resource reservations, enrolment, translations, access and retention review, driver consent, mobile offline failure drills and field testing before pilot use.
