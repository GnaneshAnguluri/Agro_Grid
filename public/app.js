import { map } from "./map.js";
import {
  places,
  tr,
  trStage,
  placeName,
  personName,
  roadLabel,
} from "./i18n.js";
let s,
  role = "Coordinator",
  page = "Trip planner",
  focusId = "",
  timer,
  zoom = 1,
  lang = localStorage.getItem("lang") === "hi" ? "hi" : "en",
  mapMode = navigator.onLine ? "osm" : "svg",
  osmFailed = false,
  osmMap = null,
  leafletPromise = null;
document.documentElement.lang = lang;
const app = document.querySelector("#app"),
  dialog = document.querySelector("dialog");
const roles = ["Coordinator", "Asha", "Imran", "Meera", "Driver", "Market"];
const admin = () => role === "Coordinator",
  editable = () => ["Draft", "Awaiting approval", "Ready"].includes(s.stage);
const t = (text) => tr(lang, text);
const pName = (id) => placeName(id, lang);
const fName = (name) => personName(name, lang);
const rLabel = (edge) => roadLabel(edge, lang);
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
const select = (name, title, v, list, labels = {}) =>
  `<label>${title}<select name="${name}">${list.map((x) => `<option value="${esc(x)}" ${v === x ? "selected" : ""}>${esc(labels[x] || x)}</option>`).join("")}</select></label>`;
const check = (name, label, on) =>
  `<label class="tick"><input type="checkbox" name="${name}" ${on ? "checked" : ""}> ${label}</label>`;
const form = (type, content, label = t("Save changes")) =>
  `<form data-type="${type}">${content}<button class="primary">${label}</button></form>`;
const panel = (title, body, extra = "") =>
  `<section><div class="head"><h2>${title}</h2>${extra}</div>${body}</section>`;
