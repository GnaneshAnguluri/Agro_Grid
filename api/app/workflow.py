from copy import deepcopy
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from fastapi import HTTPException

from .models import demo, now
from .planner import compare, groups, morning, split

IST = timezone(timedelta(hours=5, minutes=30))


def check(ok, msg="Check submitted fields", status=422):
    if not ok:
        raise HTTPException(status, msg)


def stamp(s, t):
    return (
        datetime.fromisoformat(s["day"]).replace(tzinfo=IST) + timedelta(minutes=t)
    ).isoformat()


def describe(s, p):
    return dict(
        trip_id=s["ref"],
        market_id=p["id"],
        arrival=stamp(s, p["eta"]) if p["eta"] != None else None,
        load_g=p["g"],
        net_paise=p["net"],
        freight_paise=p["fee"],
        stops=p["nodes"],
        shares=[
            dict(lot=k, cost_paise=v["fee"], net_paise=v["net"])
            for k, v in p["shares"].items()
        ],
    )


def project(s, u):
    role = u.role
    name = u.username
    out = dict(
        stage=s["stage"],
        version=s["version"],
        ref=s["ref"],
        day=s["day"],
        change=s.get("change", ""),
        user=name,
        role=role,
        transit=s.get("transit", False),
        hold=s.get("hold"),
    )
    if role == "storage":
        return {**out, "storage": s["storage"]}
    plans = compare(s)
    best = s.get("locked", plans[0])
    if role == "ops":
        return {
            **s,
            **out,
            **describe(s, best),
            "plans": plans,
            "best": best,
            "groups": [] if s.get("transit") else groups(s),
            "forecast": "Unavailable · no validated data",
        }
    if role == "buyer":
        return {
            **out,
            "offers": s["offers"],
            "inbound": dict(
                market=best["id"],
                g=best["g"],
                grade=best["grade"],
                eta=best["eta"],
                received=s.get("received"),
            )
            if s.get("locked")
            else None,
        }
    if role == "driver":
        return {
            **out,
            **{
                k: s.get(k)
                for k in (
                    "confirmed",
                    "capacity",
                    "available",
                    "picked",
                    "roads",
                    "reports",
                    "closed",
                    "issue",
                    "depart",
                )
            },
            "quotes": {o["id"]: o["fee"] for o in s["offers"]},
            "assigned": []
            if s["stage"] == "Draft"
            else [
                {k: l[k] for k in ("id", "node", "time", "landmark", "g")}
                for l in best["stops"]
            ],
            "market": best["id"] if s["stage"] != "Draft" else None,
        }
    lot = next(l for l in s["lots"] if l["name"] == name)
    key = lot["id"]
    return {
        **out,
        "lot": lot,
        "picked": s["picked"].get(key),
        "options": [
            {
                **{k: p[k] for k in ("id", "eta", "cut", "reason", "rate")},
                **p["shares"][key],
            }
            for p in ([best] if s.get("locked") else plans)
            if key in p["shares"]
        ],
        "previous": s.get("previous", {}).get(key, {}).get("net"),
        "receipt": s["receipts"].get(key),
        "decision": s["decisions"].get(key),
    }


