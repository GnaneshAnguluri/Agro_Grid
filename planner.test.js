import test from "node:test";
import assert from "node:assert/strict";
import { seed, compare, split } from "./planner.js";
test("morning and disruptions", () => {
  const s = seed(),
    best = () => compare(s)[0];
  assert.deepEqual(
    compare(s).map((p) => [p.id, p.net, p.eta]),
    [
      ["C", 2050000, 500],
      ["B", 2020000, 520],
      ["A", 1880000, 490],
    ],
  );
  assert.equal(best().shares.Asha.net, 410000);
  s.closed = ["XC"];
  assert.equal(best().shares.Asha.net, 404000);
  assert.equal(compare(s).find((p) => p.id === "C").eta, 585);
  s.closed.push("XB");
  assert.equal(best().id, "A");
  s.capacity = 999;
  assert.match(best().reason, /1 kg/);
});
test("inclusive window, expiration and pennies", () => {
  const s = seed();
  s.offers[2].cut = 500;
  assert.equal(compare(s)[0].id, "C");
  s.depart++;
  assert.equal(compare(s)[0].id, "B");
  s.depart = 601;
  assert.ok(compare(s).every((p) => p.reason.includes("Expired")));
  assert.deepEqual(split(10000, { b: 1, a: 1, c: 1 }), {
    a: 3334,
    b: 3333,
    c: 3333,
  });
});
