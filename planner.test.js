import test from "node:test";
import assert from "node:assert/strict";
import { seed, compare, split, roads } from "./planner.js";
import { map } from "./public/map.js";
import { tr, placeName, places } from "./public/i18n.js";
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
test("zero farmers, integer solo paise, multi-farm node & unreachable handling", () => {
  assert.deepEqual(split(120000, {}), {});
  assert.deepEqual(split(100, { a: 0, b: 0 }), { a: 0, b: 0 });
  const empty = seed();
  for (const l of empty.lots) l.selected = false;
  const emptyPlans = compare(empty);
  assert.ok(emptyPlans.every((p) => p.reason === "Select harvests" && !p.stops && p.margin === null));
  const dec = seed();
  dec.lots[0].kg = 30.14;
  const decBest = compare(dec)[0];
  assert.equal(decBest.shares.Asha.solo, 280);
  assert.ok(Number.isInteger(decBest.shares.Asha.solo));
  const wait = seed();
  wait.lots[0].ready = 460;
  wait.lots[1].ready = 420;
  wait.lots[2].ready = 420;
  const opt = compare(wait).find((p) => p.id === "C");
  assert.equal(opt.eta, 525);
  assert.deepEqual(
    opt.stops.map((l) => l.name),
    ["Imran", "Asha", "Meera"],
  );
  const sameNode = seed();
  for (const l of sameNode.lots) l.node = "P1";
  const sameBest = compare(sameNode)[0];
  assert.equal(sameBest.drive, 65);
  const blocked = seed();
  blocked.closed = ["P3X"];
  const blockedPlans = compare(blocked);
  assert.ok(blockedPlans.every((p) => p.reason === "Unreachable" && p.margin === null));
  assert.deepEqual(
    blockedPlans.map((p) => p.id),
    ["C", "B", "A"],
  );
});
test("deterministic property invariants for split and routing", () => {
  let rng = 123456789;
  const next = () => (rng = (rng * 1664525 + 1013904223) >>> 0) / 4294967296;
  const randInt = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  const edgeNames = Object.keys(roads);
  for (let i = 0; i < 150; i++) {
    const amount = randInt(0, 5000000);
    const wA = randInt(1, 500000);
    const wB = randInt(1, 500000);
    const wC = randInt(1, 500000);
    const sh1 = split(amount, { Asha: wA, Imran: wB, Meera: wC });
    const sh2 = split(amount, { Meera: wC, Asha: wA, Imran: wB });
    assert.deepEqual(sh1, sh2);
    assert.equal(sh1.Asha + sh1.Imran + sh1.Meera, amount);
    for (const v of Object.values(sh1)) {
      assert.ok(Number.isInteger(v) && v >= 0);
    }
    const s = seed();
    s.depart = randInt(405, 650);
    s.capacity = randInt(500, 2000);
    s.available = next() > 0.1;
    s.closed = edgeNames.filter(() => next() < 0.25);
    for (const l of s.lots) {
      l.selected = next() > 0.2;
      l.node = ["P1", "P2", "P3"][randInt(0, 2)];
      l.kg = randInt(10, 500000) / 1000;
      l.ready = randInt(405, 600);
      l.grade = next() > 0.15 ? "A" : "B";
    }
    for (const o of s.offers) {
      o.price = randInt(1000, 4000) / 100;
      o.freight = randInt(500, 4000);
      o.open = randInt(405, 520);
      o.cut = randInt(o.open, 700);
      o.capacity = randInt(400, 2000);
      o.verified = next() > 0.1;
      o.grade = next() > 0.1 ? "A" : "B";
    }
    const plans = compare(s);
    const selected = s.lots.filter((l) => l.selected);
    for (const p of plans) {
      const feeSum = Object.values(p.shares).reduce((a, b) => a + b.fee, 0);
      const netSum = Object.values(p.shares).reduce((a, b) => a + b.net, 0);
      assert.equal(netSum, p.net);
      if (selected.length) {
        assert.equal(feeSum, Math.round(p.freight * 100));
      } else {
        assert.equal(feeSum, 0);
      }
      for (const sh of Object.values(p.shares)) {
        assert.ok(Number.isInteger(sh.net) && Number.isInteger(sh.fee) && Number.isInteger(sh.solo));
        assert.ok(sh.fee >= 0);
      }
      if (p.path) {
        let cur = "D";
        let driveCheck = 0;
        for (const e of p.path) {
          assert.ok(!s.closed.includes(e));
          assert.ok(Object.hasOwn(roads, e));
          const [u, v] = e.match(/[A-Z]\d?/g);
          assert.ok(u === cur || v === cur);
          cur = u === cur ? v : u;
          driveCheck += roads[e];
        }
        assert.equal(cur, p.id);
        assert.equal(driveCheck, p.drive);
      }
      if (!p.reason) {
        assert.ok(selected.length > 0 && s.available && p.verified);
        assert.ok(p.kg <= s.capacity && p.kg <= p.capacity);
        assert.ok(s.depart <= p.cut && p.eta <= p.cut && p.eta >= p.open);
        assert.ok(selected.every((l) => l.grade === p.grade));
      }
    }
  }
});
test("map SVG matches planner routes, closures, empty load, Hindi UP labels & escapes", () => {
  const s = seed();
  const plan = compare(s)[0];
  const svg = map({ ...s, roads }, plan, "en");
  for (const edge of Object.keys(roads)) {
    assert.ok(svg.includes(edge + " · "));
    assert.ok(svg.includes(" · " + roads[edge] + " min"));
  }
  assert.ok(svg.includes("Dubagga Mandi"));
  assert.ok(svg.includes("Mohanlalganj"));
  const hiSvg = map({ ...s, roads }, plan, "hi");
  assert.ok(hiSvg.includes("दुबग्गा मंडी"));
  assert.ok(hiSvg.includes("आशा"));
  assert.equal(placeName("B", "hi"), "उन्नाव मंडी");
  assert.equal(tr("hi", "15 min late"), "15 मिनट देरी");
  for (const k of ["D", "P1", "P2", "P3", "X", "Y", "A", "B", "C"]) {
    assert.ok(places[k].lat > 26 && places[k].lat < 28);
    assert.ok(places[k].lng > 80 && places[k].lng < 82);
  }
  s.closed = ["XC"];
  const closedSvg = map({ ...s, roads }, compare(s).find((o) => o.id === "C"));
  assert.ok(closedSvg.includes("#cd4437"));
  const empty = seed();
  for (const l of empty.lots) l.selected = false;
  const emptySvg = map({ ...empty, roads }, compare(empty)[0]);
  assert.ok(!emptySvg.includes('stroke-width="6"'));
  const xssState = seed();
  xssState.lots[0].name = "<script>alert(1)</script>";
  const xssSvg = map({ ...xssState, roads }, compare(xssState)[0]);
  assert.ok(!xssSvg.includes("<script>"));
  assert.ok(xssSvg.includes("&lt;script&gt;"));
});