def apply(s, u, kind, a):
    role = u.role
    name = u.username

    def allow(*roles):
        check(role in roles, "Access denied", 403)

    def number(k, lo=0, hi=10000000):
        n = a.get(k)
        check(type(n) == int and lo <= n <= hi, "Check " + k)
        return n

    def label(k):
        x = a.get(k)
        check(isinstance(x, str) and 0 < len(x.strip()) <= 120, "Check " + k)
        return x.strip()

    def flag(k):
        check(type(a.get(k)) == bool, "Check " + k)
        return a[k]

    def grade():
        check(a.get("grade") in ["A", "B"])
        return a["grade"]

    stage = s["stage"]
    editable = not s.get("transit") and stage in ("Draft", "Awaiting approval", "Ready")
    stamp_now = now().isoformat()
    change = ""
    lot = next((l for l in s["lots"] if l["name"] == name), None)
    key = lot["id"] if lot else None
    p = s.get("locked") or compare(s)[0]

    def proposal(reason):
        plan = compare(s)[0]
        if s.get("proposed") and not s["proposed"]["reason"]:
            s["previous"] = s["proposed"]["shares"]
        s.update(
            version=s["version"] + 1,
            stage="Draft" if plan["reason"] else "Awaiting approval",
            change=reason,
            decisions={},
            confirmed=False,
            receipts={},
            proposed=deepcopy(plan),
            hold=None if plan["reason"] else now().timestamp() + 900,
        )

    if kind in ("decisions", "confirm", "dispatch"):
        check(
            (s.get("hold") or 0) > now().timestamp(),
            "Proposal expired. Request new terms.",
            409,
        )
    if kind == "reset":
        allow("ops")
        check(demo, "Disabled", 403)
        return morning()
    if kind in ("lots", "offers", "plans", "settings", "quotes", "replan"):
        check(editable, "Trip already released", 409)
    if kind == "lots":
        allow("farmer")
        check(
            a.get("node") in ["P1", "P2", "P3"] and a.get("crop", "Tomato") == "Tomato"
        )
        lot.update(
            g=number("weight_g", 1),
            ready=number("ready", 0, 1439),
            grade=grade(),
            node=a["node"],
            landmark=label("landmark"),
        )
        change = "Harvest updated"
    elif kind == "offers":
        allow("buyer")
        o = next((o for o in s["offers"] if o["id"] == a.get("id")), None)
        check(o is not None)
        o.update(
            rate=number("rate", 1),
            capacity=number("capacity"),
            open=number("open", 0, 1439),
            cut=number("cut", 0, 1439),
            verified=flag("verified"),
            grade=grade(),
        )
        check(o["open"] <= o["cut"], "Opening must precede cutoff")
        change = "Offer updated at " + o["id"]
    elif kind in ("settings", "quotes"):
        allow("ops" if kind == "settings" else "driver")
        s.update(capacity=number("capacity", 1, 10000), available=flag("available"))
        for o in s["offers"]:
            o["fee"] = number(o["id"])
        if kind == "settings":
            s["depart"] = number("depart", 405, 1439)
            for l in s["lots"]:
                l["selected"] = flag(l["id"])
        change = "Load or quote updated"
    elif kind == "plans":
        allow("ops")
        check(stage == "Draft", "Proposal already exists", 409)
        ids = a.get("lot_ids", [])
        check(
            ids
            and len(set(ids)) == len(ids)
            and set(ids) <= {l["id"] for l in s["lots"]}
            and a.get("vehicle_id") == s["vehicle"]
        )
        depart = datetime.fromisoformat(a["depart_at"])
        check(depart.tzinfo is not None)
        depart = depart.astimezone(IST)
        s["depart"] = depart.hour * 60 + depart.minute
        check(
            depart.date().isoformat() == s["day"]
            and s["depart"] >= 405
            and not depart.second
            and not depart.microsecond
        )
        for l in s["lots"]:
            l["selected"] = l["id"] in ids
        check(not compare(s)[0]["reason"], "No feasible trip")
        proposal("Proposal sent")
    elif kind in ("report", "road", "replan"):
        allow("driver" if kind == "report" else "ops")
        edge = a.get("edge")
        check(edge in s["roads"] and stage not in ("Delivered", "Closed"))
        if kind == "report":
            check(edge not in s["closed"] + s["reports"])
            s["reports"].append(edge)
        else:
            if edge in s["reports"]:
                s["reports"].remove(edge)
            if not a.get("dismiss"):
                opening = edge in s["closed"]
                if opening:
                    s["closed"].remove(edge)
                else:
                    s["closed"].append(edge)
                change = f"Road {edge} " + ("reopened" if opening else "closed")
                if not editable:
                    s.update(stage="Paused", issue=change)
    elif kind == "reroute":
        allow("ops")
        check(stage == "Paused" and not s["reports"], "Resolve pending reports first")
        fixed = [l for l in p["stops"] if l["id"] in s["picked"]]
        earliest = max([s["depart"]] + [l["time"] + 5 for l in fixed])
        s.update(
            fixed=fixed,
            depart=number("restart", earliest, 1439),
            issue="",
            transit=True,
        )
        check(not compare(s)[0]["reason"], "No feasible route from confirmed stop", 409)
        proposal("Revised route from last confirmed stop · approvals required")
        s.pop("locked", None)
    elif kind == "renew":
        allow("ops")
        check(
            stage in ("Awaiting approval", "Ready")
            and (s.get("hold") or 0) <= now().timestamp(),
            "Proposal has not expired",
        )
        proposal("Hold renewed. Please review again.")
    elif kind == "decisions":
        allow("farmer")
        check(
            stage == "Awaiting approval"
            and key in p["shares"]
            and key not in s["decisions"],
            "Decision unavailable",
            409,
        )
        decision = a.get("decision")
        check(decision in ("Accept", "Decline"))
        s["decisions"][key] = decision
        s["receipts"][key] = dict(
            ref=str(uuid4()),
            lot=key,
            version=s["version"],
            decision=decision,
            at=stamp_now,
            market=p["id"],
            rate=p["rate"],
            arrival=stamp(s, p["eta"]),
            cutoff=stamp(s, p["cut"]),
            **p["shares"][key],
        )
        if decision == "Decline":
            s.update(
                stage="Paused" if s.get("transit") else "Draft",
                change="A farmer declined. Review the group and freight.",
            )
    elif kind == "confirm":
        allow("driver")
        check(stage == "Awaiting approval" and not s.get("confirmed"))
        s["confirmed"] = True
    elif kind == "dispatch":
        allow("ops")
        check(
            stage == "Ready"
            and not s["reports"]
            and s["confirmed"]
            and not p["reason"]
            and p == s["proposed"]
            and all(s["decisions"].get(k) == "Accept" for k in p["shares"]),
            "Review approvals or road reports",
            409,
        )
        s.update(stage="Dispatched", locked=deepcopy(p), transit=True)
    elif kind == "pickup":
        allow("driver")
        check(stage == "Dispatched" and not s["reports"])
        stop = next((l for l in p["stops"] if l["id"] not in s["picked"]), None)
        check(stop is not None)
        g = number("weight_g", 1)
        if stop["g"] != g:
            s.update(stage="Paused", issue=f"Reweigh {stop['id']} · measured {g} g")
        else:
            s["picked"][stop["id"]] = g
    elif kind == "resume":
        allow("ops")
        check(
            stage == "Paused"
            and "locked" in s
            and not s["reports"]
            and compare(s)[0] == p,
            "Restore approved conditions before resuming",
        )
        s.update(stage="Dispatched", issue="")
    elif kind == "handover":
        allow("driver")
        check(
            stage == "Dispatched"
            and not s["reports"]
            and set(s["picked"]) == set(p["shares"])
        )
        s.update(stage="Delivered", proof=label("proof"))
    elif kind == "receive":
        allow("buyer")
        check(stage == "Delivered" and "received" not in s)
        s["received"] = number("accepted_g", 0, p["g"])
    elif kind == "delivery":
        allow("ops")
        check(stage == "Delivered")
        rate = number("rate", 1)
        fee = number("fee")
        ded = number("deductions")
        charges = split(fee + ded, s["picked"])
        slip = label("slip")
        for k, g in s["picked"].items():
            accepted = number(k, 0, g)
            loss = number(k + "_quality", 0, g - accepted)
            returned = g - accepted - loss
            if returned:
                s["remainder"] = label("remainder")
            s["receipts"][k].update(
                accepted_g=accepted,
                quality_loss_g=loss,
                returned_g=returned,
                actual_rate=rate,
                charges=charges[k],
                actual=(accepted * rate + 500) // 1000 - charges[k],
                slip=slip,
            )
        if "received" in s:
            check(
                sum(r["accepted_g"] for r in s["receipts"].values()) == s["received"],
                "Accepted mass differs from buyer record",
            )
        s.update(
            stage="Closed", sale=dict(rate=rate, fee=fee, deductions=ded, slip=slip)
        )
    elif kind == "dispute":
        allow("farmer")
        check(stage == "Closed" and key in s["receipts"])
        s["receipts"][key]["dispute"] = label("reason")
    elif kind == "adjust":
        allow("ops")
        check(stage == "Closed")
        r = s["receipts"].get(a.get("lot"))
        check(r and r.get("dispute"))
        delta = number("delta", -10000000)
        r.setdefault("history", []).append(
            dict(
                ref=r["ref"],
                prior=r["actual"],
                reason=r.pop("dispute"),
                delta=delta,
                evidence=label("evidence"),
                actor=name,
                at=stamp_now,
            )
        )
        r.update(actual=r["actual"] + delta, ref=str(uuid4()))
    elif kind.startswith("storage/"):
        store = s["storage"]
        items = store["bookings"]
        allow("ops" if kind == "storage/bookings" else "storage")
        if kind == "storage/settings":
            cap = number("capacity", 1)
            check(
                cap >= store["capacity"]
                or not any(b["status"] != "Released" for b in items),
                "Active bookings prevent reducing capacity",
            )
            store.update(capacity=cap, rate=number("rate"), incident=flag("incident"))
        elif kind == "storage/reading":
            store["reading"] = dict(
                temp=number("temp", -50, 100),
                humidity=number("humidity", 0, 100),
                power=flag("power"),
                at=stamp_now,
            )
        elif kind == "storage/bookings":
            start = number("start", 1, 365)
            end = number("end", start + 1, 366)
            g = number("g", 1)
            l = next((l for l in s["lots"] if l["id"] == a.get("lot")), None)
            check(
                l and not l["selected"] and g <= l["g"] and stage == "Draft",
                "Exclude this lot from transport in Trip settings first",
            )
            check(not store["incident"], "Chamber unavailable")
            for d in range(start, end):
                active = [
                    b
                    for b in items
                    if b["status"] != "Released" and b["start"] <= d < b["end"]
                ]
                check(
                    g + sum(b["g"] for b in active) <= store["capacity"] * 1000
                    and not any(b["lot"] == l["id"] for b in active),
                    "Capacity or lot conflict",
                    409,
                )
            items.append(
                dict(
                    id=str(uuid4()),
                    lot=l["id"],
                    start=start,
                    end=end,
                    g=g,
                    rate=store["rate"],
                    status="Reserved",
                )
            )
        else:
            b = next((b for b in items if b["id"] == a.get("id")), None)
            check(b)
            if kind == "storage/intake":
                check(b["status"] == "Reserved" and not store["incident"])
                b.update(
                    status="Stored",
                    g=number("g", 1, b["g"]),
                    condition=label("condition"),
                    intake=stamp_now,
                    receipt=label("receipt"),
                )
            else:
                check(kind == "storage/release" and b["status"] == "Stored")
                b.update(
                    status="Released",
                    released_g=number("g", 0, b["g"]),
                    bill=number("bill"),
                    destination=label("destination"),
                    release=stamp_now,
                )
    else:
        check(False, "Unknown action", 404)
    for b in s["storage"]["bookings"]:
        if b["status"] != "Released":
            l = next(l for l in s["lots"] if l["id"] == b["lot"])
            check(
                not l["selected"] and l["g"] >= b["g"], "Lot reserved for storage", 409
            )
    if s["stage"] not in ("Awaiting approval", "Ready"):
        s["hold"] = None
    if change and editable:
        s["change"] = change
        if stage != "Draft":
            proposal(change)
    if (
        s["stage"] == "Awaiting approval"
        and s.get("confirmed")
        and all(s["decisions"].get(k) == "Accept" for k in s["proposed"]["shares"])
    ):
        s["stage"] = "Ready"
    s["events"].insert(
        0,
        dict(
            actor=name, action=kind, at=stamp_now, version=s["version"], detail=change
        ),
    )
    return s
