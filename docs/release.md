# API, training and release checks

## API

Start the application using the root instructions. Open [interactive OpenAPI](http://127.0.0.1:8000/docs). GET /api/v1/health reports liveness and demo mode. GET /api/v1/ready reads the trip table.

POST /api/v1/login with X-Agro set to web and JSON containing username and password. Keep the session cookie. GET /api/v1/state returns the authorised snapshot, revision, version and csrf. Send the token as X-CSRF on writes. Requests use a unique request_id. Retry a lost response with the original body and ID. On HTTP 409 reload the snapshot before deciding. The API accepts integer grams and paise. Ready and cutoff minute fields count from midnight IST on the fixture day.

Example POST /api/v1/plans on the initial snapshot

~~~json
{"lot_ids":["L1","L2","L3"],"vehicle_id":"T1","depart_at":"2027-01-10T07:00:00+05:30","request_id":"example-001","version":0,"revision":1}
~~~

The result includes market_id, net_paise, load_g, shares, arrival and alternatives. POST /api/v1/plans/TR1/replan with edge XC, current version, revision and fresh request ID to toggle that road. POST /api/v1/plans/TR1/decisions as a participating farmer with decision Accept or Decline. A farmer can GET /api/v1/receipts/{ref} for their current receipt. See [executable examples](../api/tests/test_api.py) for payloads and error cases. Recreate client definitions with the API running via npx openapi-typescript http://127.0.0.1:8000/openapi.json -o src/schema.d.ts from web.

## Price experiment

Place licensed UTF-8 observations in the ignored imports/prices.csv path. The exact header is

~~~csv
date,state,district,market_id,crop,variety,grade,price_unit,min_price,modal_price,max_price,available_at,source
~~~

Use ISO dates and an offset-aware publication time on that reporting day. Supported units are INR/kg and INR/quintal. Each series should have one observation per date. Duplicate or malformed rows are reported. All input must be trusted. Run from an activated environment.

~~~sh
python -m ml.prepare --target price
python -m ml.train --target price
python -m ml.evaluate --target price
~~~

The ignored artifacts folder contains a raw snapshot, checksum, accepted counts, exclusions, date coverage, prepared features, a candidate model and a test report. Targets refer to the next observed trading date. Training and validation labels may not cross calendar boundaries. A validation window chooses between last price and trailing median. Test metrics are MAE in INR/kg and interval coverage. This experiment has no deployment path. Forecasts stay unavailable in the planner. Buyer commitments remain separate.

## Isolated verification

Run python -m pytest api/tests after installing Python dependencies. For Playwright use a second server with APP_ENV=demo, DATABASE_URL=sqlite:///e2e.sqlite and PUBLIC_ORIGIN=http://127.0.0.1:8011. Build the client first. Seed that database, then start python -m uvicorn api.app.main:app --port 8011. Run npm test --prefix web in a separate terminal. Windows uses installed Chrome. On Linux run npx playwright install --with-deps chromium from web first. Never aim this test at a pilot server.

## Release checklist

1. Install dependencies from pinned manifests, build the web client and run checks. The CI workflow is configured for a disposable PostGIS service and fresh migration.
2. Use separate databases for demo, staging and pilot. APP_ENV outside demo disables the fixture and public demo accounts. Supply PUBLIC_ORIGIN matching the HTTPS origin. Provision restricted accounts and memberships separately before any field trial. Never copy demo sessions into another environment.
3. Back up PostgreSQL with pg_dump -Fc into encrypted storage outside the web root. Restore with pg_restore --exit-on-error into a newly created isolated database with PostGIS available. Check migration revision, counts, last event per organisation, accepted plus lost and returned grams, and summed net amounts against the source. Verify private receipt isolation. Keep the backup until reconciliation is signed off.
4. Run migrations once as the release job, start the API behind an HTTPS reverse proxy that supports WebSocket upgrades for /api/v1/events and keep database ports private. Check /api/v1/ready, logins, dispatch, receipt and reconnect. Disable writes and restore the previous compatible application revision if results diverge.
5. This checklist describes future operational verification. No public staging server or pilot was provisioned.
