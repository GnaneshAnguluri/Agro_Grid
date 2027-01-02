import { Consent } from "./Consent";
import { HarvestScene } from "./HarvestScene";
import { Fleet } from "./Fleet";
import { createRoot } from "react-dom/client";
import {
  useState,
  useEffect,
  createContext,
  useContext,
  useRef,
  type ReactNode,
} from "react";
import {
  BrowserRouter,
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  Sprout,
  Truck,
  Wallet,
  Package,
  TrendingUp,
  Store,
  Users,
  SlidersHorizontal,
  LogOut,
  ArrowRight,
  Route,
  Warehouse,
  FlaskConical,
  ShieldCheck,
  Languages,
  MapPin,
  Activity,
} from "lucide-react";
import {
  api,
  drafts,
  money,
  kg,
  clock,
  type State,
  type Plan,
  type Login,
  type Lot,
} from "./client";
import { TripMap } from "./TripMap";
import { tr, trStage, placeName } from "../../public/i18n.js";
import "../../public/style.css";
import "./theme.css";
import "./workspace.css";

type Values = Record<string, any>;
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
const routes: Record<string, Record<string, string>> = {
  ops: {
    map: "Trip planner",
    trips: "Road status",
    storage: "Cold storage",
    lab: "Scenarios",
    reports: "Activity",
  },
  farmer: { lots: "My harvest", plans: "Review terms", receipts: "Receipts" },
  driver: { trips: "My route", vehicles: "Vehicle" },
  buyer: { offers: "Markets", inbound: "Inbound" },
  storage: { chambers: "Cold storage", bookings: "Bookings" },
};
const ctx = createContext(
  {} as {
    s: State;
    send: (path: string, data?: Values) => Promise<boolean>;
    say: (text: string) => void;
    lang: string;
    t: (key: string) => string;
    busy: boolean;
  },
);
const useApp = () => useContext(ctx);
const brand = (
  <div className="logo">
    <i>
      <Sprout />
    </i>
    AgroGrid
  </div>
);
function LoginPage({ demo, enter }: { demo: boolean; enter: () => void }) {
  const [user, pick] = useState("Coordinator"),
    [error, set] = useState("");
  return (
    <main className="login">
      <div className="art">
        {brand}
        <div>
          <em>Uttar Pradesh · FPO</em>
          <h1>
            One harvest.
            <br />
            One shared trip.
          </h1>
          <p>
            Plan pickups, compare mandis and see what each farmer takes home.
          </p>
        </div>
        <HarvestScene />
      </div>
      <div className="signin">
        <h1>Sign in</h1>
        <p>
          {demo
            ? "Select a simulation account to explore the morning trip."
            : "Use your organisation account."}
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const body = Object.fromEntries(
              new FormData(e.currentTarget),
            ) as Login;
            try {
              await api("login", body);
              enter();
            } catch {
              set("Check your username and password.");
            }
          }}
        >
          {demo ? (
            <label>
              Demo account
              <select
                name="username"
                value={user}
                onChange={(e) => pick(e.target.value)}
              >
                {[
                  "Coordinator",
                  "Asha",
                  "Imran",
                  "Meera",
                  "Driver",
                  "Market",
                  "Storage",
                ].map((n) => (
                  <option key={n} value={n}>
                    {n} ·{" "}
                    {["Asha", "Imran", "Meera"].includes(n)
                      ? "Farmer"
                      : n === "Market"
                        ? "Buyer"
                        : n === "Storage"
                          ? "Operator"
                          : "FPO"}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              Username
              <input name="username" required />
            </label>
          )}
          <label>
            Password
            <input
              key={user}
              name="password"
              type="password"
              autoComplete="current-password"
              required
              defaultValue={demo ? "Morning-" + user : ""}
            />
          </label>
          {demo && <small>Demo password · Morning-{user}</small>}
          {error && <p role="alert">{error}</p>}
          <button className="primary">
            Open workspace <ArrowRight />
          </button>
        </form>
        <p>
          <ShieldCheck size={16} />{" "}
          {demo ? "Simulation · Fictional records only" : "Private workspace"}
        </p>
      </div>
    </main>
  );
}
function Input({
  k,
  label,
  v,
  type = "number",
  scale = 1,
  options,
  min = 0,
  optional = false,
}: {
  k: string;
  label: string;
  v: any;
  type?: string;
  scale?: number;
  options?: string[];
  min?: number;
  optional?: boolean;
}) {
  return (
    <label className={type === "checkbox" ? "tick" : ""}>
      {label}
      {options ? (
        <select name={k} defaultValue={v}>
          {options.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      ) : type === "checkbox" ? (
        <input name={k} type="checkbox" defaultChecked={v} />
      ) : (
        <input
          required={!optional}
          name={k}
          type={type}
          data-scale={scale}
          min={type === "number" ? min : undefined}
          step={type === "time" ? 60 : 1 / scale}
          defaultValue={
            type === "time" ? clock(v) : type === "number" ? v / scale : v
          }
        />
      )}
    </label>
  );
}
function values(f: HTMLFormElement) {
  const a: Values = {};
  for (const x of Array.from(f.elements) as HTMLInputElement[])
    if (x.name)
      a[x.name] =
        x.type === "checkbox"
          ? x.checked
          : x.type === "number"
            ? Math.round(x.valueAsNumber * Number(x.dataset.scale))
            : x.type === "time"
              ? x.valueAsNumber / 60000
              : x.value;
  return a;
}
function Form({
  children,
  action,
  extra = {},
  button = "Save changes",
  custom,
}: {
  children: ReactNode;
  action?: string;
  extra?: Values;
  button?: string;
  custom?: (data: Values) => void;
}) {
  const { send, busy, t = (label: string) => label } = useApp();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const d = { ...values(e.currentTarget), ...extra };
        if (custom) custom(d);
        else send(action!, d);
      }}
    >
      {children}
      <button disabled={busy} className="primary">
        {t(button)}
      </button>
    </form>
  );
}
function Panel({
  title,
  children,
  extra,
}: {
  title: ReactNode;
  children: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <section>
      <div className="head">
        <h2>{title}</h2>
        {extra}
      </div>
      <article>{children}</article>
    </section>
  );
}