const note = (tHtml) => `<div class="note">${tHtml}</div>`;
function modal(title, content) {
  document.body.append(document.querySelector("#toast"));
  dialog.innerHTML = `<div class="head"><h2>${title}</h2>${btn("Close", "×", "plain")}</div><article>${content}</article>`;
  dialog.showModal();
}
function toast(msg) {
  const el = document.querySelector("#toast");
  (dialog.open ? dialog : document.body).append(el);
  el.textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => (el.textContent = ""), 4500);
}
dialog.addEventListener("close", () =>
  document.body.append(document.querySelector("#toast")),
);
function ensureLeaflet() {
  if (window.L) return Promise.resolve(true);
  if (osmFailed || !navigator.onLine) return Promise.resolve(false);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.append(css);
    const sc = document.createElement("script");
    sc.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    const fail = () => {
      osmFailed = true;
      leafletPromise = null;
      resolve(false);
    };
    const timerId = setTimeout(fail, 5000);
    sc.onload = () => {
      clearTimeout(timerId);
      resolve(!!window.L);
    };
    sc.onerror = () => {
      clearTimeout(timerId);
      fail();
    };
    document.head.append(sc);
  });
  return leafletPromise;
}
function mountOsmMap(state, plan) {
  const el = document.querySelector("#osm-map");
  if (!el) return;
  if (!window.L) {
    ensureLeaflet().then((ok) => {
      if (ok && mapMode === "osm") render();
      else {
        osmFailed = true;
        mapMode = "svg";
        render();
      }
    });
    return;
  }
  const L = window.L;
  osmMap = L.map(el, { zoomControl: false, attributionControl: true });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: "© OpenStreetMap",
  }).addTo(osmMap);
  const coords = [];
  for (const [edge, mins] of Object.entries(state.roads)) {
    const [u, v] = edge.match(/[A-Z]\d?/g);
    const p1 = places[u],
      p2 = places[v];
    if (!p1 || !p2) continue;
    const closed = state.closed.includes(edge);
    const on = !!(plan.stops?.length && plan.path?.includes(edge));
    L.polyline(
      [
        [p1.lat, p1.lng],
        [p2.lat, p2.lng],
      ],
      {
        color: closed ? "#cd4437" : on ? "#08794f" : "#64756e",
        weight: on ? 6 : 3,
        opacity: on || closed ? 0.92 : 0.65,
        dashArray: on && !closed ? null : "7 6",
      },
    )
      .bindTooltip(`${rLabel(edge)} · ${mins} ${lang === "hi" ? "मिनट" : "min"}`)
      .addTo(osmMap);
  }
  const tooltipDir = {
    D: ["bottom", [0, 6]],
    P1: ["left", [-8, 0]],
    P2: ["right", [8, 0]],
    P3: ["top", [0, -8]],
    A: ["right", [8, 0]],
    B: ["right", [8, 0]],
    C: ["left", [-8, 0]],
    X: ["top", [0, -6]],
    Y: ["top", [0, -6]],
  };
  for (const [k, info] of Object.entries(places)) {
    coords.push([info.lat, info.lng]);
    const farm = k.startsWith("P"),
      market = "ABC".includes(k),
      active = k === plan.id && !plan.reason;
    const farmers = farm
      ? state.lots
          .filter((l) => l.node === k)
          .map((l) => fName(l.name))
          .join(", ")
      : "";
    const label = farm
      ? farmers
        ? `${farmers} · ${pName(k)}`
        : pName(k)
      : pName(k);
    const marker = L.circleMarker([info.lat, info.lng], {
      radius: "XY".includes(k) ? 6 : 9,
      color: "#ffffff",
      weight: 2.5,
      fillColor: market
        ? active
          ? "#f7ad32"
          : "#465960"
        : farm
          ? "#08794f"
          : "#203b34",
      fillOpacity: 1,
    }).addTo(osmMap);
    const [dir, offset] = tooltipDir[k] || ["bottom", [0, 6]];
    marker.bindTooltip(esc(label), {
      permanent: !"XY".includes(k),
      direction: dir,
      offset,
    });
    if (market) {
      marker.on("click", () => {
        focusId = k;
        render();
      });
    }
  }
  if (coords.length) osmMap.fitBounds(coords, { padding: [28, 28] });
}
let busy = false,
  syncSeq = 0,
  getAbort;
