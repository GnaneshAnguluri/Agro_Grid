import { map } from "./map.js";
let s,
  role = "Coordinator",
  page = "Trip planner",
  focusId = "",
  timer,
  zoom = 1;
const app = document.querySelector("#app"),
  dialog = document.querySelector("dialog");
const roles = ["Coordinator", "Asha", "Imran", "Meera", "Driver", "Market"];
const admin = () => role === "Coordinator",
  editable = () => ["Draft", "Awaiting approval", "Ready"].includes(s.stage);
const money = (n) =>
  "₹" + (n / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const clock = (n) =>
  n == null
    ? "—"
    : [Math.floor(n / 60), n % 60]
        .map((x) => String(x).padStart(2, "0"))
        .join(":");
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const readStorage = (k, fallback = null) => {
  try {
    const raw = localStorage.getItem(k);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};
function sameJson(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a))
    return a.length === b.length && a.every((v, i) => sameJson(v, b[i]));
  const ka = Object.keys(a),
    kb = Object.keys(b);
  return (
    ka.length === kb.length &&
    ka.every((k) => Object.hasOwn(b, k) && sameJson(a[k], b[k]))
  );
}
const getPendingRoads = () => {
  const list = readStorage("pendingRoads", []);
  const legacy = localStorage.getItem("pendingRoad");
  if (legacy && !list.includes(legacy)) list.push(legacy);
  return Array.isArray(list) ? list : [];
};
const setPendingRoads = (list) => {
  localStorage.removeItem("pendingRoad");
  if (list.length) localStorage.setItem("pendingRoads", JSON.stringify(list));
  else localStorage.removeItem("pendingRoads");
};
const paths = {
  leaf: "M12 22V11M12 13Q2 14 2 5Q12 4 12 13M12 10Q12 1 22 2Q22 12 12 10",
  truck:
    "M2 17V5H15V17H8M15 9H19L22 13V17H21M15 17H17M8 18a2 2 0 1 0-4 0a2 2 0 1 0 4 0M21 18a2 2 0 1 0-4 0a2 2 0 1 0 4 0",
  box: "M3 7L12 2L21 7V17L12 22L3 17ZM3 7L12 12L21 7M12 12V22M8 5L16 9",
  trend: "M2 18L9 11L13 15L22 5M15 5H22V12",
  wallet: "M20 7H5Q1 6 5 4L17 2V7M3 6V19Q3 21 5 21H20V7M21 12H15V16H21Z",
  map: "M2 5L9 2L15 5L22 2V19L15 22L9 19L2 22ZM9 2V19M15 5V22",
  shop: "M3 10L5 3H19L21 10Q18 15 15 10Q12 15 9 10Q6 15 3 10M5 12V21H19V12M10 21V16H14V21",
  sliders: "M3 7H9M13 7H21M3 17H13M17 17H21M9 5H13V9H9ZM13 15H17V19H13Z",
  arrow: "M3 12H21M15 6L21 12L15 18",
  snow: "M12 2V22M3 7L21 17M3 17L21 7M8 4L12 8L16 4M8 20L12 16L16 20",
  activity: "M2 12H7L10 3L14 21L17 12H22",
  road: "M8 3L3 21M16 3L21 21M12 3V7M12 10V14M12 17V21",
  people:
    "M15 8a4 4 0 1 0-8 0a4 4 0 1 0 8 0M3 21Q3 14 11 14T19 21M17 5Q23 8 18 12M19 15Q22 16 22 20",
};
const icon = (k) =>
  `<svg class="icon" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`;
const btn = (action, label = action, style = "", disabled = false) =>
  `<button type="button" data-action="${action}" class="${style}" ${disabled ? "disabled" : ""}>${label}</button>`;
const field = (name, title, v, type = "number", step = 1, min = 0) =>
  `<label>${title}<input name="${name}" value="${esc(type === "time" ? clock(v) : v)}" type="${type}" ${type === "number" ? 'min="' + min + '" step="' + step + '"' : ""} required></label>`;