const eligible = (s: State) =>
  !s.transit && ["Draft", "Awaiting approval", "Ready"].includes(s.stage);
function Settings({ group }: { group?: string[] }) {
  const { s } = useApp(),
    driver = s.role === "driver";
  return (
    <Form
      key={group?.join()}
      action={driver ? "quotes" : "settings"}
      button={driver ? "Confirm quotes" : "Recalculate trip"}
    >
      {!driver && (
        <>
          {s.lots.map((l) => (
            <Input
              key={l.id}
              k={l.id}
              label={l.name + " · " + kg(l.g)}
              type="checkbox"
              v={group ? group.includes(l.id) : l.selected}
            />
          ))}
          <Input k="depart" label="Departure IST" type="time" v={s.depart} />
        </>
      )}
      <Input
        k="capacity"
        label={s.vehicle + " · Capacity (kg)"}
        v={s.capacity}
      />
      <Input
        k="available"
        type="checkbox"
        label="Truck available"
        v={s.available}
      />
      {["A", "B", "C"].map((id, i) => (
        <Input
          key={id}
          k={id}
          label={"Freight to " + id + " (₹)"}
          scale={100}
          v={driver ? s.quotes[id] : s.offers[i].fee}
        />
      ))}
    </Form>
  );
}
function Dashboard() {
  const { s, t, lang, send, busy } = useApp();
  const pool = useRef<HTMLDialogElement>(null);
  const [preview, focus] = useState(""),
    [edit, toggle] = useState(false),
    [group, pick] = useState<string[]>();
  const p = s.best,
    ok = !p.reason,
    solo = Object.values(p.shares).reduce((x, a) => x + a.solo, 0),
    plan = s.plans.find((x) => x.id === preview) || p;
  const stat = (icon: ReactNode, label: string, value: string, sub: string) => (
    <div className="stat">
      <i>{icon}</i>
      <div>
        {t(label)}
        <strong>{value}</strong>
        <small>{sub}</small>
      </div>
    </div>
  );
  return (
    <>
      <div className="summary">
        <div className="summary-copy">
          <div className="eyebrow">
            <Route size={15} />
            {s.stage === "Draft"
              ? "Recommended destination"
              : "Trip destination"}
          </div>
          <h2>
            {ok
              ? "Mandi " + p.id + " · " + placeName(p.id, lang)
              : "No feasible route"}
          </h2>
          <div>
            {ok ? (
              <>
                {kg(p.g)} tomatoes <span>•</span> Arrival {clock(p.eta)} IST{" "}
                <span>•</span> {p.margin} min before cutoff
              </>
            ) : (
              p.reason
            )}
          </div>
        </div>
        <HarvestScene />
      </div>
      <div className={ok && p.net < solo ? "stats negative" : "stats"}>
        {stat(
          <Package />,
          "Total harvest",
          kg(p.g),
          Object.keys(p.shares).length + " farmers · Tomatoes",
        )}
        {stat(
          <Truck />,
          "Truck utilization",
          Math.round(p.g / s.capacity / 10) + "%",
          s.vehicle + " · " + s.capacity + " kg capacity",
        )}
        {stat(
          <Wallet />,
          "Estimated net",
          ok ? money(p.net) : "—",
          ok ? money(p.fee) + " freight" : p.reason,
        )}
        {stat(
          <TrendingUp />,
          ok && p.net < solo ? "Loss vs solo" : "Gain vs solo",
          ok ? money(p.net - solo) : "—",
          money(solo) + " solo baseline",
        )}
      </div>
      {ok && s.stage === "Awaiting approval" && (
        <div className="progress-strip">
          <div>
            <strong>
              {Object.values(s.decisions).filter((d) => d === "Accept").length}{" "}
              / {Object.keys(p.shares).length} farmers approved
            </strong>{" "}
            · Driver {s.confirmed ? "confirmed" : "pending"}
          </div>
          {s.lots
            .filter((l) => s.risks[l.id] > 0 && !s.decisions[l.id])
            .map((l) => (
              <span key={l.id}>
                {l.name} · −{money(s.risks[l.id])} needs consent
              </span>
            ))}
        </div>
      )}
      {s.stage === "Review requested" && s.request_market && (
        <section className="request">
          <h2>
            Farmer review · {s.request_market.lot} requested Mandi{" "}
            {s.request_market.market}
          </h2>
          <p>
            Dispatch is paused. Compare both destinations and send a fresh
            proposal. All farmers and the driver must confirm again.
          </p>
          {[s.request_market.market, p.id].map((id) => {
            const o = s.plans.find((x) => x.id === id)!;
            return (
              <button
                key={id}
                disabled={busy || !!s.reports.length || !!o.reason}
                onClick={() => send("review-market", { market: id })}
              >
                Propose Mandi {id} · {money(o.net)} group net
              </button>
            );
          })}
        </section>
      )}
      {s.issue && (
        <div className="note">
          {s.issue} · Restore the approved route or propose a new one.
        </div>
      )}
      {s.reports.length > 0 && (
        <Link className="note" to="/ops/trips">
          Review {s.reports.length} road reports
        </Link>
      )}
      <div className="grid">
        <section>
          <TripMap s={s} p={plan} lang={lang} />
          <div className="tools">
            <Link to="/ops/trips">
              <Route /> {t("Road status")} · {s.closed.length} closed
            </Link>
            {s.demo && s.stage === "Draft" && (
              <button
                className="pool-button"
                onClick={() => pool.current?.showModal()}
              >
                <Users />
                Auto-pool
              </button>
            )}
            <button disabled={!eligible(s)} onClick={() => toggle(!edit)}>
              <SlidersHorizontal />
              {t("Trip settings")}
            </button>
          </div>
        </section>
        <section>
          <div className="head">
            <h2>
              <Store />
              {t("Market comparison")}
            </h2>
            <small>By net proceeds</small>
          </div>
          <div className="cards">
            {!ok && <b>No feasible trip</b>}
            {s.plans.map((o) => (
              <button
                key={o.id}
                className={"offer " + (o.id === plan.id ? "chosen" : "")}
                onClick={() => focus(o.id)}
              >
                <span>
                  <b>Mandi {o.id}</b>
                  {!o.reason && o.id === s.plans[0].id && (
                    <em>{t("Best net")}</em>
                  )}
                  {ok && o.id === p.id && o.id !== s.plans[0].id && (
                    <em>Proposed</em>
                  )}
                  <strong>{o.reason ? "Excluded" : money(o.net)}</strong>
                </span>
                <span>
                  {money(o.rate)}/kg · {money(o.fee)} freight{" "}
                  <b>{o.reason || clock(o.eta) + " ETA"}</b>
                </span>
              </button>
            ))}
            <details>
              <summary>Compare costs and windows</summary>
              {s.plans.map((o) => (
                <p key={o.id}>
                  {o.id} · {money(o.net + o.fee)} gross − {money(o.fee)} freight
                  · {clock(o.eta)} / {clock(o.cut)} ·{" "}
                  {o.reason || o.margin + " min spare"}
                </p>
              ))}
            </details>
            {s.hold && s.hold * 1000 <= Date.now() ? (
              <button className="primary" onClick={() => send("renew")}>
                Renew proposal
              </button>
            ) : s.stage === "Draft" ? (
              <button
                className="primary"
                disabled={!ok || busy}
                onClick={() =>
                  send("plans", {
                    lot_ids: Object.keys(p.shares),
                    vehicle_id: s.vehicle,
                    depart_at: s.day + "T" + clock(s.depart) + ":00+05:30",
                  })
                }
              >
                Send Mandi {p.id} for approval <ArrowRight />
              </button>
            ) : s.stage === "Ready" ? (
              <button
                className="primary"
                disabled={!!s.reports.length || busy || !navigator.onLine}
                onClick={() => send("trips/TR1/dispatch")}
              >
                Dispatch truck
              </button>
            ) : s.stage === "Paused" ? (
              <>
                {s.locked && (
                  <button onClick={() => send("resume")}>
                    Resume approved trip
                  </button>
                )}
                <Form action="reroute" button="Propose a revised route">
                  <Input
                    k="restart"
                    type="time"
                    label="Restart at last confirmed stop"
                    v={Math.max(
                      s.depart,
                      ...p.stops
                        .filter((l) => s.picked[l.id])
                        .map((l) => l.time + 5),
                    )}
                  />
                </Form>
              </>
            ) : (
              <em>
                {s.stage} · Driver {s.confirmed ? "confirmed" : "pending"}
              </em>
            )}
          </div>
        </section>
      </div>
      <dialog ref={pool} className="pool-dialog" aria-label="Pool comparison">
        <div className="head">
          <h2>Choose a shared truck</h2>
          <button
            aria-label="Close comparison"
            onClick={() => pool.current?.close()}
          >
            ×
          </button>
        </div>
        <article>
          <p>
            Best feasible group per available truck, ranked by added proceeds
            over solo trips. Applying a group updates the draft only.
          </p>
          {!s.matches.length && (
            <p>
              No feasible pool. Check road status, offer windows and truck
              availability.
            </p>
          )}
          {s.matches
            .filter(
              (m, i, list) =>
                list.findIndex((x) => x.vehicle === m.vehicle) === i,
            )
            .map((m, index) => {
              const names = s.lots
                .filter((l) => m.ids.includes(l.id))
                .map((l) => l.name);
              return (
                <div className="match-card" key={m.vehicle}>
                  <div>
                    <b>
                      {m.vehicle} · Mandi {m.market}
                    </b>
                    {!index && m.gain > 0 && <em>Highest gain</em>}
                  </div>
                  <h3>{names.join(", ")}</h3>
                  <progress value={m.g} max={m.capacity * 1000} />
                  <small>
                    {kg(m.g)} of {m.capacity} kg · {money(m.fee)} freight
                  </small>
                  <p>
                    {money(m.gain)} {m.gain < 0 ? "loss" : "gain"} vs solo ·{" "}
                    {s.lots.length - names.length} outside this trip
                  </p>
                  <button
                    className="primary"
                    disabled={busy || !navigator.onLine}
                    onClick={async () => {
                      if (await send("match", m)) pool.current?.close();
                    }}
                  >
                    Apply {m.vehicle} to draft
                  </button>
                </div>
              );
            })}
        </article>
      </dialog>
      {edit && eligible(s) && (
        <Panel
          title="Load & freight"
          extra={<button onClick={() => toggle(false)}>Close</button>}
        >
          <div className="split">
            <Settings group={group} />
            <div>
              <h3>Suggested groups</h3>
              <small>
                All feasible subsets ranked by gain over solo. Review the quote
                before saving.
              </small>
              {s.groups.map((g) => (
                <p key={g.ids.join()}>
                  <button onClick={() => pick(g.ids)}>
                    {g.ids.join(" + ")} · {kg(g.g)} → {g.market} ·{" "}
                    {money(g.gain)}
                  </button>
                </p>
              ))}
            </div>
          </div>
        </Panel>
      )}
      <section>
        <div className="head">
          <h2>
            <Users />
            {t("Farmer breakdown")}
          </h2>
          <small>Freight by weight</small>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Farmer",
                  "Pickup",
                  "Harvest",
                  "Solo net",
                  "Freight share",
                  "Estimated net",
                  "Approval",
                ].map((x) => (
                  <th key={x}>{t(x)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.lots.map((l) => {
                const a = p.shares[l.id];
                return (
                  <tr key={l.id}>
                    <td>
                      <b className="avatar">{l.name[0]}</b>
                      {l.name}
                    </td>
                    <td>{l.landmark}</td>
                    <td>{kg(l.g)}</td>
                    <td>{money(l.g * 2 - l.solo * 100)}</td>
                    <td>{a && ok ? money(a.fee) : "—"}</td>
                    <td>
                      {a && ok
                        ? money(a.net) + (a.net < a.solo ? " ⚠ Below solo" : "")
                        : "—"}
                    </td>
                    <td>
                      <span className={"badge " + (s.decisions[l.id] || "")}>
                        {a
                          ? s.decisions[l.id] ||
                            (s.stage === "Draft" ? "Draft" : "Pending")
                          : "Excluded"}
                      </span>
                      {ok && s.risks[l.id] > 0 && (
                        <small className="loss-line">
                          −{money(s.risks[l.id])} ·{" "}
                          {s.decisions[l.id] === "Accept"
                            ? "Acknowledged"
                            : "Review loss"}
                        </small>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      {s.stage === "Delivered" && (
        <Panel title="Reconcile delivery">
          <Form action="trips/TR1/delivery" button="Close trip">
            <Input k="slip" label="Sale slip ID" type="text" v="" />
            {s.received != null && <b>Buyer accepted {kg(s.received)}</b>}
            {p.stops.map((l) => (
              <div className="split" key={l.id}>
                <Input
                  k={l.id}
                  label={l.name + " · Accepted kg"}
                  scale={1000}
                  v={l.g}
                />
                <Input
                  k={l.id + "_quality"}
                  label="Quality loss kg"
                  scale={1000}
                  v={0}
                />
              </div>
            ))}
            <Input k="rate" label="Actual ₹/kg" scale={100} v={p.rate} />
            <Input k="fee" label="Final freight ₹" scale={100} v={p.fee} />
            <Input k="deductions" label="Deductions ₹" scale={100} v={0} />
            <Input
              k="remainder"
              label="Where any returned produce went"
              type="text"
              optional
              v=""
            />
          </Form>
        </Panel>
      )}
      {s.stage === "Closed" &&
        Object.entries(s.receipts).map(([id, r]) => (
          <Panel key={id} title={id + " · Actual " + money(r.actual!)}>
            {r.dispute ? (
              <Form
                action="adjust"
                extra={{ lot: id }}
                button="Issue linked adjustment"
              >
                <b>{r.dispute}</b>
                <Input
                  k="delta"
                  label="Correction ₹"
                  scale={100}
                  min={-100000}
                  v={0}
                />
                <Input k="evidence" type="text" label="Evidence" v="" />
              </Form>
            ) : (
              "Sale slip " + r.slip
            )}
          </Panel>
        ))}
    </>
  );
}

function Harvest({
  lot,
  actor,
  offline = false,
}: {
  lot: Lot;
  actor: string;
  offline?: boolean;
}) {
  const { send } = useApp();
  const [draft, set] = useState<Values>();
  useEffect(() => {
    drafts.then((db) => db.get("drafts", actor)).then(set);
  }, [actor]);
  async function save(data: Values, submit: boolean) {
    const db = await drafts;
    const id =
      draft && Object.entries(data).every(([k, v]) => draft[k] === v)
        ? draft.request_id
        : crypto.randomUUID();
    const record = { ...data, request_id: id };
    await db.put("drafts", record, actor);
    set(record);
    if (submit && (await send("lots", record))) {
      await db.delete("drafts", actor);
      set(undefined);
    }
  }
  const v = draft || lot;
  return (
    <Form
      key={draft?.request_id || actor}
      custom={(d) => save(d, !offline)}
      button={offline ? "Save on device" : "Submit harvest"}
    >
      {draft && <em>Saved on device · Unsubmitted</em>}
      <Input k="crop" label="Crop" options={["Tomato"]} v="Tomato" />
      <Input
        k="weight_g"
        label="Weight (kg)"
        scale={1000}
        min={0.001}
        v={draft?.weight_g ?? lot.g}
      />
      <Input k="grade" label="Grade" v={v.grade} options={["A", "B"]} />
      <Input
        k="node"
        label="Pickup pin"
        v={v.node}
        options={["P1", "P2", "P3"]}
      />
      <Input k="ready" type="time" label="Ready IST" v={v.ready} />
      <Input k="landmark" label="Landmark" v={v.landmark} type="text" />
      {!offline && (
        <button
          type="button"
          onClick={(e) => {
            const f = e.currentTarget.form!;
            if (f.reportValidity()) save(values(f), false);
          }}
        >
          Save draft on device
        </button>
      )}
    </Form>
  );
}
function Farmer({ page }: { page: string }) {
  const { s, send, say, lang, busy } = useApp(),
    l = s.lot,
    r = s.receipt;
  if (page === "receipts")
    return (
      <Panel title="Personal receipt">
        {!r ? (
          "No decision on this version."
        ) : (
          <>
            <h3>
              {r.decision === "Request"
                ? "Requested Mandi " + r.requested_market
                : r.decision + " · Mandi " + r.market}{" "}
              · v{r.version}
            </h3>
            <p>
              Estimate {money(r.net)} · {kg(r.g)}
            </p>
            <p className="reference">{r.ref}</p>
            {r.loss_acknowledged && (
              <p className="risk">
                You acknowledged a reduction of {money(r.loss_paise!)} before
                accepting this trip.
              </p>
            )}
            {r.actual != null ? (
              <>
                <h2>
                  Actual {money(r.actual)} · {money(r.actual - r.net)} vs
                  estimate
                </h2>
                <p>
                  {kg(r.accepted_g)} × {money(r.actual_rate)} less{" "}
                  {money(r.charges)} charges · {kg(r.quality_loss_g)} quality
                  loss · {kg(r.returned_g)} returned · Slip {r.slip}
                </p>
                {r.history?.map((h, i) => (
                  <p key={i}>
                    Correction {money(h.delta)} · {h.evidence}
                  </p>
                ))}
              </>
            ) : (
              <p>Estimate only · No sale slip</p>
            )}
            <a
              download="receipt.json"
              href={
                "data:application/json," +
                encodeURIComponent(JSON.stringify(r, null, 2))
              }
            >
              Download JSON
            </a>{" "}
            <button
              onClick={async () => {
                try {
                  const copy = await api("receipts/" + r.ref);
                  say(
                    JSON.stringify(copy) === JSON.stringify(r)
                      ? "Server record matches"
                      : "Record changed",
                  );
                } catch {
                  say("Cannot verify this receipt");
                }
              }}
            >
              Verify with server
            </button>
            {r.actual != null &&
              (r.dispute ? (
                <p>Under review · {r.dispute}</p>
              ) : (
                <Form action="dispute" button="Flag discrepancy">
                  <Input k="reason" label="Discrepancy" v="" type="text" />
                </Form>
              ))}
          </>
        )}
      </Panel>
    );
  return (
    <>
      <Panel title={l.name + " · " + kg(l.g) + " tomatoes"}>
        <small>
          {l.id} · {l.landmark} · {clock(l.ready)} · Grade {l.grade}{" "}
          {s.picked ? "· Picked up" : ""}
        </small>
        <Consent s={s} send={send} lang={lang} busy={busy} key={s.version} />
      </Panel>
      {page === "lots" && eligible(s) && (
        <Panel title="Edit harvest">
          <Harvest lot={l} actor={s.user} />
        </Panel>
      )}
    </>
  );
}
function Roads() {
  const { s, send, lang } = useApp(),
    driver = s.role === "driver";
  return (
    <Panel title="Road network">
      {Object.entries(s.roads).map(([edge, time]) => {
        const closed = s.closed.includes(edge),
          pending = s.reports.includes(edge);
        return (
          <div className="road" key={edge}>
            <div>
              <b>
                {edge.match(/[A-Z]\d?/g)?.join("–")} · {time} min
              </b>
              <br />
              <small>
                {edge
                  .match(/[A-Z]\d?/g)
                  ?.map((k) => placeName(k, lang))
                  .join(" → ")}
              </small>
            </div>
            <em>{pending ? "Pending review" : closed ? "Closed" : "Open"}</em>
            {driver ? (
              <button
                disabled={
                  pending || closed || ["Delivered", "Closed"].includes(s.stage)
                }
                onClick={() => send("roads/" + edge + "/reports")}
              >
                Report
              </button>
            ) : (
              <>
                <button
                  disabled={["Delivered", "Closed"].includes(s.stage)}
                  onClick={() => send("road", { edge })}
                >
                  {closed
                    ? "Reopen"
                    : pending
                      ? "Confirm closure"
                      : "Close road"}
                </button>
                {pending && (
                  <button onClick={() => send("road", { edge, dismiss: true })}>
                    Dismiss
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}
    </Panel>
  );
}
function Driver({ page }: { page: string }) {
  const { s, send, say } = useApp(),
    next = s.assigned.find((l) => !s.picked[l.id]);
  const [track, set] = useState(false);
  useEffect(() => {
    if (!track || s.stage !== "Dispatched") return;
    const id = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) =>
        api(
          "trips/TR1/positions",
          {
            vehicle_id: s.vehicle,
            measured: timestamp / 1000,
            lat: coords.latitude,
            lng: coords.longitude,
            accuracy: coords.accuracy,
          },
          s.csrf,
        ).catch(() => say("Position update failed")),
      () => {
        set(false);
        say("Location unavailable");
      },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [track, s.stage]);
  if (page === "vehicles")
    return (
      <Panel title={s.vehicle + " · Vehicle and rates"}>
        {eligible(s) ? <Settings /> : "Trip released · Quotes locked"}
      </Panel>
    );
  return (
    <>
      <Panel
        title={
          s.vehicle +
          " · " +
          (s.market ? "Mandi " + s.market : "Awaiting assignment")
        }
      >
        <p>
          {kg(
            s.capacity * 1000 -
              Object.values(s.picked).reduce((a, b) => a + b, 0),
          )}{" "}
          free
        </p>
        {s.assigned.map((l) => (
          <p key={l.id}>
            {s.picked[l.id] ? "✓" : clock(l.time)} · {l.landmark} · {kg(l.g)}
          </p>
        ))}
        {s.stage === "Awaiting approval" &&
          (s.hold || 0) * 1000 > Date.now() &&
          !s.confirmed && (
            <button className="primary" onClick={() => send("confirm")}>
              Confirm availability
            </button>
          )}
        {s.stage === "Dispatched" && (
          <>
            <button onClick={() => set(!track)}>
              <MapPin />
              {track ? "Stop sharing location" : "Share location for this trip"}
            </button>
            {s.reports.length ? (
              <p>Waiting for coordinator review</p>
            ) : next ? (
              <Form key={next.id} action="pickup" button="Confirm pickup">
                <Input
                  k="weight_g"
                  label={next.landmark + " · Loaded kg"}
                  v={next.g}
                  scale={1000}
                />
              </Form>
            ) : (
              <Form action="handover" button="Confirm delivery">
                <Input k="proof" type="text" label="Handover reference" v="" />
              </Form>
            )}
          </>
        )}
        {s.issue && <p>{s.issue}</p>}
      </Panel>
      {!["Delivered", "Closed"].includes(s.stage) && <Roads />}
    </>
  );
}
function Buyer({ page }: { page: string }) {
  const { s } = useApp(),
    i = s.inbound;
  if (page === "inbound")
    return (
      <Panel title="Expected arrival">
        {!i ? (
          "No released truck"
        ) : (
          <>
            <p>
              Mandi {i.market} · Grade {i.grade} · {kg(i.g)} · {clock(i.eta)}
            </p>
            {i.received != null
              ? "Received " + kg(i.received)
              : s.stage === "Delivered" && (
                  <Form action="receive" button="Confirm receipt">
                    <Input
                      k="accepted_g"
                      label="Accepted kg"
                      scale={1000}
                      v={i.g}
                    />
                  </Form>
                )}
          </>
        )}
      </Panel>
    );
  return (
    <div className="three">
      {s.offers.map((o) => (
        <Panel
          key={o.id}
          title={"Mandi " + o.id}
          extra={<em>{o.verified ? "Confirmed" : "Unconfirmed"}</em>}
        >
          <small>Tomatoes · Buyer simulation · 06:45 IST</small>
          {eligible(s) ? (
            <Form action="offers" extra={{ id: o.id }} button="Save offer">
              <Input k="grade" options={["A", "B"]} label="Grade" v={o.grade} />
              <Input k="rate" scale={100} label="₹/kg" v={o.rate} />
              <Input k="capacity" label="Available kg" v={o.capacity} />
              <Input k="open" type="time" label="Opening" v={o.open} />
              <Input k="cut" type="time" label="Cutoff" v={o.cut} />
              <Input
                k="verified"
                type="checkbox"
                label="Buyer confirmed"
                v={o.verified}
              />
            </Form>
          ) : (
            "Terms locked"
          )}
        </Panel>
      ))}
    </div>
  );
}
function Storage() {
  const { s } = useApp(),
    st = s.storage,
    ops = s.role === "ops",
    r = st.reading;
  const [remain, set] = useState(950),
    [cost, fee] = useState(2200),
    [net, base] = useState(18800);
  return (
    <div className="split">
      <div>
        <Panel
          title={
            <>
              <Warehouse /> Tomato chamber · S1
            </>
          }
        >
          <p>
            {st.capacity} kg · {money(st.rate)}/kg/day ·{" "}
            {st.incident ? "⚠ Intake suspended" : "Available by date"}
          </p>
          {ops ? (
            <>
              <p>
                Exclude a lot from transport before reserving. Enter day numbers
                within 2027. Minimum stay one day.
              </p>
              {s.lots.some((l) => !l.selected) &&
              s.stage === "Draft" &&
              !st.incident ? (
                <Form action="storage/bookings" button="Reserve chamber">
                  <Input
                    k="lot"
                    label="Lot"
                    options={s.lots.filter((l) => !l.selected).map((l) => l.id)}
                    v={s.lots.find((l) => !l.selected)?.id}
                  />
                  <Input k="g" label="Weight kg" scale={1000} v={100000} />
                  <Input k="start" label="Start day" v={10} />
                  <Input k="end" label="Release day" v={11} />
                </Form>
              ) : (
                <em>No eligible booking</em>
              )}
            </>
          ) : (
            <Form action="storage/settings">
              <Input k="capacity" label="Chamber kg" v={st.capacity} />
              <Input k="rate" label="₹/kg/day" scale={100} v={st.rate} />
              <Input
                k="incident"
                type="checkbox"
                label="Incident · Stop intake"
                v={st.incident}
              />
            </Form>
          )}
        </Panel>
        {ops ? (
          <Panel title="Break-even future price">
            <label>
              Net today ₹
              <input
                type="number"
                value={net}
                onChange={(e) => base(+e.target.value)}
              />
            </label>
            <label>
              Storage, transport and handling ₹
              <input
                type="number"
                value={cost}
                onChange={(e) => fee(+e.target.value)}
              />
            </label>
            <label>
              Saleable kg
              <input
                type="number"
                value={remain}
                onChange={(e) => set(+e.target.value)}
              />
            </label>
            <h2>
              {remain > 0 && net >= 0 && cost >= 0
                ? money(Math.ceil(((net + cost) * 100) / remain)) + "/kg"
                : "Check amounts"}
            </h2>
            <small>Hypothetical scenario · Future price unknown</small>
          </Panel>
        ) : (
          <Panel title="Simulated reading">
            {r && (
              <p>
                {r.temp}°C · {r.humidity}% · Power {r.power ? "on" : "off"} ·{" "}
                {new Date(r.at).toLocaleString()}
              </p>
            )}
            <Form action="storage/reading" button="Record reading">
              <Input k="temp" label="Temperature °C" min={-50} v={12} />
              <Input k="humidity" label="Humidity %" v={80} />
              <Input k="power" label="Power on" type="checkbox" v={true} />
            </Form>
          </Panel>
        )}
      </div>
      <Panel title="Bookings">
        {!st.bookings.length && "No bookings yet."}
        {st.bookings.map((b) => (
          <div key={b.id}>
            <h3>
              {b.lot} · {kg(b.g)} · {b.status}
            </h3>
            <p>
              Days {b.start}–{b.end} ·{" "}
              {money(Math.round(((b.rate * b.g) / 1000) * (b.end - b.start)))}{" "}
              storage
            </p>
            {b.status === "Released" ? (
              <p>
                {kg(b.released_g)} released · {money(b.bill)}
              </p>
            ) : (
              !ops &&
              (b.status === "Reserved" ? (
                <Form
                  action="storage/intake"
                  extra={{ id: b.id }}
                  button="Confirm intake"
                >
                  <Input label="Received kg" k="g" v={b.g} scale={1000} />
                  <Input k="condition" label="Condition" type="text" v="" />
                  <Input k="receipt" label="Receipt" type="text" v="" />
                </Form>
              ) : (
                <Form
                  action="storage/release"
                  extra={{ id: b.id }}
                  button="Confirm handover"
                >
                  <Input k="g" label="Released kg" v={b.g} scale={1000} />
                  <Input k="bill" label="Bill ₹" scale={100} v={0} />
                  <Input k="destination" label="Destination" type="text" v="" />
                </Form>
              ))
            )}
          </div>
        ))}
      </Panel>
    </div>
  );
}
function Lab() {
  const { s, say } = useApp();
  const [result, set] = useState<{
    revision: number;
    before: Plan;
    after: Plan[];
    delta: Record<string, number>;
    unresolved_g: number;
  }>();
  return (
    <div className="split">
      <Panel
        title={
          <>
            <FlaskConical /> What-if scenario
          </>
        }
      >
        <small>
          Isolated copy · Changes never affect approvals or bookings.
        </small>
        <Form
          button="Run scenario"
          custom={async (d) => {
            try {
              const r = await api<{ id: string }>("scenarios", {}, s.csrf);
              const closed = new Set(s.closed);
              if (d.close) closed.add("XC");
              else closed.delete("XC");
              set(
                await api(
                  "scenarios/" + r.id + "/runs",
                  { ...d, closed: [...closed] },
                  s.csrf,
                ),
              );
            } catch (e) {
              say(String(e));
            }
          }}
        >
          <Input
            k="close"
            label="Close X–C"
            type="checkbox"
            v={s.closed.includes("XC")}
          />
          <Input
            k="available"
            label="Truck available"
            type="checkbox"
            v={s.available}
          />
          <Input
            k="loss"
            label="Hypothetical loss at C (kg)"
            scale={1000}
            v={14000}
          />
          <Input
            k="capacity"
            label="C buyer capacity (kg)"
            v={s.offers[2].capacity}
          />
          <Input
            k="storage_capacity"
            label="Storage capacity (kg)"
            v={s.storage.capacity}
          />
        </Form>
      </Panel>
      <Panel title="Scenario comparison">
        {result ? (
          <>
            <p>
              Revision {result.revision} · Original{" "}
              {result.before.reason ||
                result.before.id + " " + money(result.before.net)}
            </p>
            {result.after.map((o) => (
              <p key={o.id}>
                Mandi {o.id} · {o.reason || money(o.net)} · {clock(o.eta)}
              </p>
            ))}
            {Object.entries(result.delta).map(([k, d]) => (
              <p key={k}>
                {k} · Change {money(d)}
              </p>
            ))}
            <p>Storage unresolved · {kg(result.unresolved_g)}</p>
          </>
        ) : (
          <p>Try 14 kg loss at C and compare the two leading mandis.</p>
        )}
        <small>
          Price, demand and quality forecasts unavailable. No validated training
          records.
        </small>
      </Panel>
    </div>
  );
}
function ActivityLog() {
  const { s, send } = useApp();
  return (
    <Panel
      title={
        <>
          <Activity /> Trip history
        </>
      }
      extra={
        s.demo ? (
          <button
            onClick={() =>
              confirm("Reset the shared demonstration?") && send("reset")
            }
          >
            Reset simulation
          </button>
        ) : null
      }
    >
      {s.events.map((e, i) => (
        <p key={i}>
          v{e.version} · {e.actor} · {e.action} · {e.detail} ·{" "}
          {new Date(e.at).toLocaleString()}
        </p>
      ))}
      {!s.events.length && "No actions yet."}
    </Panel>
  );
}
function App() {
  const [lang, language] = useState(localStorage.lang || "en"),
    [msg, say] = useState(""),
    [busy, lock] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const navigate = useNavigate(),
    loc = useLocation();
  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => api<{ demo: boolean }>("health"),
  });
  const q = useQuery({
    queryKey: ["state"],
    queryFn: () => api("state"),
    refetchInterval: (q) => (q.state.data ? 6000 : false),
  });
  const s = q.data,
    role = s?.role;
  const [, , key] = loc.pathname.split("/");
  const pages = routes[role || ""] || {};
  const page = Object.hasOwn(pages, key) ? key : Object.keys(pages)[0];
  const t = (text: string) => tr(lang, text);
  useEffect(() => {
    if (msg) {
      const tm = setTimeout(() => say(""), 4500);
      return () => clearTimeout(tm);
    }
  }, [msg]);
  useEffect(() => {
    if (s && loc.pathname !== "/" + role + "/" + page)
      navigate("/" + role + "/" + page, { replace: true });
  }, [role, page, loc.pathname]);
  useEffect(() => {
    const on = () => {
        setOffline(false);
        q.refetch();
      },
      off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  useEffect(() => {
    if (!s) return;
    let stopped = false,
      retry: number,
      ws: WebSocket;
    function connect() {
      ws = new WebSocket(
        (location.protocol === "https:" ? "wss://" : "ws://") +
          location.host +
          "/api/v1/events",
      );
      ws.onmessage = (e) => {
        if (
          JSON.parse(e.data).revision !==
          client.getQueryData<State>(["state"])?.revision
        )
          q.refetch();
      };
      ws.onclose = () => {
        if (!stopped) retry = window.setTimeout(connect, 10000);
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      ws.close();
    };
  }, [s?.user]);
  async function send(path: string, data: Values = {}) {
    if (!s || busy) return false;
    lock(true);
    const body = {
      revision: s.revision,
      version: s.version,
      request_id: crypto.randomUUID(),
      ...data,
    };
    try {
      if (!navigator.onLine) throw new Error("Offline");
      await api(path, body, s.csrf);
      if (path === "logout" || path === "demo-switch") {
        await (await drafts).clear("drafts");
        client.clear();
        location.replace("/");
        return true;
      }
      await q.refetch();
      say("Saved · " + path);
      return true;
    } catch (e) {
      if (
        path.startsWith("roads/") &&
        (!navigator.onLine || e instanceof TypeError)
      ) {
        await (await drafts).put("drafts", { path, body }, "road");
        say("Road report pending · Retry when connected");
      } else say(e instanceof Error ? e.message : "Unable to save");
      if (navigator.onLine) q.refetch();
      return false;
    } finally {
      lock(false);
    }
  }
  const [cached, cache] = useState<{ lot: Lot; actor: string }>(),
    [pending, queue] = useState<Values>();
  useEffect(() => {
    drafts.then(async (db) => {
      if (s?.lot && !busy && !q.isError)
        await db.put("drafts", { lot: s.lot, actor: s.user }, "cache");
      cache(await db.get("drafts", "cache"));
      queue(await db.get("drafts", "road"));
    });
  }, [s?.user, s?.revision, busy]);
  if (offline && !s)
    return (
      <main className="narrow">
        {brand}
        <Panel title="Offline · Harvest draft">
          {cached ? (
            <Harvest lot={cached.lot} actor={cached.actor} offline />
          ) : (
            "Reconnect to sign in."
          )}
        </Panel>
      </main>
    );
  if (q.isPending) return <main>Opening AgroGrid…</main>;
  if (!s || q.error?.message === "Sign in")
    return (
      <LoginPage
        demo={!!health.data?.demo}
        enter={() => {
          client.removeQueries({ queryKey: ["state"] });
          location.replace("/");
        }}
      />
    );
  return (
    <ctx.Provider value={{ s, lang, t, say, send, busy }}>
      <header>
        <div className="bar">
          {brand}
          <nav>
            {Object.entries(pages).map(([k, v]) => (
              <Link
                aria-current={k === page ? "page" : undefined}
                className={k === page ? "active" : ""}
                key={k}
                to={"/" + role + "/" + k}
              >
                {k === "receipts" ? (
                  <ShieldCheck />
                ) : k === "plans" ? (
                  <Route />
                ) : k === "map" ? (
                  <Route />
                ) : k === "lab" ? (
                  <FlaskConical />
                ) : k === "storage" || k === "chambers" ? (
                  <Warehouse />
                ) : k === "vehicles" || k === "trips" ? (
                  <Truck />
                ) : k === "lots" ? (
                  <Package />
                ) : k === "offers" ? (
                  <Store />
                ) : (
                  <Activity />
                )}
                {t(v)}
              </Link>
            ))}
          </nav>
          <div className="user">
            <button
              onClick={() => {
                localStorage.lang = lang === "en" ? "hi" : "en";
                language(localStorage.lang);
              }}
            >
              <Languages />
              {lang === "en" ? "हिंदी" : "EN"}
            </button>
            {s.demo ? (
              <select
                aria-label="Switch demo account"
                className="quick-role"
                value={s.user}
                disabled={busy || offline}
                onChange={(e) => {
                  const username = e.target.value;
                  if (
                    confirm(
                      "Switch to " +
                        username +
                        "? This signs out the current account and clears unsent drafts on this device.",
                    )
                  )
                    send("demo-switch", { username });
                }}
              >
                {[
                  "Coordinator",
                  "Asha",
                  "Imran",
                  "Meera",
                  "Driver",
                  "Market",
                  "Storage",
                ].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            ) : (
              <b>{s.user}</b>
            )}
            <button
              title="Sign out"
              aria-label="Sign out"
              onClick={() => send("logout")}
            >
              <LogOut />
            </button>
          </div>
        </div>
      </header>
      <main
        key={s.user}
        className={role === "farmer" || role === "driver" ? "narrow" : ""}
      >
        <div className="title">
          <div>
            <div className="meta">
              <em>{s.demo ? "● Simulation" : "Operations"}</em> Lucknow ·{" "}
              {s.day} · {s.ref} · v{s.version}
            </div>
            <h1>
              {t(pages[page])} <small>{trStage(lang, s.stage)}</small>
            </h1>
          </div>
          <small>
            {offline
              ? "Offline"
              : q.isError
                ? "Refresh failed"
                : "Synced " + new Date(q.dataUpdatedAt).toLocaleTimeString()}
          </small>
        </div>
        {s.hold && (
          <p className="hold">
            {s.hold * 1000 > Date.now()
              ? "Approval deadline · " +
                new Date(s.hold * 1000).toLocaleTimeString("en-IN", {
                  timeZone: "Asia/Kolkata",
                }) +
                " IST"
              : "Proposal expired · Coordinator must renew"}
          </p>
        )}
        {s.change && (
          <div className="note">
            {t(s.change).replace(/Road X([ABC]) /, "Road X–$1 ")}
          </div>
        )}
        {s.position && (
          <div className="note">
            {s.vehicle} ·{" "}
            {Date.now() / 1000 - s.position.measured > 120
              ? "Stale position"
              : "Location shared"}{" "}
            · {new Date(s.position.measured * 1000).toLocaleTimeString()} · ±
            {Math.round(s.position.accuracy)} m
          </div>
        )}
        {role === "driver" && pending && (
          <button
            onClick={async () => {
              if (
                await send(pending.path, {
                  request_id: pending.body.request_id,
                })
              ) {
                await (await drafts).delete("drafts", "road");
                queue(undefined);
              }
            }}
          >
            Pending · Retry {pending.path}
          </button>
        )}
        <div key={page + "-" + s.revision}>
          {role === "farmer" ? (
            <Farmer page={page} />
          ) : role === "driver" ? (
            <Driver page={page} />
          ) : role === "buyer" ? (
            <Buyer page={page} />
          ) : role === "storage" || page === "storage" ? (
            <Storage />
          ) : page === "map" ? (
            <Dashboard />
          ) : page === "trips" ? (
            <Roads />
          ) : page === "lab" ? (
            <>
              <Lab />
              <Fleet csrf={s.csrf} />
            </>
          ) : (
            <ActivityLog />
          )}
        </div>
        <footer>
          AgroGrid · {s.demo ? "Fictional data · " : ""}Estimates only · All
          trip times IST
        </footer>
      </main>
      <div id="toast" role="status">
        {msg}
      </div>
    </ctx.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </QueryClientProvider>,
);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js");
