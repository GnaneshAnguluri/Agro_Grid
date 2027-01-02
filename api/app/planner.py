import json
import re
from itertools import combinations, permutations
from pathlib import Path

import networkx as nx


def morning():
    for candidate in (
        Path(__file__).resolve().parents[1] / "data" / "morning.json",
        Path(__file__).resolve().parents[2] / "data" / "morning.json",
        Path("data/morning.json"),
    ):
        if candidate.is_file():
            return json.loads(candidate.read_text(encoding="utf8"))
    raise FileNotFoundError("data/morning.json")


def split(amount, weights):
    total = sum(weights.values())
    if not total:
        return {}
    ids = sorted(weights, key=lambda k: (-(amount * weights[k] % total), k))
    shares = {k: amount * w // total for k, w in weights.items()}
    for k in ids[: amount - sum(shares.values())]:
        shares[k] += 1
    return shares


def graph(s):
    g = nx.Graph()
    for id, t in s["roads"].items():
        if id not in s["closed"]:
            g.add_edge(*re.findall(r"[A-Z]\d?", id), weight=t, id=id)
    return g


def compare(s):
    g = graph(s)
    lots = [l for l in s["lots"] if l["selected"]]
    weights = {l["id"]: l["g"] for l in lots}
    mass = sum(weights.values())
    links = {}

    def leg(a, b):
        if (a, b) not in links:
            nodes = nx.dijkstra_path(g, a, b)
            edges = [g[u][v] for u, v in zip(nodes, nodes[1:])]
            links[a, b] = (
                sum(e["weight"] for e in edges),
                [e["id"] for e in edges],
                nodes[1:],
            )
        return links[a, b]

    plans = []
    for o in s["offers"]:
        mid = o["id"]
        route = None
        fixed = s.get("fixed", [])
        onboard = {x["id"] for x in fixed}
        for order in permutations(l for l in lots if l["id"] not in onboard):
            t = s["depart"]
            drive = 0
            u = fixed[-1]["node"] if fixed else "D"
            path = []
            nodes = [u]
            stops = fixed.copy()
            try:
                for l in (*order, dict(node=mid, ready=o["open"])):
                    dt, edges, via = leg(u, l["node"])
                    path += edges
                    nodes += via
                    drive += dt
                    u = l["node"]
                    t = max(t + dt, l["ready"])
                    if u != mid:
                        stops.append(dict(**l, time=t))
                        t += 5
            except (nx.NetworkXNoPath, nx.NodeNotFound):
                continue
            if route is None or (t, drive) < (route["eta"], route["drive"]):
                route = dict(
                    eta=t,
                    drive=drive,
                    path=path,
                    nodes=nodes,
                    stops=stops,
                    margin=o["cut"] - t,
                )
        reason = ""
        if not mass:
            reason = "Select harvests"
        elif not s["available"]:
            reason = "Truck unavailable"
        elif mass > s["capacity"] * 1000:
            reason = f"{mass / 1000 - s['capacity']:g} kg overload"
        elif not o["verified"]:
            reason = "Unconfirmed offer"
        elif s["depart"] > o["cut"]:
            reason = "Expired offer"
        elif any(l["grade"] != o["grade"] for l in lots):
            reason = "Grade mismatch"
        elif mass > o["capacity"] * 1000:
            reason = "Buyer capacity exceeded"
        elif not route:
            reason = "Unreachable"
        elif route["margin"] < 0:
            reason = f"{-route['margin']} min late"
        costs = split(o["fee"], weights)
        loss = min(mass, s.get("loss", 0)) if mid == "C" else 0
        losses = split(loss, weights)
        shares = {}
        for l in lots:
            k = l["id"]
            gross = ((l["g"] - losses[k]) * o["rate"] + 500) // 1000
            shares[k] = dict(
                net=gross - costs[k],
                fee=costs[k],
                solo=20 * l["g"] // 10 - l["solo"] * 100,
                g=l["g"],
            )
        plans.append(
            {
                **o,
                **(
                    route
                    or dict(stops=[], path=[], nodes=[], eta=None, drive=0, margin=None)
                ),
                "reason": reason,
                "shares": shares,
                "g": mass,
                "net": sum(a["net"] for a in shares.values()),
            }
        )
    return sorted(
        plans,
        key=lambda p: (
            bool(p["reason"]),
            -p["net"],
            -(p["margin"] or 0),
            p["drive"],
            p["id"],
        ),
    )


def groups(s):
    results = []
    held = {b["lot"] for b in s["storage"]["bookings"] if b["status"] != "Released"}
    eligible = [l["id"] for l in s["lots"] if l["id"] not in held]
    for n in range(1, len(eligible) + 1):
        for ids in combinations(eligible, n):
            p = compare(
                {**s, "lots": [dict(l, selected=l["id"] in ids) for l in s["lots"]]}
            )[0]
            if not p["reason"]:
                results.append(
                    dict(
                        ids=ids,
                        market=p["id"],
                        g=p["g"],
                        gain=p["net"] - sum(a["solo"] for a in p["shares"].values()),
                    )
                )
    return sorted(results, key=lambda r: -r["gain"])
