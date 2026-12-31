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
            act("decisions", "farmer", name, decision="Accept")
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
