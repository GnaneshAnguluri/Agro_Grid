import { useState } from "react";
import { api, money } from "./client";
type Result = {
  status: string;
  unresolved: number;
  trucks: { capacity: number; fee: number; load: number; lots: number[] }[];
  choices: {
    route: string;
    gross: number;
    fee: number;
    loss: number;
    net: number;
  }[];
  estimate: number;
  actual: number;
  delta: number;
};
export function Fleet({ csrf }: { csrf: string }) {
  const [r, set] = useState<Result>(),
    [error, warn] = useState("");
  return (
    <section>
      <div className="head">
        <h2>Fleet and split sales</h2>
        <em>Separate simulation</em>
      </div>
      <article className="split">
        <div>
          <p>
            Five lots · 500, 300, 400, 600 and 200 kg. Compare truck costs for
            the same service, then test separate route quotes.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                set(
                  await api<Result>(
                    "fleet",
                    {
                      loads: [500, 300, 400, 600, 200],
                      medium: f.has("medium"),
                      large: f.has("large"),
                      c_capacity: Number(f.get("cap")),
                      extra_minutes: Number(f.get("delay")),
                      split_fee: Number(f.get("fee")),
                      accepted: Number(f.get("accepted")),
                    },
                    csrf,
                  ),
                );
                warn("");
              } catch (e) {
                warn(String(e));
              }
            }}
          >
            <label className="tick">
              <input name="medium" type="checkbox" defaultChecked />
              2,500 kg truck available
            </label>
            <label className="tick">
              <input name="large" type="checkbox" defaultChecked />
              5,000 kg truck available
            </label>
            <label>
              C capacity (kg)
              <input
                required
                name="cap"
                type="number"
                min="0"
                max="2000"
                defaultValue="1200"
              />
            </label>
            <label>
              Extra minutes after C (B closes at 09:00)
              <input
                required
                name="delay"
                type="number"
                min="0"
                max="300"
                defaultValue="0"
              />
            </label>
            <label>
              Split freight ₹
              <input
                required
                name="fee"
                type="number"
                min="0"
                defaultValue="4000"
              />
            </label>
            <label>
              Ramesh · Accepted kg at C
              <input
                required
                name="accepted"
                type="number"
                min="0"
                max="500"
                defaultValue="490"
              />
            </label>
            <button className="primary">Compare fleet</button>
          </form>
          {error}
        </div>
        <div>
          {r?.status === "Manual review" ? (
            <p>No verified allocation yet. Review manually or retry.</p>
          ) : r ? (
            <>
              <h3>{r.status} truck allocation</h3>
              {r.trucks.map((t) => (
                <p key={t.capacity}>
                  {t.load} / {t.capacity} kg ·{" "}
                  {Math.round((t.load / t.capacity) * 100)}% utilized · ₹{t.fee}{" "}
                  · Lots {t.lots.join(", ")}
                </p>
              ))}
              <p>{r.unresolved} kg unassigned</p>
              <h3>Separate sale quotes</h3>
              <small>
                Single truck · C first at 08:10, then 35 minutes plus delay to
                B. Split fills C first.
              </small>
              {r.choices.map((x) => (
                <p key={x.route}>
                  <b>
                    {x.route} · {money(100 * x.net)}
                  </b>
                  <br />₹{x.gross} gross − ₹{x.fee} freight − ₹{x.loss} loss
                </p>
              ))}
              <h3>Separate full C sale · Ramesh</h3>
              <p>
                Estimate {money(r.estimate)} · Actual {money(r.actual)} ·
                Difference {money(r.delta)}
              </p>
              <small>
                Assumes C can take all 2,000 kg. Actual proceeds deduct ₹625
                freight, with quality loss already reflected in accepted weight.
              </small>
            </>
          ) : (
            <p>
              Run the comparison to see assigned lots, capacity and estimated
              proceeds. No dispatch is created.
            </p>
          )}
        </div>
      </article>
    </section>
  );
}
