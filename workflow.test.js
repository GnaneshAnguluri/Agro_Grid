import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "./planner.js";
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
