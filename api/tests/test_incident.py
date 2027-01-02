from types import SimpleNamespace
from datetime import timedelta
import pytest
from fastapi import HTTPException
from api.app import workflow as w
from api.app.planner import morning


def test_expiry_and_replan(monkeypatch):
    s = morning()

    def act(kind, role="ops", name="Coordinator", **a):
        return w.apply(s, SimpleNamespace(role=role, username=name), kind, a)

    def approve():
        for name in ["Asha", "Imran", "Meera"]:
            l = next(l for l in s["lots"] if l["name"] == name)
            act(
                "decisions",
                "farmer",
                name,
                decision="Accept",
                acknowledge_loss=True,
                market=s["proposed"]["id"],
                net_paise=s["proposed"]["shares"][l["id"]]["net"],
            )
        act("confirm", "driver", "Driver")
        act("dispatch")

    act(
        "plans",
        vehicle_id="T1",
        lot_ids=["L1", "L2", "L3"],
        depart_at="2027-01-10T07:00:00+05:30",
    )
    future = w.now() + timedelta(minutes=16)
    monkeypatch.setattr(w, "now", lambda: future)
    with pytest.raises(HTTPException):
        act("decisions", "farmer", "Asha", decision="Accept")
    act("renew")
    approve()
    act("pickup", "driver", "Driver", weight_g=200000)
    act("road", edge="XC")
    act("reroute", restart=435)
    assert s["picked"] == {"L1": 200000}
    assert s["proposed"]["nodes"][0] == "P1" and s["proposed"]["id"] == "B"
    assert s["proposed"]["eta"] == 520
    with pytest.raises(HTTPException):
        act("dispatch")
    approve()
    act("pickup", "driver", "Driver", weight_g=300000)
    assert s["picked"] == {"L1": 200000, "L2": 300000}


def test_reduced_amount_survives_renewal_and_decline(monkeypatch):
    s = morning()
    ops = SimpleNamespace(role="ops", username="Coordinator")
    asha = SimpleNamespace(role="farmer", username="Asha")
    w.apply(
        s,
        ops,
        "plans",
        dict(
            vehicle_id="T1",
            lot_ids=["L1", "L2", "L3"],
            depart_at="2027-01-10T07:00:00+05:30",
        ),
    )
    w.apply(s, ops, "road", dict(edge="XC"))
    future = w.now() + timedelta(minutes=16)
    monkeypatch.setattr(w, "now", lambda: future)
    w.apply(s, ops, "renew", {})
    assert w.project(s, asha)["loss"] == 6000
    with pytest.raises(HTTPException):
        w.apply(s, asha, "decisions", dict(decision="Accept"))
    w.apply(s, asha, "decisions", dict(decision="Decline"))
    assert s["stage"] == "Draft" and not s["hold"]
    with pytest.raises(HTTPException):
        w.apply(s, ops, "dispatch", {})


def test_solo_loss_on_first_proposal():
    s = morning()
    for o in s["offers"]:
        o["fee"] += 500000
    ops = SimpleNamespace(role="ops", username="Coordinator")
    asha = SimpleNamespace(role="farmer", username="Asha")
    w.apply(
        s,
        ops,
        "plans",
        dict(
            vehicle_id="T1",
            lot_ids=["L1", "L2", "L3"],
            depart_at="2027-01-10T07:00:00+05:30",
        ),
    )
    assert w.project(s, asha)["loss"] == 30000
    with pytest.raises(HTTPException):
        w.apply(s, asha, "decisions", dict(decision="Accept"))