function offline() {
  if (osmMap) {
    osmMap.remove();
    osmMap = null;
  }
  const cached = readStorage("lot:" + role);
  const draft = readStorage(role);
  app.innerHTML =
    '<main class="narrow">' +
    panel(
      t("Offline · Simulation"),
      "<article>" +
        t(
          "Choose a previously opened farmer profile to save a harvest draft. Reconnect for current terms.",
        ) +
        (draft ? note(t("Draft saved on device")) : "") +
        "<p>" +
        roles
          .slice(1, 4)
          .map((n) => btn("role:" + n, esc(fName(n))))
          .join(" ") +
        "</p>" +
        (cached
          ? btn(
              "Lot",
              lang === "hi"
                ? esc(fName(role)) + " की उपज संपादित करें"
                : "Edit " + esc(role) + " harvest",
            )
          : "") +
        btn("Refresh", t("Retry")) +
        "</article>",
    ) +
    "</main>";
  s = { lot: cached, offline: true };
}
async function sync(action, background = false) {
  const actor = role;
  if (action && busy) return;
  if (action && s?.offline)
    return toast(t("Reconnect to submit. Use Save draft on device."));
  if (action && !s) return toast(t("Loading trip state…"));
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
      toast(t(data?.error || "Request failed"));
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
      toast(t(action.type) + " · " + t("Saved"));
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
    toast(t("Offline · reconnect to refresh or confirm changes"));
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
  const kgUnit = lang === "hi" ? "किग्रा" : "kg";
  const rows = s.lots
    .map((l) => {
      const a = p.shares[l.name];
      const soloNet = 2 * Math.round(l.kg * 1000) - Math.round(l.solo * 100);
      return `<tr><td><b class="avatar">${esc(fName(l.name)[0])}</b> ${esc(fName(l.name))}</td><td>${esc(pName(l.node))} · ${esc(t(l.landmark))}</td><td>${l.kg} ${kgUnit}</td><td>${money(soloNet)}</td><td>${a && ok ? money(a.fee) : "—"}</td><td><b>${a && ok ? money(a.net) : "—"}</b> ${a && ok && a.net < a.solo ? t("⚠ Below solo") : ""}</td><td>${a ? esc(t(s.decisions[l.name] || "Pending")) : t("Excluded")}</td><td>${btn("role:" + esc(l.name), t("Review →"), "plain")}</td></tr>`;
    })
    .join("");
  const freeTruckKg =
    (Math.round(s.capacity * 1000) - Math.round(p.kg * 1000)) / 1000;
  const useOsm = mapMode === "osm" && !osmFailed && navigator.onLine;
  const mapView = useOsm
    ? `<div class="canvas"><div id="osm-map" class="osm-map"></div><aside>${btn("Plus", "+")}${btn("Minus", "−")}</aside></div>`
    : `<div class="canvas"><div class="drawing" style="width:${zoom * 100}%">${map(s, plan, lang)}</div><aside>${btn("Plus", "+")}${btn("Minus", "−")}</aside></div>`;
  const route = `${mapView}<div class="legend"><span>● ${t("Legend pickup")}</span><span>◆ ${t("Mandi")}</span><span>━ ${t("Route to")} ${esc(pName(plan.id))}</span><span>┄ ${t("Other road")}</span></div><div class="line">${plan.stops?.length ? [pName("D") + " " + clock(s.depart), ...plan.stops.map((l) => esc(fName(l.name)) + " (" + esc(pName(l.node)) + ") " + clock(l.time)), esc(pName(plan.id)) + " " + clock(plan.eta)].join(" → ") : t("No route available")}</div>`;
  const farmerCount = Object.keys(p.shares).length;
  const harvestSub =
    lang === "hi"
      ? `${farmerCount} किसान · टमाटर`
      : `${farmerCount} farmers · Tomatoes`;
  const truckSub =
    lang === "hi"
      ? `${s.capacity.toLocaleString("en-IN")} में से ${freeTruckKg} किग्रा खाली`
      : `${freeTruckKg} kg free of ${s.capacity.toLocaleString("en-IN")}`;
  const netLabel =
    lang === "hi"
      ? `शुद्ध आय · ${ok ? pName(p.id) : "—"}`
      : `Net · ${ok ? pName(p.id) : "—"}`;
  const netSub = ok
    ? lang === "hi"
      ? `${money(p.freight * 100)} भाड़े के बाद`
      : `After ${money(p.freight * 100)} freight`
    : t(p.reason);
  const soloSub =
    lang === "hi"
      ? `${money(solo)} अकेले का आधार`
      : `${money(solo)} solo baseline`;
  const roadBtn = btn(
    "Roads",
    icon("road") +
      t("Road status") +
      (s.closed.length
        ? " · " + s.closed.length + (lang === "hi" ? " बंद" : " closed")
        : ""),
  );
  const modeBtn = btn(
    "MapMode",
    useOsm ? t("Schematic") : t("Live map"),
    "plain",
  );
  return `${s.issue ? note(esc(t(s.issue)) + (lang === "hi" ? " · जारी रखने से पहले मूल सड़क स्थिति बहाल करें और वजन पुनः जांचें।" : " · Restore original road conditions and recheck weights before resuming.")) : ""}${s.change ? note(esc(t(s.change)) + " · v" + s.version) : ""}${s.reports.length ? note(t("Review pending road reports in Road status.")) : ""}
 <div class="stats">${stat("box", t("Total harvest"), p.kg.toLocaleString("en-IN") + " " + kgUnit, harvestSub)}
 ${stat("truck", t("Truck utilization"), load + "%", truckSub)}
 ${stat("wallet", netLabel, ok ? money(p.net) : "—", netSub)}
 ${stat("trend", t("Gain vs solo"), ok ? (p.net >= solo ? "+" : "") + money(p.net - solo) : "—", soloSub)}</div>
 <div class="grid">${panel(icon("map") + t("Route overview"), route, `<div class="map-actions">${modeBtn}${roadBtn}</div>`)}
 ${panel(
   icon("shop") + t("Market comparison"),
   `<div class="cards">${!ok ? `<b>${t("No feasible trip")}</b>` : ""}${s.plans.map((o) => `<button class="offer ${plan.id === o.id ? "chosen" : ""}" data-action="market:${o.id}"><span><b>${esc(pName(o.id))}</b> ${o.id === p.id && ok ? `<em>${t("Best net")}</em>` : ""}<strong>${o.reason ? t("Excluded") : money(o.net)}</strong></span><span>₹${o.price}/${kgUnit} · ${money(o.freight * 100)} ${lang === "hi" ? "भाड़ा" : "freight"} <b>${o.reason ? esc(t(o.reason)) : clock(o.eta) + " ETA"}</b></span></button>`).join("")}
 ${btn("Details", t("View comparison details →"), "plain")}
 ${s.stage === "Draft" ? btn("Propose", (lang === "hi" ? `${pName(p.id)} प्रस्ताव स्वीकृति के लिए भेजें ` : `Send ${pName(p.id)} for approval `) + icon("arrow"), "primary", !ok) : s.stage === "Ready" ? btn("Dispatch", t("Dispatch truck"), "primary", !!s.reports.length) : s.stage === "Delivered" ? btn("Sale", t("Record sale"), "primary") : s.stage === "Paused" ? btn("Resume", t("Resume original trip"), "primary") : s.stage === "Closed" ? note((lang === "hi" ? "रसीद " : "Receipt ") + esc(s.sale.slip)) : btn("role:Driver", s.stage === "Dispatched" ? t("Open driver view") : s.confirmed ? t("Driver confirmed · Awaiting farmers") : t("Open driver confirmation"), "primary")}</div>`,
   `<small>${t("By net proceeds")}</small>`,
 )}</div>
 ${panel(icon("people") + t("Farmer breakdown"), `<div class="scroll"><table><thead><tr>${["Farmer", "Pickup", "Harvest", "Solo net", "Freight share", "Estimated net", "Approval", ""].map((h) => "<th>" + (h ? t(h) : "") + "</th>").join("")}</tr></thead><tbody>${rows}</tbody></table></div>`, btn("Settings", t("Manage lots"), "plain", !editable()))}`;
}
function markets() {
  const kgUnit = lang === "hi" ? "किग्रा" : "kg";
  return s.offers
    .map((o) =>
      panel(
        `${pName(o.id)} (${o.id})`,
        `<article>${lang === "hi" ? `टमाटर · ग्रेड ${o.grade} · ₹${o.price}/${kgUnit} · ${o.capacity} ${kgUnit} उपलब्ध` : `Tomatoes · Grade ${o.grade} · ₹${o.price}/kg · ${o.capacity} kg available`}<p>${clock(o.open)} – ${clock(o.cut)} IST · ${t("Buyer simulation")} · ${!o.verified ? t("Unconfirmed") : s.depart > o.cut ? t("Expired") : t("Confirmed 06:45")}</p></article>`,
        admin()
          ? btn("role:Market", t("Market operator"))
          : btn("Edit:" + o.id, t("Edit offer"), "", !editable()),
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
  const kgUnit = lang === "hi" ? "किग्रा" : "kg";
  return panel(
    esc(fName(role)) +
      " · " +
      l.kg +
      " " +
      (lang === "hi" ? "किग्रा टमाटर" : "kg tomatoes"),
    `<article>${esc(pName(l.node))} · ${esc(t(l.landmark))} · ${lang === "hi" ? "तैयार" : "Ready"} ${clock(l.ready)} · ${t("Grade")} ${esc(l.grade)}
 ${draft ? note(t("Draft saved on device")) : ""}${s.change ? note(esc(t(s.change))) : ""}
 ${
   !l.selected || p.reason
     ? t("No eligible trip for this lot")
     : `<h2>${esc(pName(p.id))} · ${lang === "hi" ? "अनुमानित राशि" : "Estimated proceeds"}</h2><h1>${money(p.net)}</h1>${Number.isFinite(diff) && diff ? note(money(Math.abs(diff)) + (lang === "hi" ? (diff < 0 ? " पिछले प्रस्ताव से कम" : " पिछले प्रस्ताव से अधिक") : (diff < 0 ? " less" : " more") + " than previous proposal")) : ""}
 <p>${l.kg} ${kgUnit} × ₹${p.price} = ${money(p.net + p.fee)} ${lang === "hi" ? "कुल मूल्य" : "gross"}</p><p>${lang === "hi" ? "वजन के अनुसार भाड़ा हिस्सा" : "Your freight share by weight"} · ${money(p.fee)}</p><p>${lang === "hi" ? "अकेले बेचने का अनुमान" : "Solo estimate"} · ${money(p.solo)} ${p.net < p.solo ? t("⚠ Shared trip pays less") : ""}</p>
 <p>${lang === "hi" ? "पहुँच" : "Arrival"} ${clock(p.eta)} · ${t("Cutoff")} ${clock(p.cut)}</p>
 ${s.stage === "Awaiting approval" && !s.decision ? btn("Accept", lang === "hi" ? "स्वीकार करें" : "Accept / स्वीकार करें", "primary") + " " + btn("Decline", lang === "hi" ? "मना करें" : "Decline / मना करें") : esc(s.decision ? t(s.decision) : t("Waiting for proposal"))}
 <h3>${t("All offers")}</h3>${s.options.map((o) => esc(pName(o.id)) + " · " + esc(o.reason ? t(o.reason) : money(o.net))).join("<br>")}`
 }
 ${r ? `<h3>${lang === "hi" ? "रसीद" : "Receipt"} · v${r.version}</h3>${r.actual != null ? (lang === "hi" ? `वास्तविक ${money(r.actual)} · ${r.accepted} किग्रा स्वीकृत · ${esc(r.slip)}` : `Actual ${money(r.actual)} · ${r.accepted} kg accepted · ${esc(r.slip)}`) : t("Estimate only · No sale slip")}<p>${esc(r.ref)}</p>${btn("Download", t("Download JSON"))} ${btn("Verify", t("Verify receipt"))}` : ""}</article>`,
    btn("Lot", t("Edit harvest"), "", !editable()),
  );
}
function driver() {
  const next = s.stops.find((l) => !s.picked[l.name]);
  const pending = getPendingRoads();
  const kgUnit = lang === "hi" ? "किग्रा" : "kg";
  return panel(
    t("Driver · Truck 01"),
    `<article>${pending.map((edge) => note((lang === "hi" ? "न भेजी गई सड़क रिपोर्ट " : "Unsent road report ") + esc(rLabel(edge)) + " · " + btn("Report:" + esc(edge), t("Retry report")))).join("")}${s.issue ? note(esc(t(s.issue))) : ""}${s.reports.length ? note((lang === "hi" ? "लंबित रिपोर्ट · " : "Pending reports · ") + esc(s.reports.map(rLabel).join(", "))) : ""}
 ${s.stage === "Draft" ? t("Awaiting assignment") : `<h3>${esc(pName("D"))} ${clock(s.depart)} → ${esc(pName(s.id))} ${clock(s.eta)}</h3>${s.stops.map((l) => `<p>${s.picked[l.name] ? "✓" : clock(l.time)} · ${esc(fName(l.name))} · ${esc(pName(l.node))} (${esc(t(l.landmark))}) · ${l.kg} ${kgUnit}</p>`).join("")}`}
 ${s.stage === "Awaiting approval" && !s.confirmed ? btn("Confirm", t("Confirm availability"), "primary") : s.stage === "Dispatched" && !s.reports.length ? (next ? form("Pickup", field("kg", esc(fName(next.name)) + (lang === "hi" ? " · लादा गया वजन (किग्रा)" : " · Loaded kg"), next.kg, "number", 0.001, 0.001), t("Confirm pickup")) : btn("Deliver", t("Confirm delivery"), "primary")) : s.confirmed ? t("Driver confirmed") : ""}</article>`,
    btn("Roads", t("Report blockage")),
  );
}
function render() {
  if (osmMap) {
    osmMap.remove();
    osmMap = null;
  }
  const tabs = {
    "Trip planner": "map",
    Markets: "shop",
    "Cold storage": "snow",
    Activity: "activity",
  };
  const roleLabel = (n) => {
    if (n === "Coordinator") return t("Coordinator");
    if (n === "Driver") return t("Driver");
    if (n === "Market") return t("Market");
    return `${fName(n)} · ${t("Farmer")}`;
  };
  const freeCold = (1500000 - Math.round((s.storage?.reserved ?? 0) * 1000)) / 1000;
  const coldCopy =
    lang === "hi"
      ? `सिमुलेटेड शीत भंडारण · 1,500 किग्रा में से ${freeCold} किग्रा खाली। यह यात्रा मूल्य और प्रेषण से अलग है।`
      : `Simulated holding space · ${freeCold} kg free of 1,500 kg. Separate from trip pricing and dispatch.`;
  app.innerHTML = `<header><div class="bar"><div class="logo"><i>${icon("leaf")}</i>AgroGrid</div><nav>${
    admin()
      ? Object.entries(tabs)
          .map(([n, i]) =>
            btn("page:" + n, icon(i) + t(n), page === n ? "active" : ""),
          )
          .join("")
      : btn("role:Coordinator", t("← Coordinator"))
  }</nav><div class="user">${btn("Lang", lang === "hi" ? "English" : "हिन्दी", "lang-btn")}<b class="avatar">${esc(fName(role)[0])}</b><select aria-label="Demo role" id="role">${roles.map((n) => `<option value="${n}" ${n === role ? "selected" : ""}>${esc(roleLabel(n))}</option>`).join("")}</select></div></div></header>
 <main class="${admin() ? "" : "narrow"}"><div class="title"><div><div class="meta"><em>● ${t("Simulation")}</em> ${t("Lucknow–Barabanki–Unnao")} · 06:45 IST</div><h1>${admin() ? t(page) : role === "Market" ? t("Market offers") : role === "Driver" ? t("My route") : t("My harvest")} <small>${esc(trStage(lang, s.stage))}${s.version ? " · v" + s.version : ""}</small></h1></div>
 ${admin() && page === "Trip planner" ? btn("Settings", icon("sliders") + t("Trip settings"), "", !editable()) : ""}</div>
 ${!admin() ? (role === "Market" ? markets() : role === "Driver" ? driver() : farmer()) : page === "Trip planner" ? dashboard() : page === "Markets" ? markets() : page === "Cold storage" ? panel(icon("snow") + t("District cold store"), `<article>${coldCopy}${form("Storage", field("kg", t("Reserved kg"), s.storage.reserved, "number", 0.001), t("Update reservation"))}</article>`) : panel(t("Trip history"), `<article>${s.events.map((e) => `<p>v${e.v} · ${esc(t(e.user))} · ${esc(t(e.event))} · ${new Date(e.at).toLocaleTimeString()}</p>`).join("") || t("No actions yet")}</article>`, btn("Reset", t("Reset simulation")))}
 <footer>AgroGrid · ${t("Fictional data · Estimates only")} · ${navigator.onLine ? t("Synced") : t("Offline")} ${new Date().toLocaleTimeString()}</footer></main>`;
  if (
    admin() &&
    page === "Trip planner" &&
    mapMode === "osm" &&
    !osmFailed &&
    navigator.onLine
  ) {
    const p = s.p,
      plan = s.plans.find((o) => o.id === focusId) || p;
    mountOsmMap(s, plan);
  }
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
  app.innerHTML = t("Loading…");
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
      if (!navigator.onLine) return toast(t("Reconnect to verify"));
      const r = JSON.parse(a.record);
      fetch("/api/v1", { headers: { "X-Demo-Role": role } })
        .then(async (resp) => {
          if (!resp.ok) throw Error("Verify failed");
          return resp.json();
        })
        .then(({ receipt }) =>
          toast(
            receipt && sameJson(r, receipt)
              ? t("Matches latest server receipt")
              : t("Receipt does not match"),
          ),
        )
        .catch(() => toast(t("Reconnect to verify")));
    } catch {
      toast(t("Paste valid receipt JSON"));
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
    case "Lang":
      lang = lang === "hi" ? "en" : "hi";
      localStorage.setItem("lang", lang);
      document.documentElement.lang = lang;
      if (s?.offline) return offline();
      break;
    case "MapMode":
      if (mapMode === "osm") mapMode = "svg";
      else {
        osmFailed = false;
        mapMode = "osm";
      }
      break;
    case "role":
      return switchUser(id);
    case "page":
      page = id;
      break;
    case "market":
      focusId = id;
      break;
    case "Plus":
      if (mapMode === "osm" && osmMap) {
        osmMap.zoomIn();
        return;
      }
      zoom = Math.min(2, zoom + 0.25);
      break;
    case "Minus":
      if (mapMode === "osm" && osmMap) {
        osmMap.zoomOut();
        return;
      }
      zoom = Math.max(1, zoom - 0.25);
      break;
    case "Roads":
      return modal(
        t("Road status"),
        Object.entries(s.roads)
          .map(([edge, mins]) => {
            const closed = s.closed.includes(edge),
              pending = s.reports.includes(edge);
            return `<div class="road"><b>${esc(rLabel(edge))} · ${mins} ${lang === "hi" ? "मिनट" : "min"}</b> ${pending ? t("Reported") : closed ? t("Closed") : t("Open")} ${admin() ? btn("Road:" + edge, closed ? t("Reopen") : pending ? t("Confirm closure") : t("Close road")) + (pending ? btn("Dismiss:" + edge, t("Dismiss")) : "") : btn("Report:" + edge, t("Report"), "", pending || closed)}</div>`;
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
        t("Trip settings"),
        form(
          "Settings",
          `<h3>${t("Include harvests")}</h3>${s.lots.map((l) => check(l.name, esc(fName(l.name)) + " · " + l.kg + " " + (lang === "hi" ? "किग्रा" : "kg"), l.selected)).join("")}${field("depart", t("Departure IST"), s.depart, "time")}${field("capacity", t("Truck 01 · Capacity (kg)"), s.capacity, "number", 1, 1)}${check("available", t("Truck available"), s.available)}<h3>${t("Confirm quotes for this group")}</h3>${s.offers.map((o) => field(o.id, esc(pName(o.id)) + (lang === "hi" ? " · भाड़ा ₹" : " · Freight ₹"), o.freight)).join("")}`,
          t("Recalculate trip"),
        ),
      );
    case "Details":
      return modal(
        t("Market comparison"),
        s.plans
          .map(
            (o) =>
              `<h3>${esc(pName(o.id))} · ${esc(o.reason ? t(o.reason) : money(o.net))}</h3>${money(o.net + o.freight * 100)} ${lang === "hi" ? "कुल" : "gross"} − ${money(o.freight * 100)} ${lang === "hi" ? "भाड़ा" : "freight"}<br>${lang === "hi" ? "पहुँच" : "Arrival"} ${clock(o.eta)} · ${t("Cutoff")} ${clock(o.cut)} · ${o.eta != null ? o.margin + (lang === "hi" ? " मिनट अंतर" : " min margin") : t("No path")}`,
          )
          .join("") +
          note(
            t(
              "Eligible offers rank by net proceeds, then time margin and driving time. Freight is shared by weight.",
            ),
          ),
      );
    case "Edit": {
      const o = s.offers.find((o) => o.id === id);
      return modal(
        esc(pName(id)),
        form(
          "Market",
          `<input name="id" type="hidden" value="${esc(id)}">` +
            field("price", t("₹ per kg"), o.price, "number", 0.01, 0.01) +
            select("grade", t("Grade"), o.grade, ["A", "B"]) +
            field("capacity", t("Buyer capacity (kg)"), o.capacity) +
            field("open", t("Opening"), o.open, "time") +
            field("cut", t("Cutoff"), o.cut, "time") +
            check("verified", t("Buyer confirmed"), o.verified),
        ),
      );
    }
    case "Lot": {
      const l = readStorage(role) || s.lot;
      const nodeLabels = {
        P1: `${pName("P1")} (P1)`,
        P2: `${pName("P2")} (P2)`,
        P3: `${pName("P3")} (P3)`,
      };
      return modal(
        t("Tomato harvest"),
        form(
          "Harvest",
          field("kg", t("Weight (kg)"), l.kg, "number", 0.001, 0.001) +
            select("grade", t("Grade"), l.grade, ["A", "B"]) +
            field("ready", t("Ready IST"), l.ready, "time") +
            select("node", t("Pickup pin"), l.node, ["P1", "P2", "P3"], nodeLabels) +
            field("landmark", t("Landmark"), l.landmark, "text") +
            btn("Draft", t("Save draft on device")),
          t("Submit harvest"),
        ),
      );
    }
    case "Draft":
      if (el.form.reportValidity()) {
        localStorage.setItem(role, JSON.stringify(read(el.form)));
        dialog.close();
        if (s.offline) {
          offline();
          toast(t("Saved on device"));
        } else render();
      }
      return;
    case "Sale":
      return modal(
        t("Sale record"),
        form(
          "Settle",
          field("slip", t("Sale slip ID"), "", "text") +
            s.p.stops
              .map((l) =>
                field(
                  l.name,
                  esc(fName(l.name)) +
                    (lang === "hi" ? " · स्वीकृत किग्रा" : " · Accepted kg"),
                  l.kg,
                  "number",
                  0.001,
                ),
              )
              .join("") +
            field("price", t("Actual ₹ per kg"), s.p.price, "number", 0.01) +
            field("freight", t("Final freight ₹"), s.p.freight) +
            field("deductions", t("Deductions ₹"), 0) +
            `<label>${t("Disposition of any rejected produce")}<input name="remainder"></label>`,
          t("Close trip"),
        ),
      );
    case "Verify":
      return modal(
        t("Verify receipt"),
        form(
          "Verify",
          `<label>${t("Paste receipt JSON")}<textarea name="record" required></textarea></label>`,
          t("Compare"),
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
      if (!confirm(t("Reset the shared simulation to the original morning?")))
        return;
      page = "Trip planner";
      break;
    case "Accept":
    case "Decline": {
      const p = s.options[0];
      const promptMsg =
        lang === "hi"
          ? `${pName(p.id)} के लिए ${s.lot.kg} किग्रा उपज (${money(p.fee)} भाड़े के बाद अनुमानित ${money(p.net)}) — क्या आप ${type === "Accept" ? "स्वीकार" : "मना"} करते हैं?`
          : `${type} ${s.lot.kg} kg to ${pName(p.id)} for estimated ${money(p.net)} after ${money(p.fee)} freight?`;
      if (!confirm(promptMsg)) return;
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
