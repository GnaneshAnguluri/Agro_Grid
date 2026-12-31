# AgroGrid

Plan a shared tomato delivery for three small farms in Uttar Pradesh. Compare actual take-home estimates, see which roads affect arrival and ask each farmer to approve the current proposal. All locations, quotes, capacities and events are simulated.

## Run locally

Use Node.js 24.18 or newer. No package installation, keys, container or internet connection is needed to run the server.

~~~sh
npm test
npm start
~~~

Open [AgroGrid](http://127.0.0.1:4173/). Keep the terminal open. SQLite stores snapshots in the ignored demo.sqlite file. Use Activity → Reset simulation to start a new morning. Reset creates a fresh snapshot and retains history. Run only one server per database.

## Three-minute walkthrough

1. Start in Trip planner. The 07:00 departure carries 1,000 kg in a 1,200 kg truck. Solo transport leaves ₹17,600. Review the map, select a market to preview its route and open comparison details. The proposal always uses the highest-ranked eligible market.
2. Mandi C leaves ₹20,500. B offers ₹1,000 more gross but adds ₹1,300 in freight. Against solo, C saves ₹900 on freight and adds ₹2,000 in crop value.
3. Send C for approval. Review Asha's ₹300 share and ₹4,100 estimate. Accept, return to Coordinator and close X–C under Road status. C now arrives at 09:45, 15 minutes late. B wins at ₹20,200. Asha must review ₹4,040 and accept again. Closing X–B as well leaves A at ₹18,800.
4. Use the top-right role menu to accept as each farmer. Confirm availability as Driver and dispatch as Coordinator. As Driver, confirm each weight and delivery. As Coordinator, record a simulated sale slip. Return to each farmer to compare actual and estimated proceeds. Download JSON and paste it into Verify receipt to compare against the latest record.
5. Try 999 kg capacity under Trip settings, an expired offer as Market, a driver road report, or a cold storage reservation. Separate tabs share state with four-second polling. Save harvest drafts locally after opening a farmer profile. Reconnect before submitting. Pending road reports need a manual retry.

## Implementation

- [Planner](planner.js) enumerates pickup permutations, runs Dijkstra on the open links, waits for harvest readiness and market opening, and includes five minutes per pickup. Eligible plans rank by net, arrival margin, driving time and market ID. Closing time is inclusive.
- The API accepts kg with up to three decimals and INR/kg with up to two. Allocation uses integer grams and paise, with largest remainders awarded first and farmer IDs breaking ties. Gross amounts round per lot. Final costs include deductions distributed by loaded weight.
- [Workflow](workflow.js) checks permissions within each simulated role, records approvals and pauses dispatch on conflicting conditions. The [server](server.js) serializes writes in a single process. GET /api/v1 with X-Demo-Role set to Coordinator returns a snapshot. POST to the same path with a JSON object containing type, rev and a unique request string. Stale revisions return HTTP 409. See [API tests](api.test.js) and the [receipt schema](public/receipt.schema.json).
- [Interface](public/app.js) uses browser modules, local storage for drafts and a service worker for shell caching. The [schematic map](public/map.js) uses original SVG artwork. Travel minutes come from the fixture, independent of drawing scale.

## Scope and credits

The user-supplied AgroGrid.docx provides the fictional scenario and acceptance figures. Runtime components are [Node.js](https://nodejs.org/), its built-in HTTP, SQLite and test modules, [SQLite](https://sqlite.org/) and standard browser APIs. [Prettier](https://prettier.io/) 3.6.2 formatted source during development. No external map tiles, live services, third-party application templates or runtime packages are used.

This single-trip hackathon simulation uses a fixed 06:45 IST planning clock and selectable demo roles. Anyone with local access can switch roles. Use fictional data only. Receipt comparison is against the current server snapshot and requires the original field order. Cold storage is a separate capacity ledger. After dispatch, restore the approved route and resolve weight discrepancies before continuing. Live GPS, authentic buyer and vehicle integrations, secure accounts, multi-trip reservations, in-transit destination changes and a full Hindi translation remain outside this prototype.
