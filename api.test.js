import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./server.js";
import { once } from "node:events";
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