const select = (name, title, v, list) =>
  `<label>${title}<select name="${name}">${list.map((x) => `<option ${v === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>`;
const check = (name, label, on) =>
  `<label class="tick"><input type="checkbox" name="${name}" ${on ? "checked" : ""}> ${label}</label>`;
const form = (type, content, label = "Save changes") =>
  `<form data-type="${type}">${content}<button class="primary">${label}</button></form>`;
const panel = (title, body, extra = "") =>
  `<section><div class="head"><h2>${title}</h2>${extra}</div>${body}</section>`;
const note = (t) => `<div class="note">${t}</div>`;
function modal(title, content) {
  document.body.append(document.querySelector("#toast"));
  dialog.innerHTML = `<div class="head"><h2>${title}</h2>${btn("Close", "×", "plain")}</div><article>${content}</article>`;
  dialog.showModal();
}
function toast(msg) {
  const t = document.querySelector("#toast");
  (dialog.open ? dialog : document.body).append(t);
  t.textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => (t.textContent = ""), 4500);
}
dialog.addEventListener("close", () =>
  document.body.append(document.querySelector("#toast")),
);
let busy = false,
  syncSeq = 0,
  getAbort;
function offline() {
  const cached = readStorage("lot:" + role);
  const draft = readStorage(role);
  app.innerHTML =
    '<main class="narrow">' +
    panel(
      "Offline · Simulation",
      "<article>Choose a previously opened farmer profile to save a harvest draft. Reconnect for current terms." +
        (draft ? note("Draft saved on device") : "") +
        "<p>" +
        roles
          .slice(1, 4)
          .map((n) => btn("role:" + n))
          .join(" ") +
        "</p>" +
        (cached ? btn("Lot", "Edit " + esc(role) + " harvest") : "") +
        btn("Refresh", "Retry") +
        "</article>",
    ) +
    "</main>";
  s = { lot: cached, offline: true };
}
async function sync(action, background = false) {
  const actor = role;
  if (action && busy) return;
  if (action && s?.offline)
    return toast("Reconnect to submit. Use Save draft on device.");
  if (action && !s) return toast("Loading trip state…");
  if (!action) {
    getAbort?.abort();
    getAbort = new AbortController();
  }
  const seq = ++syncSeq;
  if (action) busy = true;
  try {
    const r = await fetch("/api/v1", {
      method: action ? "POST" : "GET",
      headers: { "X-Demo-Role": actor },
      signal: action ? undefined : getAbort?.signal,
      body:
        action &&
        JSON.stringify({
          ...action,
          request: action.request || crypto.randomUUID(),
          rev: action.rev ?? s?.rev,
        }),
    });
    let data = null;
    try {
      data = await r.json();
    } catch {}
    if (!r.ok) {
      toast(data?.error || "Request failed");
      if (r.status === 409) {
        dialog.close();
        if (action) busy = false;
        await sync();
      } else if (action?.type === "Report" && r.status === 400) {
        if (action) busy = false;
        await sync();
      }
      return;
    }
    if (!data) throw Error("Invalid response");
    if (
      seq !== syncSeq ||
      actor !== role ||
      (background &&
        (dialog.open ||
          (s?.rev != null && data.rev <= s.rev) ||
          document.querySelector("form:focus-within")))
    )
      return;
    if (actor === "Driver") {
      const pending = getPendingRoads().filter(
        (e) => !data.reports.includes(e) && !data.closed.includes(e),
      );
      setPendingRoads(pending);
    }
    if (data.lot)
      localStorage.setItem("lot:" + actor, JSON.stringify(data.lot));
    if (action?.type === "Reset") {
      for (const n of roles) {
        localStorage.removeItem(n);
        localStorage.removeItem("lot:" + n);
      }
      localStorage.removeItem("pendingRoad");
      localStorage.removeItem("pendingRoads");
    }
    if (action) {
      dialog.close();
      toast(action.type + " · Saved");
      if (action.type === "Harvest") localStorage.removeItem(actor);
    }
    s = data;
    focusId = "";
    render();
  } catch (e) {
    if (e?.name === "AbortError") return;
    if (!action && !background && actor === role) offline();
    if (action?.type === "Report") {
      const pending = getPendingRoads();
      if (!pending.includes(action.edge)) pending.push(action.edge);
      setPendingRoads(pending);
      dialog.close();
      render();
    }
    toast("Offline · reconnect to refresh or confirm changes");
    console.error(e);
  } finally {
    if (action) busy = false;
  }
}
function dashboard() {
  const p = s.p,
    plan = s.plans.find((o) => o.id === focusId) || p,
    ok = !p.reason;
  const solo = Object.values(p.shares).reduce((a, b) => a + b.solo, 0);
  const stat = (ico, label, val, sub) =>
    `<div class="stat"><i>${icon(ico)}</i><div>${label}<strong>${val}</strong><small>${sub}</small></div></div>`;
  const load = Math.round((p.kg / s.capacity) * 100);
  const rows = s.lots
    .map((l) => {
      const a = p.shares[l.name];
      const soloNet = 2 * Math.round(l.kg * 1000) - Math.round(l.solo * 100);
      return `<tr><td><b class="avatar">${esc(l.name[0])}</b> ${esc(l.name)}</td><td>${esc(l.node)} · ${esc(l.landmark)}</td><td>${l.kg} kg</td><td>${money(soloNet)}</td><td>${a && ok ? money(a.fee) : "—"}</td><td><b>${a && ok ? money(a.net) : "—"}</b> ${a && ok && a.net < a.solo ? "⚠ Below solo" : ""}</td><td>${a ? esc(s.decisions[l.name] || "Pending") : "Excluded"}</td><td>${btn("role:" + esc(l.name), "Review →", "plain")}</td></tr>`;
    })
    .join("");
  const freeTruckKg =
    (Math.round(s.capacity * 1000) - Math.round(p.kg * 1000)) / 1000;
  const route = `<div class="canvas"><div class="drawing" style="width:${zoom * 100}%">${map(s, plan)}</div><aside>${btn("Plus", "+")}${btn("Minus", "−")}</aside></div><div class="legend"><span>● Pickup</span><span>◆ Mandi</span><span>━ Route to ${esc(plan.id)}</span><span>┄ Other road</span></div><div class="line">${plan.stops?.length ? ["Depot " + clock(s.depart), ...plan.stops.map((l) => esc(l.name) + " " + clock(l.time)), "Mandi " + esc(plan.id) + " " + clock(plan.eta)].join(" → ") : "No route available"}</div>`;
  return `${s.issue ? note(esc(s.issue) + " · Restore original road conditions and recheck weights before resuming.") : ""}${s.change ? note(esc(s.change) + " · Version " + s.version) : ""}${s.reports.length ? note("Review pending road reports in Road status.") : ""}
 <div class="stats">${stat("box", "Total harvest", p.kg.toLocaleString("en-IN") + " kg", Object.keys(p.shares).length + " farmers · Tomatoes")}
 ${stat("truck", "Truck utilization", load + "%", freeTruckKg + " kg free of " + s.capacity.toLocaleString("en-IN"))}
 ${stat("wallet", "Net · Mandi " + (ok ? p.id : "—"), ok ? money(p.net) : "—", ok ? "After " + money(p.freight * 100) + " freight" : p.reason)}
 ${stat("trend", "Gain vs solo", ok ? (p.net >= solo ? "+" : "") + money(p.net - solo) : "—", money(solo) + " solo baseline")}</div>
 <div class="grid">${panel(icon("map") + "Route overview", route, btn("Roads", icon("road") + "Road status" + (s.closed.length ? " · " + s.closed.length + " closed" : "")))}
 ${panel(
   icon("shop") + "Market comparison",
   `<div class="cards">${!ok ? "<b>No feasible trip</b>" : ""}${s.plans.map((o) => `<button class="offer ${plan.id === o.id ? "chosen" : ""}" data-action="market:${o.id}"><span><b>Mandi ${o.id}</b> ${o.id === p.id && ok ? "<em>Best net</em>" : ""}<strong>${o.reason ? "Excluded" : money(o.net)}</strong></span><span>₹${o.price}/kg · ${money(o.freight * 100)} freight <b>${o.reason || clock(o.eta) + " ETA"}</b></span></button>`).join("")}
 ${btn("Details", "View comparison details →", "plain")}
 ${s.stage === "Draft" ? btn("Propose", "Send Mandi " + p.id + " for approval " + icon("arrow"), "primary", !ok) : s.stage === "Ready" ? btn("Dispatch", "Dispatch truck", "primary", !!s.reports.length) : s.stage === "Delivered" ? btn("Sale", "Record sale", "primary") : s.stage === "Paused" ? btn("Resume", "Resume original trip", "primary") : s.stage === "Closed" ? note("Receipt " + esc(s.sale.slip)) : btn("role:Driver", s.stage === "Dispatched" ? "Open driver view" : s.confirmed ? "Driver confirmed · Awaiting farmers" : "Open driver confirmation", "primary")}</div>`,
   "<small>By net proceeds</small>",
 )}</div>
 ${panel(icon("people") + "Farmer breakdown", `<div class="scroll"><table><thead><tr>${["Farmer", "Pickup", "Harvest", "Solo net", "Freight share", "Estimated net", "Approval", ""].map((t) => "<th>" + t + "</th>").join("")}</tr></thead><tbody>${rows}</tbody></table></div>`, btn("Settings", "Manage lots", "plain", !editable()))}`;
}
function markets() {
  return s.offers
    .map((o) =>
      panel(
        "Mandi " + o.id,
        `<article>Tomatoes · Grade ${o.grade} · ₹${o.price}/kg · ${o.capacity} kg available<p>${clock(o.open)} – ${clock(o.cut)} IST · Buyer simulation · ${!o.verified ? "Unconfirmed" : s.depart > o.cut ? "Expired" : "Confirmed 06:45"}</p></article>`,
        admin()
          ? btn("role:Market", "Market operator")
          : btn("Edit:" + o.id, "Edit offer", "", !editable()),
      ),
    )
    .join("");
}
function farmer() {
  const l = s.lot,
    p = s.options[0],
    r = s.receipt,
    diff = p.net - s.previous;
  const draft = readStorage(role);
  return panel(
    esc(role) + " · " + l.kg + " kg tomatoes",
    `<article>${esc(l.node)} · ${esc(l.landmark)} · Ready ${clock(l.ready)} · Grade ${esc(l.grade)}
 ${draft ? note("Draft saved on device") : ""}${s.change ? note(esc(s.change)) : ""}
 ${
   !l.selected || p.reason
     ? "No eligible trip for this lot"
     : `<h2>Mandi ${esc(p.id)} · Estimated proceeds / अनुमानित राशि</h2><h1>${money(p.net)}</h1>${Number.isFinite(diff) && diff ? note(money(Math.abs(diff)) + (diff < 0 ? " less" : " more") + " than previous proposal") : ""}
 <p>${l.kg} kg × ₹${p.price} = ${money(p.net + p.fee)} gross</p><p>Your freight share by weight · ${money(p.fee)}</p><p>Solo estimate · ${money(p.solo)} ${p.net < p.solo ? "⚠ Shared trip pays less" : ""}</p>
 <p>Arrival ${clock(p.eta)} · Cutoff ${clock(p.cut)}</p>
 ${s.stage === "Awaiting approval" && !s.decision ? btn("Accept", "Accept / स्वीकार करें", "primary") + " " + btn("Decline", "Decline / मना करें") : esc(s.decision || "Waiting for proposal")}
 <h3>All offers</h3>${s.options.map((o) => "Mandi " + esc(o.id) + " · " + esc(o.reason || money(o.net))).join("<br>")}`
 }
 ${r ? `<h3>Receipt · v${r.version}</h3>${r.actual != null ? "Actual " + money(r.actual) + " · " + r.accepted + " kg accepted · " + esc(r.slip) : "Estimate only · No sale slip"}<p>${esc(r.ref)}</p>${btn("Download", "Download JSON")} ${btn("Verify", "Verify receipt")}` : ""}</article>`,
    btn("Lot", "Edit harvest", "", !editable()),
  );
}
function driver() {
  const next = s.stops.find((l) => !s.picked[l.name]);
  const pending = getPendingRoads();
  return panel(
    "Driver · Truck 01",
    `<article>${pending.map((edge) => note("Unsent road report " + esc(edge) + " · " + btn("Report:" + esc(edge), "Retry report"))).join("")}${s.issue ? note(esc(s.issue)) : ""}${s.reports.length ? note("Pending reports · " + esc(s.reports.join(", "))) : ""}
 ${s.stage === "Draft" ? "Awaiting assignment" : `<h3>Depot ${clock(s.depart)} → Mandi ${esc(s.id)} ${clock(s.eta)}</h3>${s.stops.map((l) => `<p>${s.picked[l.name] ? "✓" : clock(l.time)} · ${esc(l.name)} · ${esc(l.landmark)} · ${l.kg} kg</p>`).join("")}`}
 ${s.stage === "Awaiting approval" && !s.confirmed ? btn("Confirm", "Confirm availability", "primary") : s.stage === "Dispatched" && !s.reports.length ? (next ? form("Pickup", field("kg", esc(next.name) + " · Loaded kg", next.kg, "number", 0.001, 0.001), "Confirm pickup") : btn("Deliver", "Confirm delivery", "primary")) : s.confirmed ? "Driver confirmed" : ""}</article>`,
    btn("Roads", "Report blockage"),
  );
}
function render() {
  const tabs = {
    "Trip planner": "map",
    Markets: "shop",
    "Cold storage": "snow",
    Activity: "activity",
  };
  app.innerHTML = `<header><div class="bar"><div class="logo"><i>${icon("leaf")}</i>AgroGrid</div><nav>${
    admin()
      ? Object.entries(tabs)
          .map(([n, i]) =>
            btn("page:" + n, icon(i) + n, page === n ? "active" : ""),
          )
          .join("")
      : btn("role:Coordinator", "← Coordinator")
  }</nav><div class="user"><b class="avatar">${role[0]}</b><select aria-label="Demo role" id="role">${roles.map((n) => `<option value="${n}" ${n === role ? "selected" : ""}>${n}${roles.indexOf(n) % 6 > 0 && roles.indexOf(n) < 4 ? " · Farmer" : ""}</option>`).join("")}</select></div></div></header>
 <main class="${admin() ? "" : "narrow"}"><div class="title"><div><div class="meta"><em>● Simulation</em> Uttar Pradesh · 06:45 IST</div><h1>${admin() ? page : role === "Market" ? "Market offers" : role === "Driver" ? "My route" : "My harvest"} <small>${s.stage}${s.version ? " · v" + s.version : ""}</small></h1></div>
 ${admin() && page === "Trip planner" ? btn("Settings", icon("sliders") + "Trip settings", "", !editable()) : ""}</div>
 ${!admin() ? (role === "Market" ? markets() : role === "Driver" ? driver() : farmer()) : page === "Trip planner" ? dashboard() : page === "Markets" ? markets() : page === "Cold storage" ? panel(icon("snow") + "District cold store", `<article>Simulated holding space · ${(1500000 - Math.round(s.storage.reserved * 1000)) / 1000} kg free of 1,500 kg. Separate from trip pricing and dispatch.${form("Storage", field("kg", "Reserved kg", s.storage.reserved, "number", 0.001), "Update reservation")}</article>`) : panel("Trip history", `<article>${s.events.map((e) => `<p>v${e.v} · ${esc(e.user)} · ${esc(e.event)} · ${new Date(e.at).toLocaleTimeString()}</p>`).join("") || "No actions yet"}</article>`, btn("Reset", "Reset simulation"))}
 <footer>AgroGrid · Fictional data · Estimates only · ${navigator.onLine ? "Synced" : "Offline"} ${new Date().toLocaleTimeString()}</footer></main>`;
}
document.addEventListener("change", (e) => {
  if (e.target.id === "role") switchUser(e.target.value);
});
function switchUser(name) {
  if (busy) {
    const sel = document.querySelector("#role");
    if (sel) sel.value = role;
    return;
  }
  role = name;
  window.scrollTo(0, 0);
  page = "Trip planner";
  dialog.close();
  app.innerHTML = "Loading…";
  sync();
}
const read = (f) => {
  const a = { type: f.dataset.type };
  for (const x of f.elements) {
    if (!x.name) continue;
    a[x.name] =
      x.type === "checkbox"
        ? x.checked
        : x.type === "number"
          ? x.valueAsNumber
          : x.type === "time"
            ? x.valueAsNumber / 60000
            : x.value;
  }
  if (a.type === "Settings")
    a.names = s.lots.filter((l) => a[l.name]).map((l) => l.name);
  return a;
};
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const a = read(e.target);
  if (a.type === "Verify") {
    try {
      if (!navigator.onLine) return toast("Reconnect to verify");
      const r = JSON.parse(a.record);
      fetch("/api/v1", { headers: { "X-Demo-Role": role } })
        .then(async (resp) => {
          if (!resp.ok) throw Error("Verify failed");
          return resp.json();
        })
        .then(({ receipt }) =>
          toast(
            receipt && sameJson(r, receipt)
              ? "Matches latest server receipt"
              : "Receipt does not match",
          ),
        )
        .catch(() => toast("Reconnect to verify"));
    } catch {
      toast("Paste valid receipt JSON");
    }
    return;
  }
  sync(a);
});
document.addEventListener("click", (e) => {
  const el = e.target.closest("button[data-action]");
  if (!el || busy) return;
  const [type, id] = el.dataset.action.split(":");
  switch (type) {
    case "Refresh":
      return sync();
    case "Close":
      return dialog.close();
    case "role":
      return switchUser(id);
    case "page":
      page = id;
      break;
    case "market":
      focusId = id;
      break;
    case "Plus":
      zoom = Math.min(2, zoom + 0.25);
      break;
    case "Minus":
      zoom = Math.max(1, zoom - 0.25);
      break;
    case "Roads":
      return modal(
        "Road status",
        Object.entries(s.roads)
          .map(([edge, t]) => {
            const closed = s.closed.includes(edge),
              pending = s.reports.includes(edge);
            return `<div class="road"><b>${edge.match(/[A-Z]\d?/g).join(" – ")} · ${t} min</b> ${pending ? "Reported" : closed ? "Closed" : "Open"} ${admin() ? btn("Road:" + edge, closed ? "Reopen" : pending ? "Confirm closure" : "Close road") + (pending ? btn("Dismiss:" + edge, "Dismiss") : "") : btn("Report:" + edge, "Report", "", pending || closed)}</div>`;
          })
          .join(""),
      );
    case "Road":
    case "Dismiss":
    case "Report":
      return sync({
        type: type === "Dismiss" ? "Road" : type,
        edge: id,
        dismiss: type === "Dismiss",
      });
    case "Settings":
      return modal(
        "Trip settings",
        form(
          "Settings",
          `<h3>Include harvests</h3>${s.lots.map((l) => check(l.name, l.name + " · " + l.kg + " kg", l.selected)).join("")}${field("depart", "Departure IST", s.depart, "time")}${field("capacity", "Truck 01 · Capacity (kg)", s.capacity, "number", 1, 1)}${check("available", "Truck available", s.available)}<h3>Confirm quotes for this group</h3>${s.offers.map((o) => field(o.id, "Mandi " + o.id + " · Freight ₹", o.freight)).join("")}`,
          "Recalculate trip",
        ),
      );
    case "Details":
      return modal(
        "Market comparison",
        s.plans
          .map(
            (o) =>
              `<h3>Mandi ${esc(o.id)} · ${esc(o.reason || money(o.net))}</h3>${money(o.net + o.freight * 100)} gross − ${money(o.freight * 100)} freight<br>Arrival ${clock(o.eta)} · Cutoff ${clock(o.cut)} · ${o.eta != null ? o.margin + " min margin" : "No path"}`,
          )
          .join("") +
          note(
            "Eligible offers rank by net proceeds, then time margin and driving time. Freight is shared by weight.",
          ),
      );
    case "Edit": {
      const o = s.offers.find((o) => o.id === id);
      return modal(
        "Mandi " + esc(id),
        form(
          "Market",
          `<input name="id" type="hidden" value="${esc(id)}">` +
            field("price", "₹ per kg", o.price, "number", 0.01, 0.01) +
            select("grade", "Grade", o.grade, ["A", "B"]) +
            field("capacity", "Buyer capacity (kg)", o.capacity) +
            field("open", "Opening", o.open, "time") +
            field("cut", "Cutoff", o.cut, "time") +
            check("verified", "Buyer confirmed", o.verified),
        ),
      );
    }
    case "Lot": {
      const l = readStorage(role) || s.lot;
      return modal(
        "Tomato harvest",
        form(
          "Harvest",
          field("kg", "Weight (kg)", l.kg, "number", 0.001, 0.001) +
            select("grade", "Grade", l.grade, ["A", "B"]) +
            field("ready", "Ready IST", l.ready, "time") +
            select("node", "Pickup pin", l.node, ["P1", "P2", "P3"]) +
            field("landmark", "Landmark", l.landmark, "text") +
            btn("Draft", "Save draft on device"),
          "Submit harvest",
        ),
      );
    }
    case "Draft":
      if (el.form.reportValidity()) {
        localStorage.setItem(role, JSON.stringify(read(el.form)));
        dialog.close();
        if (s.offline) {
          offline();
          toast("Saved on device");
        } else render();
      }
      return;
    case "Sale":
      return modal(
        "Sale record",
        form(
          "Settle",
          field("slip", "Sale slip ID", "", "text") +
            s.p.stops
              .map((l) =>
                field(l.name, l.name + " · Accepted kg", l.kg, "number", 0.001),
              )
              .join("") +
            field("price", "Actual ₹ per kg", s.p.price, "number", 0.01) +
            field("freight", "Final freight ₹", s.p.freight) +
            field("deductions", "Deductions ₹", 0) +
            '<label>Disposition of any rejected produce<input name="remainder"></label>',
          "Close trip",
        ),
      );
    case "Verify":
      return modal(
        "Verify receipt",
        form(
          "Verify",
          '<label>Paste receipt JSON<textarea name="record" required></textarea></label>',
          "Compare",
        ),
      );
    case "Download": {
      const a = document.createElement("a");
      a.href =
        "data:application/json;charset=utf-8," +
        encodeURIComponent(JSON.stringify(s.receipt, null, 2));
      a.download = "agrogrid-v" + s.version + ".json";
      return a.click();
    }
    case "Reset":
      if (!confirm("Reset the shared simulation to the original morning?"))
        return;
      page = "Trip planner";
      break;
    case "Accept":
    case "Decline": {
      const p = s.options[0];
      if (
        !confirm(
          type +
            " " +
            s.lot.kg +
            " kg to Mandi " +
            p.id +
            " for estimated " +
            money(p.net) +
            " after " +
            money(p.fee) +
            " freight?",
        )
      )
        return;
      return sync({ type });
    }
    default:
      return sync({ type });
  }
  if (type === "Reset") return sync({ type });
  render();
});
sync();
setInterval(() => {
  if (s && !busy && navigator.onLine) sync(null, true);
}, 4000);
window.addEventListener("online", () => sync());
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
