import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { seed, compare } from "./planner.js";
import { act, view } from "./workflow.js";
test("reapproval, isolation and delivery", () => {
  const s = seed(),
    admin = "Coordinator",
    driver = "Driver";
  const run = (user, type, params) => act(s, user, { type, ...params });
  run(admin, "Propose");
  run("Asha", "Accept");
  assert.equal(view(s, "Imran").receipt, undefined);
  run(admin, "Road", { edge: "XC" });
  assert.equal(s.version, 2);
  assert.deepEqual(s.decisions, {});
  assert.throws(() => run(admin, "Dispatch"));
  for (const l of s.lots) run(l.name, "Accept");
  run(driver, "Confirm");
  run(admin, "Dispatch");
  assert.throws(() => run(admin, "Dispatch"));
  for (const l of s.lots) run(driver, "Pickup", { kg: l.kg });
  run(driver, "Deliver");
  run(admin, "Settle", {
    price: 23,
    freight: 2800,
    deductions: 0,
    slip: "UP-101",
    Asha: 200,
    Imran: 300,
    Meera: 500,
  });
  assert.equal(s.receipts.Asha.actual, 404000);
});
test("decimal settle precision matches planner and conforms to receipt schema", () => {
  const schema = JSON.parse(readFileSync(new URL("./public/receipt.schema.json", import.meta.url), "utf8"));
  for (const [kg, price] of [
    [0.005, 29],
    [0.01, 14.5],
    [0.015, 11],
  ]) {
    const s = seed();
    act(s, "Coordinator", {
      type: "Settings",
      depart: 420,
      capacity: 1200,
      available: true,
      names: ["Asha"],
      A: 0,
      B: 0,
      C: 0,
    });
    act(s, "Asha", {
      type: "Harvest",
      kg,
      grade: "A",
      ready: 420,
      node: "P1",
      landmark: "Water tower",
    });
    for (const id of ["A", "B", "C"]) {
      act(s, "Market", {
        type: "Market",
        id,
        price: id === "C" ? price : 0.01,
        capacity: 1500,
        grade: "A",
        open: 420,
        cut: 570,
        verified: true,
      });
    }
    act(s, "Coordinator", { type: "Propose" });
    const est = compare(s)[0].shares.Asha.net;
    act(s, "Asha", { type: "Accept" });
    act(s, "Driver", { type: "Confirm" });
    act(s, "Coordinator", { type: "Dispatch" });
    act(s, "Driver", { type: "Pickup", kg });
    act(s, "Driver", { type: "Deliver" });
    act(s, "Coordinator", {
      type: "Settle",
      slip: "SLIP-1",
      Asha: kg,
      price,
      freight: 0,
      deductions: 0,
    });
    const r = s.receipts.Asha;
    assert.equal(r.actual, est);
    for (const reqKey of schema.required) {
      assert.notEqual(r[reqKey], undefined, "missing " + reqKey);
    }
    assert.match(r.ref, /^[0-9a-f-]{36}$/i);
    assert.ok(Number.isInteger(r.net) && Number.isInteger(r.fee) && Number.isInteger(r.solo) && Number.isInteger(r.actual));
  }
});
test("authorization, validation atomicity, decline reset, weight mismatch and partial rejection", () => {
  const s = seed();
  assert.throws(() =>
    act(s, "Coordinator", {
      type: "Settings",
      depart: 420,
      capacity: 1200,
      available: true,
      names: "AshaImran",
      A: 1200,
      B: 2800,
      C: 1500,
    }),
  );
  assert.throws(() =>
    act(s, "Coordinator", {
      type: "Settings",
      depart: 420.00000001,
      capacity: 1200,
      available: true,
      names: ["Asha"],
      A: 1200,
      B: 2800,
      C: 1500,
    }),
  );
  const snap = structuredClone(s);
  assert.throws(() =>
    act(s, "Coordinator", {
      type: "Settings",
      depart: 500,
      capacity: 999,
      available: false,
      names: ["Asha"],
      A: 1200,
      B: -1,
      C: 1500,
    }),
  );
  assert.deepEqual(s, snap);
  assert.throws(() => act(s, "Driver", { type: "Propose" }));
  assert.throws(() => act(s, "Coordinator", { type: "Road", edge: "XC", dismiss: true }));
  act(s, "Coordinator", { type: "Propose" });
  act(s, "Driver", { type: "Confirm" });
  assert.throws(() => act(s, "Driver", { type: "Confirm" }));
  act(s, "Asha", { type: "Decline" });
  assert.equal(s.stage, "Draft");
  assert.equal(s.confirmed, false);
  act(s, "Coordinator", { type: "Propose" });
  for (const n of ["Asha", "Imran", "Meera"]) act(s, n, { type: "Accept" });
  assert.throws(() => act(s, "Asha", { type: "Accept" }));
  act(s, "Driver", { type: "Confirm" });
  assert.equal(s.stage, "Ready");
  act(s, "Driver", { type: "Report", edge: "XC" });
  assert.throws(() => act(s, "Coordinator", { type: "Dispatch" }));
  act(s, "Coordinator", { type: "Road", edge: "XC", dismiss: true });
  assert.equal(s.stage, "Ready");
  act(s, "Coordinator", { type: "Dispatch" });
  assert.throws(() => act(s, "Driver", { type: "Deliver" }));
  act(s, "Driver", { type: "Pickup", kg: 205 });
  assert.equal(s.stage, "Paused");
  assert.equal(s.mismatch, "Asha");
  act(s, "Coordinator", { type: "Resume" });
  assert.equal(s.stage, "Dispatched");
  assert.equal(s.picked.Asha, undefined);
  for (const l of s.lots) act(s, "Driver", { type: "Pickup", kg: l.kg });
  assert.throws(() => act(s, "Driver", { type: "Pickup", kg: 100 }));
  act(s, "Driver", { type: "Deliver" });
  assert.throws(() =>
    act(s, "Coordinator", {
      type: "Settle",
      slip: "S-1",
      Asha: 190,
      Imran: 300,
      Meera: 500,
      price: 22,
      freight: 1500,
      deductions: 0,
      remainder: "<bad>",
    }),
  );
  assert.equal(s.stage, "Delivered");
  assert.equal(s.receipts.Asha.actual, undefined);
  act(s, "Coordinator", {
    type: "Settle",
    slip: "S-1",
    Asha: 190,
    Imran: 300,
    Meera: 500,
    price: 22,
    freight: 1500,
    deductions: 100,
    remainder: "Returned to farm",
  });
  assert.equal(s.stage, "Closed");
  assert.equal(s.receipts.Asha.rejected, 10);
  assert.throws(() =>
    act(s, "Coordinator", {
      type: "Settle",
      slip: "S-2",
      Asha: 200,
      Imran: 300,
      Meera: 500,
      price: 22,
      freight: 1500,
      deductions: 0,
    }),
  );
});
