"""Small demo fleet. Quotes include the entire trip and are in paise."""

from .planner import groups


def vehicles(s):
    fleet = {
        "T2": {
            "capacity": 700,
            "available": True,
            "fees": {"A": 85000, "B": 190000, "C": 105000},
        },
        "T3": {
            "capacity": 2500,
            "available": True,
            "fees": {"A": 180000, "B": 320000, "C": 220000},
        },
        **s.get("other_trucks", {}),
    }
    fleet[s["vehicle"]] = dict(
        capacity=s["capacity"],
        available=s["available"],
        fees={o["id"]: o["fee"] for o in s["offers"]},
    )
    return fleet


def select_truck(s, truck):
    fleet = vehicles(s)
    config = fleet.pop(truck)
    s.update(
        vehicle=truck,
        capacity=config["capacity"],
        available=config["available"],
        other_trucks=fleet,
    )
    for o in s["offers"]:
        o["fee"] = config["fees"][o["id"]]


def recommendations(s):
    result = []
    for truck, config in vehicles(s).items():
        if not config["available"]:
            continue
        candidate = {**s, "offers": [o.copy() for o in s["offers"]]}
        select_truck(candidate, truck)
        for g in groups(candidate):
            result.append(
                dict(
                    **g,
                    vehicle=truck,
                    capacity=config["capacity"],
                    fee=config["fees"][g["market"]],
                )
            )
    return sorted(
        result, key=lambda r: (-r["gain"], -r["g"], r["fee"], r["vehicle"], r["ids"])
    )


def storage_offer(s, lot):
    store = s["storage"]
    day = 10
    current = [b for b in store["bookings"] if b["status"] != "Released"]
    booking = next((b for b in current if b["lot"] == lot["id"]), None)
    free = store["capacity"] * 1000 - sum(
        b["g"] for b in current if b["start"] <= day < b["end"]
    )
    return dict(
        available=not store["incident"] and free >= lot["g"] and not booking,
        booking=booking and booking["status"],
        rate=store["rate"],
        cost=(store["rate"] * lot["g"] + 500) // 1000,
        start=day,
        end=day + 1,
    )
