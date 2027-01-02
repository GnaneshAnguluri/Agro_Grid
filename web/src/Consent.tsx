import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Clock3,
  ShieldCheck,
} from "lucide-react";
import { clock, kg, money, type State } from "./client";
export function Consent({
  s,
  lang,
  send,
  busy,
}: {
  s: State;
  lang: string;
  send: (path: string, body: Record<string, unknown>) => Promise<boolean>;
  busy: boolean;
}) {
  const [ack, check] = useState(false);
  const hi = lang === "hi",
    t = (a: string, b: string) => (hi ? b : a);
  const p = s.options[0],
    loss = s.loss || 0;
  if (!p)
    return (
      <p>
        {t(
          s.cold?.booking
            ? "Cold storage S1 · " + s.cold.booking
            : "This lot is outside the selected group.",
          "यह खेप चुने हुए समूह में नहीं है।",
        )}
      </p>
    );
  const active =
    s.stage === "Awaiting approval" &&
    !s.decision &&
    navigator.onLine &&
    Number(s.hold) * 1000 > Date.now();
  const decide = (decision: string, market = p.id) => {
    const prompt =
      decision === "Request"
        ? t(
            "Ask everyone to review Mandi " + market + "? Dispatch will pause.",
            "मंडी " + market + " के लिए सभी की मंज़ूरी फिर से माँगें? यात्रा रुकेगी।",
          )
        : t(
            decision +
              " " +
              kg(s.lot.g) +
              " to Mandi " +
              p.id +
              " for " +
              money(p.net) +
              " after " +
              money(p.fee) +
              " freight?",
            (decision === "Accept" ? "स्वीकार करें" : "मना करें") +
              " · मंडी " +
              p.id +
              " · " +
              kg(s.lot.g) +
              " · " +
              money(p.net) +
              " (भाड़ा " +
              money(p.fee) +
              ")",
          );
    if (confirm(prompt))
      send("plans/TR1/decisions", {
        decision,
        market,
        net_paise: p.net,
        acknowledge_loss: ack,
      });
  };
  const delta = s.previous == null ? 0 : p.net - s.previous;
  return (
    <div className="consent">
      {p.reason ? (
        <p className="note">
          {t(
            "No feasible market for this load.",
            "इस खेप के लिए कोई उपयुक्त मंडी नहीं है।",
          )}
        </p>
      ) : (
        <>
          <div className="amount">
            <span>
              {t("Mandi", "मंडी")} {p.id} ·{" "}
              {t("Estimated proceeds", "अनुमानित राशि")}
            </span>
            <strong>{money(p.net)}</strong>
            <span>
              {kg(s.lot.g)} × {money(p.rate)} = {money(p.net + p.fee)}{" "}
              {t("gross", "कुल")} − {money(p.fee)} {t("freight", "भाड़ा")}
            </span>
            <span>
              <Clock3 size={15} /> {t("Arrival", "आगमन")} {clock(p.eta)} ·{" "}
              {t("Cutoff", "अंतिम समय")} {clock(p.cut)}
            </span>
          </div>
          {Boolean(loss) && (
            <div className="risk">
              <b>
                <AlertTriangle size={17} />{" "}
                {t("Your estimate is lower", "आपकी अनुमानित राशि कम है")}
              </b>
              {delta < 0 && (
                <p>
                  {money(-delta)}{" "}
                  {t("less than the previous proposal", "पिछले प्रस्ताव से कम")} (
                  {money(s.previous!)})
                </p>
              )}
              {s.accepted_net != null &&
                s.accepted_net > p.net &&
                s.accepted_net !== s.previous && (
                  <p>
                    {money(s.accepted_net - p.net)}{" "}
                    {t(
                      "less than your last accepted estimate",
                      "पिछली स्वीकृत राशि से कम",
                    )}{" "}
                    ({money(s.accepted_net)})
                  </p>
                )}
              {p.solo > p.net && (
                <p>
                  {money(p.solo - p.net)}{" "}
                  {t("below the solo estimate", "अकेले भेजने की राशि से कम")} (
                  {money(p.solo)})
                </p>
              )}
            </div>
          )}
          <p>
            {t("Solo estimate", "अकेले भेजने पर")} <b>{money(p.solo)}</b> ·{" "}
            {p.net >= p.solo ? "+" : "−"}
            {money(Math.abs(p.net - p.solo))}{" "}
            {t("with this trip", "इस यात्रा में")}
          </p>
        </>
      )}
      {s.cold && !s.transit && (active || s.stage === "Draft") && (
        <div className="storage-choice">
          <b>{t("Cold storage · S1", "शीत भंडारण · S1")}</b>
          {!s.cold.available ? (
            <p>
              {t(
                "No confirmed space for this lot.",
                "इस खेप के लिए स्थान उपलब्ध नहीं है।",
              )}
            </p>
          ) : (
            <>
              <p>
                {kg(s.lot.g)} × {money(s.cold.rate)}/kg · {t("1 day", "1 दिन")}{" "}
                · <b>{money(s.cold.cost)}</b>
              </p>
              <small>
                {t(
                  "10–11 Jan · Storage only. Transport costs and future sale price are unknown. Reserving removes this lot from the trip and resets group approvals.",
                  "10–11 जनवरी · केवल भंडारण। परिवहन शुल्क और भविष्य का बिक्री मूल्य अज्ञात हैं। बुकिंग से यह खेप हटेगी और समूह की मंज़ूरी फिर लेनी होगी।",
                )}
              </small>
              <button
                disabled={busy || !navigator.onLine}
                onClick={() => {
                  if (
                    confirm(
                      t("Reserve one day at S1 for ", "एक दिन के लिए बुक करें ") +
                        money(s.cold!.cost) +
                        "?",
                    )
                  )
                    send("store-lot", {
                      cost: s.cold!.cost,
                      weight_g: s.lot.g,
                    });
                }}
              >
                {t("Reserve cold storage", "शीत भंडारण बुक करें")}
              </button>
            </>
          )}
        </div>
      )}
      <h3>{t("Compare your options", "अपने विकल्प देखें")}</h3>
      {s.options.map((o) => (
        <div
          className={
            "personal " + (o.id === p.id && !o.reason ? "recommended" : "")
          }
          key={o.id}
        >
          <div>
            <b>
              {t("Mandi", "मंडी")} {o.id}
            </b>
            <small>
              {o.reason ||
                clock(o.eta) +
                  " · " +
                  money(o.fee) +
                  " " +
                  t("freight", "भाड़ा")}
            </small>
          </div>
          {o.reason ? (
            <small>{t("Unavailable", "अनुपलब्ध")}</small>
          ) : (
            <div>
              <b>{money(o.net)}</b>
              {o.id === p.id ? (
                <small>{t("Current plan", "वर्तमान प्रस्ताव")}</small>
              ) : (
                active && (
                  <button
                    disabled={busy}
                    onClick={() => decide("Request", o.id)}
                  >
                    {t("Request", "अनुरोध")} {o.id} <ArrowRight />
                  </button>
                )
              )}
            </div>
          )}
        </div>
      ))}
      {active ? (
        <>
          <p className="muted">
            {t(
              "Requesting another market pauses dispatch. The coordinator must send new terms and everyone must agree.",
              "दूसरी मंडी का अनुरोध यात्रा रोकता है। नए प्रस्ताव के लिए सभी की मंज़ूरी चाहिए।",
            )}
          </p>
          {loss > 0 && (
            <label className="tick consent-check">
              <input
                type="checkbox"
                checked={ack}
                onChange={(e) => check(e.target.checked)}
              />
              {t(
                "I understand the lower estimate of ",
                "मैं कम अनुमानित राशि समझता/समझती हूँ · ",
              )}
              {money(p.net)} · {t("Mandi", "मंडी")} {p.id}
            </label>
          )}
          <div className="decision-buttons">
            <button
              className="primary"
              disabled={busy || (!!loss && !ack)}
              onClick={() => decide("Accept")}
            >
              <ShieldCheck />
              {s.version > 1
                ? t("Accept revised trip", "संशोधित यात्रा स्वीकार करें")
                : t("Accept", "स्वीकार करें")}
            </button>
            <button disabled={busy} onClick={() => decide("Decline")}>
              {t("Decline", "मना करें")}
            </button>
          </div>
        </>
      ) : (
        <p className="decision-state">
          <CheckCircle2 size={16} />
          {s.decision === "Request"
            ? t("Review requested", "समीक्षा का अनुरोध किया गया")
            : s.decision || s.stage}
        </p>
      )}
    </div>
  );
}
