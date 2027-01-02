# AgroGrid

A farmer producer organisation in Lucknow coordinates a shared truck, compares net proceeds, responds to road reports and reconciles a tomato sale. This is an interactive simulation with fictional accounts. No payments or real reservations are made.

## Local quick start

Use Python 3.12 and Node 24. From the repository root in PowerShell run

~~~powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r api/requirements.txt
npm ci --prefix web
npm run build
npm test
npm start
~~~

On Linux or macOS replace .venv/Scripts/python with .venv/bin/python. The start command applies Alembic, seeds the morning idempotently and starts FastAPI with the built React client on [127.0.0.1:8000](http://127.0.0.1:8000). The default local demo uses morning.sqlite. For development use npm run dev --prefix web in another terminal. Build again after editing the client.

The older Node implementation remains available via npm run legacy on port 4173. It uses a separate demo.sqlite database. Its role switcher has no login protection. Keep both versions on loopback and use only fictional records.

## PostgreSQL with PostGIS

Copy .env.example to .env, choose a private URL-safe password and put the same password in POSTGRES_PASSWORD and DATABASE_URL. Only use a new database dedicated to the simulation. Keep .env out of version control. With Docker available, run

~~~sh
docker compose --env-file .env -f infra/compose.yaml up -d --wait db
python -m alembic upgrade head
python -m api.app.seed --scenario morning
python -m uvicorn api.app.main:app
~~~

These Python commands assume an activated environment. The migration creates PostGIS and a spatial index on the latest position when using PostgreSQL. A migration role must have extension creation privileges. The API uses the configured URL. Use a restricted runtime role before any deployment. The multi-stage build is docker build -f infra/Dockerfile -t agrogrid:demo . from the root. See [release checks](docs/release.md) for verification limits.

## Demonstration

The sign-in form selects a fictional account and fills its demo password, Morning- followed by the exact username. Example: Morning-Asha. Use the account selector in the header to switch roles during the demo. For simultaneous testing use separate browser profiles because tabs share a session. Signing out clears local drafts.

1. **Coordinator** opens Trip planner. The 1,000 kg load uses 83% of T1. Review C at ₹20,500 against B at ₹20,200 and A at ₹18,800. C improves on solo by ₹2,900. Trip settings lists feasible subsets and their gains. Select a market card to preview the itinerary. The submit button always names the highest ranked eligible market.
2. Send C for approval. **Asha** sees ₹4,100 after ₹300 freight. Accept. As Coordinator open Road status and close X–C. The detour to C now arrives 15 minutes late. The winning market changes to B and earlier approvals expire.
3. **Asha**, **Imran** and **Meera** review the replacement. Asha sees ₹60 less. Accept with each account. The **Driver** confirms. Coordinator dispatches. Driver confirms each pickup, then enters a handover reference. Sharing browser location is optional. Use simulated coordinates only in this demo.
4. **Market** can edit offers before dispatch and record received weight after handover. Coordinator closes the sale using the slip, actual rate, accepted weights, losses and charges. Each farmer can verify their current receipt, download JSON or dispute the result. A correction links to the prior amount.
5. Under Activity choose Reset simulation. To demonstrate storage exclude a lot in Trip settings, then reserve it in Cold storage. **Storage** records intake, readings, incidents and release. To try a loss or fleet scenario open Scenarios. Experiments cannot dispatch a truck.

A demo proposal has a 15-minute wall-clock hold. A coordinator must renew expired terms and collect fresh approvals. Trip departures, deadlines and readiness use the fictional day of 10 January 2027 IST. Road travel times are illustrative even in street-map mode. Receipts are estimates and settlement records, never proof of payment.

## Alternative demo path

In a draft, open **Auto-pool** to compare the best eligible group for each available simulated truck. The planner ranks groups by combined gain over solo transport. Check the included farmers and individual returns before submitting. Applying a recommendation only changes the draft. The demo handles one active shipment at a time.

After closing the route to C, switch to Asha before approving the replacement plan. Choose **Reserve cold storage** to review the one-day S1 fee and confirm the reservation. This removes her lot from the shipment and clears prior approvals. Switch back to Coordinator to see the remaining 800 kg and verify the reservation in Cold storage. Future sale prices are unknown, so storage cannot guarantee a better return.

## Rerouting and farmer choice

Open **Review terms** as a participating farmer. Each destination shows personal proceeds, the freight share and arrival time, or a reason it cannot be used. A lower estimate than the previous proposal, last accepted amount or solo baseline requires explicit acknowledgement of the new amount and destination. The server records this decision on the versioned receipt. This protects informed choice, not the eventual sale price.

- **Accept** agrees to this version only. For example, Asha must review ₹4,040 after a ₹60 reduction if road X–C closes.
- **Request** asks the coordinator to review another eligible mandi. This pauses dispatch. The coordinator sends a new version for the requested destination or the current destination. Every participating farmer and the driver must confirm it. A request never counts as approval.
- **Decline** leaves the harvest intact. Before departure the coordinator must review the draft. In transit the shipment stays paused with its collected lots.

For example, if B is proposed but A is requested, the coordinator can send A for review even though B leads the ranking. Each farmer sees their own new estimate. No farmer can redirect the entire truck by themselves.

## Validation and design

- [Milestones and gaps](TASKS.md) · [API and release guide](docs/release.md) · [Receipt schema](web/public/receipt.schema.json)
- [Morning fixture](data/morning.json) · [NetworkX planner](api/app/planner.py) · [Workflow](api/app/workflow.py) · [OR-Tools experiment](api/app/fleet.py) · [React workspaces](web/src/main.tsx)
- The planner enumerates pickup orders, waits for readiness, adds five minutes per pickup and includes the buyer cutoff. It ranks by proceeds, margin, driving time and ID. Freight uses integer grams, paise and largest remainders with stable lot-ID ties. Production costs are excluded.
- npm test runs the Python suite. npm run test:legacy exercises the original Node implementation. Playwright requires a disposable server. Its test resets the selected demo, so never point TEST_ORIGIN at a shared instance.

## Sources and components

The supplied AgroGrid.docx and AgroGrid_Build_Guide.docx provide the fictional fixtures, calculations and scope. Existing location labels, SVG rendering and Hindi strings come from the team's earlier branch. [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) supply optional [standard tiles](https://operations.osmfoundation.org/policies/tiles/). The app shell cache excludes external tiles.

Web dependencies include [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vite.dev/), [React Router](https://reactrouter.com/), [TanStack Query](https://tanstack.com/query), [Leaflet](https://leafletjs.com/), [idb](https://github.com/jakearchibald/idb), [Lucide](https://lucide.dev/), [OpenAPI TypeScript](https://openapi-ts.dev/), [Playwright](https://playwright.dev/) and [Prettier](https://prettier.io/). See [web lockfile](web/package-lock.json) for versions.

Server and analysis use [Python](https://python.org/), [FastAPI](https://fastapi.tiangolo.com/), [Uvicorn](https://www.uvicorn.org/), [Pydantic](https://docs.pydantic.dev/), [SQLAlchemy](https://sqlalchemy.org/), [Alembic](https://alembic.sqlalchemy.org/), [Psycopg](https://www.psycopg.org/), [PostgreSQL](https://www.postgresql.org/), [PostGIS](https://postgis.net/), [SQLite](https://sqlite.org/), [argon2-cffi](https://argon2-cffi.readthedocs.io/), [NetworkX](https://networkx.org/), [OR-Tools](https://developers.google.com/optimization), [scikit-learn](https://scikit-learn.org/), [pytest](https://pytest.org/), [HTTPX](https://www.python-httpx.org/) and [Ruff](https://docs.astral.sh/ruff/). See [Python pins](api/requirements.txt). The legacy app uses [Node.js](https://nodejs.org/).
