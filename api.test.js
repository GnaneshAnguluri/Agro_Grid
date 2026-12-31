import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./server.js";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
test("HTTP revision conflicts, request replay and double dispatch", async (t) => {
  const app = createApp(":memory:").listen(0, "127.0.0.1");
  await once(app, "listening");
  t.after(() => app.close());
  const url = "http://127.0.0.1:" + app.address().port + "/api/v1";
  const admin = "Coordinator";
  async function request(role, type, rev, extra = {}, expected = 200) {
    const res = await fetch(url, {
      method: type ? "POST" : "GET",
      headers: { "X-Demo-Role": role },
      body:
        type &&
        JSON.stringify({ type, rev, request: crypto.randomUUID(), ...extra }),
    });
    const data = await res.json();
    assert.equal(res.status, expected, JSON.stringify(data));
    return data;
  }
  for (let i = 0; i < 2; i++) {
    let state = await request(admin);
    const start = state.rev,
      id = crypto.randomUUID();
    state = await request(admin, "Propose", start, { request: id });
    assert.equal(
      (await request(admin, "Propose", start, { request: id })).rev,
      state.rev,
    );
    const stale = state.rev;
    state = await request(admin, "Road", stale, { edge: "XC" });
    await request("Asha", "Accept", stale, {}, 409);
    for (const name of ["Asha", "Imran", "Meera"])
      state = await request(name, "Accept", state.rev);
    state = await request("Driver", "Confirm", state.rev);
    assert.equal(state.stage, "Ready");
    const ready = state.rev;
    state = await request(admin, "Dispatch", ready);
    await request(admin, "Dispatch", ready, {}, 409);
    for (const kg of [200, 300, 500])
      state = await request("Driver", "Pickup", state.rev, { kg });
    state = await request("Driver", "Deliver", state.rev);
    state = await request(admin, "Settle", state.rev, {
      slip: "Demo",
      Asha: 200,
      Imran: 300,
      Meera: 500,
      freight: 2800,
      price: 23,
      deductions: 0,
    });
    assert.equal((await request("Asha")).receipt.actual, 404000);
    await request(admin, "Reset", state.rev);
  }
});
test("API validation, idempotency enforcement, methods, CWD independence & UTF-8", async (t) => {
  const origCwd = process.cwd();
  const tmp = mkdtempSync(join(tmpdir(), "agro-cwd-"));
  process.chdir(tmp);
  const app = createApp(":memory:").listen(0, "127.0.0.1");
  await once(app, "listening");
  process.chdir(origCwd);
  t.after(() => {
    app.close();
    rmSync(tmp, { recursive: true, force: true });
  });
  const base = "http://127.0.0.1:" + app.address().port;
  const api = base + "/api/v1";
  const indexRes = await fetch(base + "/");
  assert.equal(indexRes.status, 200);
  const i18nRes = await fetch(base + "/i18n.js");
  assert.equal(i18nRes.status, 200);
  assert.match(i18nRes.headers.get("content-type"), /text\/javascript/);
  const putRes = await fetch(api, { method: "PUT", headers: { "X-Demo-Role": "Coordinator" } });
  assert.equal(putRes.status, 405);
  const badJson = await fetch(api, { method: "POST", headers: { "X-Demo-Role": "Coordinator" }, body: "{bad" });
  assert.equal(badJson.status, 400);
  const arrBody = await fetch(api, { method: "POST", headers: { "X-Demo-Role": "Coordinator" }, body: "[]" });
  assert.equal(arrBody.status, 400);
  const tooBig = await fetch(api, { method: "POST", headers: { "X-Demo-Role": "Coordinator" }, body: "x".repeat(10001) });
  assert.equal(tooBig.status, 413);
  const noRole = await fetch(api);
  assert.equal(noRole.status, 400);
  const init = await (await fetch(api, { headers: { "X-Demo-Role": "Coordinator" } })).json();
  const seedIdRes = await fetch(api, {
    method: "POST",
    headers: { "X-Demo-Role": "Coordinator" },
    body: JSON.stringify({ type: "Propose", rev: init.rev, request: "seed" }),
  });
  assert.equal(seedIdRes.status, 200);
  const seedIdState = await seedIdRes.json();
  assert.equal(seedIdState.stage, "Awaiting approval");
  const mismatchRole = await fetch(api, {
    method: "POST",
    headers: { "X-Demo-Role": "Driver" },
    body: JSON.stringify({ type: "Propose", rev: init.rev, request: "seed" }),
  });
  assert.equal(mismatchRole.status, 409);
  const mismatchAction = await fetch(api, {
    method: "POST",
    headers: { "X-Demo-Role": "Coordinator" },
    body: JSON.stringify({ type: "Road", edge: "XC", rev: init.rev, request: "seed" }),
  });
  assert.equal(mismatchAction.status, 409);
  const utf8Landmark = "पानी की टंकी · Sector 4";
  const hRes = await fetch(api, {
    method: "POST",
    headers: { "X-Demo-Role": "Asha" },
    body: JSON.stringify({
      type: "Harvest",
      rev: seedIdState.rev,
      request: "utf8-1",
      kg: 200,
      grade: "A",
      ready: 420,
      node: "P1",
      landmark: utf8Landmark,
    }),
  });
  assert.equal(hRes.status, 200);
  assert.equal((await hRes.json()).lot.landmark, utf8Landmark);
});
test("multi-process SQLite concurrency prevents lost updates", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "agro-mp-"));
  const dbFile = join(dir, "shared.sqlite");
  const serverUrl = pathToFileURL(join(process.cwd(), "server.js")).href;
  const workerScript = `
import { createApp } from ${JSON.stringify(serverUrl)};
import { once } from "node:events";
const app = createApp(${JSON.stringify(dbFile)}).listen(0, "127.0.0.1");
await once(app, "listening");
process.send(app.address().port);
process.on("message", (msg) => { if (msg === "close") app.close(() => process.exit(0)); });
`;
  const p1 = spawn(process.execPath, ["--input-type=module", "-e", workerScript], { stdio: ["inherit", "inherit", "pipe", "ipc"] });
  const p2 = spawn(process.execPath, ["--input-type=module", "-e", workerScript], { stdio: ["inherit", "inherit", "pipe", "ipc"] });
  const waitPort = (p) => new Promise((resolve, reject) => {
    p.once("message", resolve);
    p.once("exit", (code) => reject(new Error("Exited " + code)));
  });
  t.after(async () => {
    try { if (p1.connected) p1.send("close"); } catch {}
    try { if (p2.connected) p2.send("close"); } catch {}
    await new Promise((r) => setTimeout(r, 300));
    try { rmSync(dir, { recursive: true, force: true }); } catch {}
  });
  const [port1, port2] = await Promise.all([waitPort(p1), waitPort(p2)]);
  const u1 = `http://127.0.0.1:${port1}/api/v1`;
  const u2 = `http://127.0.0.1:${port2}/api/v1`;
  for (let i = 0; i < 8; i++) {
    const cur = await (await fetch(u1, { headers: { "X-Demo-Role": "Coordinator" } })).json();
    const [rA, rB] = await Promise.all([
      fetch(u1, { method: "POST", headers: { "X-Demo-Role": "Coordinator" }, body: JSON.stringify({ type: "Road", edge: "XC", rev: cur.rev, request: "mpA-" + i }) }),
      fetch(u2, { method: "POST", headers: { "X-Demo-Role": "Coordinator" }, body: JSON.stringify({ type: "Road", edge: "XB", rev: cur.rev, request: "mpB-" + i }) }),
    ]);
    const statuses = [rA.status, rB.status].sort();
    assert.deepEqual(statuses, [200, 409]);
  }
});
