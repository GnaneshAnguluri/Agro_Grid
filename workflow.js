import { seed, compare, roads, split } from "./planner.js";
function check(ok, msg = "Check the entered values") {
  if (!ok) throw Error(msg);
}
function num(x, min = 0, max = 100000, scale = 1) {
  check(
    Number.isFinite(x) &&
      x >= min &&
      x <= max &&
      Math.abs(x * scale - Math.round(x * scale)) < 1e-7,
  );
  return x;
}
const time = (x) => num(x, 0, 1439);
const grade = (x) => {
  check(["A", "B"].includes(x));
  return x;
};
function label(x) {
  check(typeof x === "string" && x.trim() && x.length <= 80 && !/[<>]/.test(x));
  return x.trim();
}
export const editable = (s) =>
  ["Draft", "Awaiting approval", "Ready"].includes(s.stage);
export function act(s, user, a) {
  const admin = user === "Coordinator",
    driver = user === "Driver",
    lot = s.lots.find((l) => l.name === user);
  const p = compare(s)[0],
    can = editable(s);
  let change = "",
    event = a.type;
  switch (a.type) {
    case "Reset":
      check(admin);
      return seed();
    case "Settings":
      check(admin && can);
      s.depart = num(a.depart, 405, 1439);
      s.capacity = num(a.capacity, 1, 10000);
      s.available = !!a.available;
      for (const l of s.lots) l.selected = a.names.includes(l.name);
      for (const o of s.offers) o.freight = num(a[o.id]);
      change = "Load, departure or truck quote updated";
      break;
    case "Harvest":
      check(lot && can && ["P1", "P2", "P3"].includes(a.node));
      Object.assign(lot, {
        kg: num(a.kg, 0.001, 10000, 1000),
        grade: grade(a.grade),
        ready: time(a.ready),
        landmark: label(a.landmark),
        node: a.node,
      });
      change = "Harvest updated";
      break;
    case "Market":
      check(user === "Market" && can);
      const o = s.offers.find((o) => o.id === a.id);
      check(o && a.open <= a.cut);
      Object.assign(o, {
        price: num(a.price, 0.01, 10000, 100),
        capacity: num(a.capacity),
        grade: grade(a.grade),
        open: time(a.open),
        cut: time(a.cut),
        verified: !!a.verified,
      });
      change = "Mandi " + o.id + " offer updated";
      break;
    case "Report":
      check(
        driver &&
          Object.hasOwn(roads, a.edge) &&
          !s.reports.includes(a.edge) &&
          !["Delivered", "Closed"].includes(s.stage),
      );
      s.reports.push(a.edge);
      event += " " + a.edge;
      break;
    case "Road":
      check(
        admin &&
          Object.hasOwn(roads, a.edge) &&
          !["Delivered", "Closed"].includes(s.stage),
      );
      s.reports = s.reports.filter((e) => e !== a.edge);
      if (a.dismiss) {
        event = "Dismissed report " + a.edge;
        break;
      }
      const open = s.closed.includes(a.edge);
      s.closed = open
        ? s.closed.filter((e) => e !== a.edge)
        : [...s.closed, a.edge];
      change = "Road " + a.edge + (open ? " reopened" : " closed");
      if (!can) {
        s.stage = "Paused";
        s.issue = "Road conditions changed. Last update: " + change;
        event = change;
        change = "";
      }
      break;
    case "Storage":
      check(admin);
      s.storage.reserved = num(a.kg, 0, 1500, 1000);
      break;
    case "Propose":
      check(admin && s.stage === "Draft" && !p.reason, "No feasible trip");
      change = "Proposal sent";
      break;
    case "Accept":
    case "Decline":
      check(
        lot?.selected && s.stage === "Awaiting approval" && !s.decisions[user],
        "Decision unavailable",
      );
      s.decisions[user] = a.type;
      s.receipts ??= {};
      s.receipts[user] = {
        ref: crypto.randomUUID(),
        version: s.version,
        decision: a.type,
        at: new Date().toISOString(),
        arrivalMinutes: p.eta,
        cutoffMinutes: p.cut,
        market: p.id,
        kg: lot.kg,
        price: p.price,
        ...p.shares[user],
      };
      if (a.type === "Decline") {
        s.stage = "Draft";
        s.change = user + " declined. Review the group and quotes.";
      }
      break;
    case "Confirm":
      check(driver && s.stage === "Awaiting approval");
      s.confirmed = true;
      break;
    case "Dispatch":
      check(
        admin &&
          s.stage === "Ready" &&
          !p.reason &&
          !s.reports.length &&
          s.confirmed &&
          p.stops.every((l) => s.decisions[l.name] === "Accept"),
        "Review approvals and pending reports",
      );
      s.stage = "Dispatched";
      s.locked = p;
      break;
    case "Pickup":
      check(driver && s.stage === "Dispatched" && !s.reports.length);
      const next = p.stops.find((l) => !s.picked[l.name]);
      check(next);
      s.picked[next.name] = num(a.kg, 0.001, 10000, 1000);
      if (a.kg !== next.kg) {
        s.stage = "Paused";
        s.issue = "Weight mismatch at " + next.name;
        s.mismatch = next.name;
      }
      break;
    case "Resume":
      check(
        admin &&
          s.stage === "Paused" &&
          !s.reports.length &&
          JSON.stringify(p) === JSON.stringify(s.locked),
        "Restore original road conditions before continuing",
      );
      if (s.mismatch) {
        delete s.picked[s.mismatch];
        delete s.mismatch;
      }
      s.stage = "Dispatched";
      delete s.issue;
      break;
    case "Deliver":
      check(
        driver &&
          s.stage === "Dispatched" &&
          !s.reports.length &&
          p.stops.every((l) => s.picked[l.name] === l.kg),
      );
      s.stage = "Delivered";
      break;
    case "Settle":
      check(admin && s.stage === "Delivered");
      const price = num(a.price, 0, 10000, 100),
        fee = num(a.freight) + num(a.deductions);
      const weights = Object.fromEntries(
        p.stops.map((l) => [l.name, Math.round(l.kg * 1000)]),
      );
      const charges = split(fee * 100, weights);
      s.sale = {
        slip: label(a.slip),
        price,
        freight: a.freight,
        deductions: a.deductions,
      };
      for (const l of p.stops) {
        const accepted = num(a[l.name], 0, l.kg, 1000);
        check(
          accepted === l.kg || a.remainder?.trim(),
          "Record where rejected produce went",
        );
        Object.assign(s.receipts[l.name], {
          accepted,
          rejected:
            (Math.round(l.kg * 1000) - Math.round(accepted * 1000)) / 1000,
          actualPrice: price,
          charges: charges[l.name],
          actual: Math.round(accepted * price * 100) - charges[l.name],
          slip: s.sale.slip,
        });
      }
      if (a.remainder) s.sale.remainder = label(a.remainder);
      s.stage = "Closed";
      break;
    default:
      throw Error("Unknown action");
  }
  if (change) {
    event = change;
    if (s.stage !== "Draft" || a.type === "Propose") {
      s.previous = s.proposed?.reason ? s.previous : s.proposed;
      s.proposed = compare(s)[0];
      s.stage = s.proposed.reason ? "Draft" : "Awaiting approval";
      s.version++;
      s.decisions = {};
      s.confirmed = false;
      s.receipts = {};
    }
    s.change = change;
  }
  if (
    s.stage === "Awaiting approval" &&
    s.confirmed &&
    p.stops?.every((l) => s.decisions[l.name] === "Accept") &&
    !change
  )
    s.stage = "Ready";
  s.events.unshift({ user, event, at: new Date().toISOString(), v: s.version });
  return s;
}
export function view(s, user) {
  const plans = compare(s),
    p = s.locked || plans[0];
  if (s.locked)
    plans.splice(0, plans.length, p, ...plans.filter((o) => o.id !== p.id));
  if (user === "Coordinator") return { ...s, plans, p, roads };
  const common = {
    stage: s.stage,
    version: s.version,
    change: s.change,
    depart: s.depart,
  };
  if (user === "Market") return { ...common, offers: s.offers };
  if (user === "Driver")
    return {
      ...common,
      roads,
      closed: s.closed,
      reports: s.reports,
      confirmed: s.confirmed,
      picked: s.picked,
      issue: s.issue,
      id: p.id,
      eta: p.eta,
      stops: s.stage === "Draft" ? [] : p.stops.map(({ solo, ...l }) => l),
    };
  const lot = s.lots.find((l) => l.name === user);
  check(lot);
  return {
    ...common,
    lot,
    receipt: s.receipts?.[user],
    previous: s.previous?.shares[user]?.net,
    decision: s.decisions[user],
    options: plans.map((o) => ({
      id: o.id,
      price: o.price,
      eta: o.eta,
      cut: o.cut,
      reason: o.reason,
      ...o.shares[user],
    })),
  };
}
