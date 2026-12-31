export const roads = {
  DP1: 10,
  P1P2: 10,
  P2P3: 10,
  P3X: 5,
  XA: 20,
  XB: 50,
  XC: 30,
  XY: 55,
  YC: 60,
};
export const seed = () => ({
  depart: 420,
  capacity: 1200,
  available: true,
  closed: [],
  reports: [],
  stage: "Draft",
  version: 0,
  decisions: {},
  events: [],
  picked: {},
  lots: ["Asha", "Imran", "Meera"].map((name, i) => ({
    name,
    node: "P" + (i + 1),
    landmark: ["Water tower", "Village school", "Temple gate"][i],
    kg: [200, 300, 500][i],
    solo: 600 + i * 200,
    ready: 420,
    grade: "A",
    selected: true,
  })),
  offers: ["A", "B", "C"].map((id, i) => ({
    id,
    price: [20, 23, 22][i],
    freight: [1200, 2800, 1500][i],
    cut: [600, 540, 570][i],
    open: 420,
    capacity: 1500,
    grade: "A",
    verified: true,
  })),
  storage: { reserved: 0 },
});
export function split(amount, weights) {
  const keys = Object.keys(weights);
  const total = keys.reduce((a, k) => a + weights[k], 0);
  if (!keys.length || total <= 0)
    return Object.fromEntries(keys.map((k) => [k, 0]));
  const totalAmount = Math.round(amount);
  const ids = [...keys].sort(
    (a, b) =>
      ((totalAmount * weights[b]) % total) -
        ((totalAmount * weights[a]) % total) || a.localeCompare(b),
  );
  const result = {};
  let left = totalAmount;
  for (const k of ids)
    left -= result[k] = Math.floor((totalAmount * weights[k]) / total);
  for (let i = 0; i < left; i++) result[ids[i]]++;
  return result;
}
function shortest(start, end, closed) {
  const q = [[0, start, []]],
    seen = new Set();
  while (q.length) {
    const [t, u, path] = q.sort((a, b) => a[0] - b[0]).shift();
    if (u === end) return { t, path };
    if (seen.has(u)) continue;
    seen.add(u);
    for (const [edge, time] of Object.entries(roads)) {
      const [a, b] = edge.match(/[A-Z]\d?/g);
      if (!closed.includes(edge) && (a === u || b === u))
        q.push([t + time, u === a ? b : a, [...path, edge]]);
    }
  }
}
const orders = (l) =>
  l.length
    ? l.flatMap((x) => orders(l.filter((y) => x !== y)).map((r) => [x, ...r]))
    : [[]];
const cmpDesc = (a, b) =>
  a === b ? 0 : a == null ? 1 : b == null ? -1 : b - a;
const cmpAsc = (a, b) =>
  a === b ? 0 : a == null ? 1 : b == null ? -1 : a - b;
export function compare(s) {
  const lots = s.lots.filter((l) => l.selected),
    weights = Object.fromEntries(
      lots.map((l) => [l.name, Math.round(l.kg * 1000)]),
    );
  const grams = Object.values(weights).reduce((a, b) => a + b, 0),
    kg = grams / 1000;
  return s.offers
    .map((o) => {
      let route;
      if (lots.length) {
        for (const order of orders(lots)) {
          let t = s.depart,
            u = "D",
            path = [],
            drive = 0,
            stops = [];
          for (const l of [...order, { node: o.id }]) {
            const leg = shortest(u, l.node, s.closed);
            if (!leg) {
              t = Infinity;
              break;
            }
            drive += leg.t;
            path.push(...leg.path);
            u = l.node;
            t = Math.max(t + leg.t, l.ready ?? o.open);
            if (l.name) {
              stops.push({ ...l, time: t });
              t += 5;
            }
          }
          if (
            t < Infinity &&
            (!route || t < route.eta || (t === route.eta && drive < route.drive))
          )
            route = { eta: t, path, drive, stops };
        }
      }
      const margin = route ? o.cut - route.eta : null;
      const reason = !kg
        ? "Select harvests"
        : !s.available
          ? "Truck unavailable"
          : kg > s.capacity
            ? (grams - Math.round(s.capacity * 1000)) / 1000 + " kg overload"
            : !o.verified
              ? "Unconfirmed"
              : s.depart > o.cut
                ? "Expired offer"
                : lots.some((l) => l.grade !== o.grade)
                  ? "Grade mismatch"
                  : kg > o.capacity
                    ? "Buyer capacity exceeded"
                    : !route
                      ? "Unreachable"
                      : margin < 0
                        ? -margin + " min late"
                        : "";
      const freight = split(Math.round(o.freight * 100), weights),
        shares = {};
      let net = 0;
      for (const l of lots) {
        const value =
          Math.round((weights[l.name] * Math.round(o.price * 100)) / 1000) -
          freight[l.name];
        shares[l.name] = {
          net: value,
          fee: freight[l.name],
          solo: 2 * weights[l.name] - Math.round(l.solo * 100),
        };
        net += value;
      }
      return { ...o, ...route, kg, margin, reason, net, shares };
    })
    .sort(
      (a, b) =>
        Number(!!a.reason) - Number(!!b.reason) ||
        b.net - a.net ||
        cmpDesc(a.margin, b.margin) ||
        cmpAsc(a.drive, b.drive) ||
        a.id.localeCompare(b.id),
    );
}
