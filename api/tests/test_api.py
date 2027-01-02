import time
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from api.app import models, seed
from api.app.main import app


@pytest.fixture()
def user(tmp_path, monkeypatch):
    engine = create_engine("sqlite:///" + (tmp_path / "demo.sqlite").as_posix())
    monkeypatch.setattr(seed, "engine", engine)
    models.Session.configure(bind=engine)
    seed.seed()

    def login(name):
        c = TestClient(app, base_url="http://testserver/api/v1/")
        c.headers.update({"x-agro": "web"})
        assert (
            c.post(
                "login", json=dict(username=name, password="Morning-" + name)
            ).status_code
            == 200
        )
        c.headers.update({"x-csrf": c.get("state").json()["csrf"]})
        return c

    yield login
    models.Session.configure(bind=models.engine)
    engine.dispose()


def send(c, path, status=200, **params):
    a = {"request_id": str(uuid4()), **params}
    r = c.post(path, json=a)
    assert r.status_code == status, r.text
    return r.json()


def test_trip(user):
    ops = user("Coordinator")
    driver = user("Driver")
    asha = user("Asha")
    imran = user("Imran")
    meera = user("Meera")
    a = dict(
        request_id="one",
        weight_g=200000,
        grade="A",
        node="P1",
        ready=420,
        landmark="Pump",
    )
    send(asha, "lots", **a)
    assert send(asha, "lots", **a)["replayed"]
    send(asha, "lots", 409, **dict(a, weight_g=10))
    asha.post("logout")
    assert asha.get("state").status_code == 401
    asha = user("Asha")
    assert asha.get("state").json()["lot"]["landmark"] == "Pump"
    send(asha, "reset", 403)
    p = send(
        ops,
        "plans",
        201,
        lot_ids=["L1", "L2", "L3"],
        depart_at="2027-01-10T07:00:00+05:30",
        vehicle_id="T1",
    )
    assert p["net_paise"] == 2050000
    path = "plans/TR1/decisions"
    r = send(asha, path, version=1, decision="Accept")["receipt"]
    assert imran.get("receipts/" + r["ref"]).status_code == 404
    send(driver, "roads/XC/reports")
    assert send(ops, "plans/TR1/replan", version=1, edge="XC")["net_paise"] == 2020000
    assert send(asha, path, 409, version=1, decision="Accept")["code"] == "STALE_PLAN"
    for c in (asha, imran, meera):
        option = c.get("state").json()["options"][0]
        send(c, path, 409, version=2, decision="Accept")
        send(
            c,
            path,
            version=2,
            decision="Accept",
            acknowledge_loss=True,
            market=option["id"],
            net_paise=option["net"],
        )
    send(driver, "confirm", version=2)
    send(ops, "trips/TR1/dispatch", version=2)
    send(ops, "trips/TR1/dispatch", 409, version=2)
    pos = dict(vehicle_id="T1", measured=time.time(), lat=26, lng=80, accuracy=10)
    assert driver.post("trips/TR1/positions", json=pos).status_code == 200
    assert driver.post("trips/TR1/positions", json=pos).status_code == 409
    for kg in [200, 300, 500]:
        send(driver, "pickup", weight_g=kg * 1000, version=2)
    send(driver, "handover", proof="Slip", version=2)
    send(
        ops,
        "trips/TR1/delivery",
        version=2,
        L1=190000,
        L1_quality=10000,
        L2=300000,
        L2_quality=0,
        L3=500000,
        L3_quality=0,
        rate=2300,
        fee=280000,
        deductions=0,
        slip="A1",
    )
    assert asha.get("state").json()["receipt"]["actual"] == 381000
    send(asha, "dispute", reason="Incorrect charge")
    send(ops, "adjust", lot="L1", delta=500, evidence="Correction")
    assert asha.get("state").json()["receipt"]["actual"] == 381500


def test_scenario_storage(user):
    c = user("Coordinator")
    store = user("Storage")
    sid = c.post("scenarios").json()["id"]
    r = c.post(
        f"scenarios/{sid}/runs",
        json=dict(
            closed=[], loss=14000, available=True, capacity=1500, storage_capacity=0
        ),
    ).json()
    assert r["after"][0]["id"] == "B"
    assert c.get("state").json()["market_id"] == "C"
    send(
        c,
        "settings",
        L1=False,
        L2=True,
        L3=True,
        capacity=1200,
        depart=420,
        available=True,
        A=120000,
        B=280000,
        C=150000,
    )
    a = dict(start=1, end=3, g=200000, lot="L1")
    id = send(c, "storage/bookings", **a)["storage"]["bookings"][0]["id"]
    send(c, "storage/bookings", 409, **a)
    send(store, "storage/intake", id=id, g=199000, condition="Good", receipt="1")
    send(store, "storage/release", id=id, g=198000, bill=100, destination="A")
    send(store, "storage/settings", incident=True, rate=80, capacity=10000)
    send(c, "storage/bookings", 422, **a)


def test_farmer_chooses_alternative(user):
    ops = user("Coordinator")
    farmer = user("Asha")
    driver = user("Driver")
    decide = "plans/TR1/decisions"
    send(
        ops,
        "plans",
        201,
        lot_ids=["L1", "L2", "L3"],
        depart_at="2027-01-10T07:00:00+05:30",
        vehicle_id="T1",
    )
    send(farmer, decide, decision="Accept", version=1)
    send(ops, "road", edge="XC", version=1)
    assert farmer.get("state").json()["loss"] == 6000
    send(farmer, decide, 422, decision="Request", market="C", version=2)
    send(farmer, decide, decision="Request", market="A", version=2)
    send(ops, "trips/TR1/dispatch", 409, version=2)
    send(driver, "review-market", 403, market="A", version=2)
    send(ops, "review-market", 422, market="C", version=2)
    result = send(ops, "review-market", market="A", version=2)
    assert (
        result["market_id"] == "A"
        and result["version"] == 3
        and not result["decisions"]
    )
    assert farmer.get("state").json()["options"][0]["net"] == 376000
    send(
        farmer,
        decide,
        409,
        decision="Accept",
        market="B",
        net_paise=404000,
        acknowledge_loss=True,
        version=3,
    )
    for c in [farmer, user("Imran"), user("Meera")]:
        net = c.get("state").json()["options"][0]["net"]
        r = send(
            c,
            decide,
            decision="Accept",
            market="A",
            net_paise=net,
            acknowledge_loss=True,
            version=3,
        )
        assert r["receipt"]["loss_acknowledged"]
    send(driver, "confirm", version=3)
    assert send(ops, "trips/TR1/dispatch", version=3)["locked"]["id"] == "A"


def test_storage_instead_of_reroute(user):
    ops = user("Coordinator")
    farmer = user("Asha")
    send(
        ops,
        "plans",
        201,
        lot_ids=["L1", "L2", "L3"],
        depart_at="2027-01-10T07:00:00+05:30",
        vehicle_id="T1",
    )
    send(ops, "road", version=1, edge="XC")
    send(
        user("Imran"),
        "plans/TR1/decisions",
        version=2,
        decision="Accept",
        market="B",
        acknowledge_loss=True,
        net_paise=606000,
    )
    state = farmer.get("state").json()
    assert state["cold"]["cost"] == 16000
    body = dict(revision=state["revision"], version=2, weight_g=200000, cost=16000)
    send(ops, "store-lot", 403, **body)
    send(farmer, "store-lot", 409, **dict(body, cost=1))
    result = send(farmer, "store-lot", **body)
    assert result["cold"]["booking"] == "Reserved"
    assert not result["lot"]["selected"]
    send(farmer, "store-lot", 409, **body)
    state = ops.get("state").json()
    assert not state["decisions"] and not state["hold"] and state["stage"] == "Draft"
    assert all("L1" not in m["ids"] for m in state["matches"])
    send(ops, "trips/TR1/dispatch", 409, version=2)


def test_match_and_switch(user):
    ops = user("Coordinator")
    state = ops.get("state").json()
    assert state["matches"][0]["gain"] == 290000
    small = next(m for m in state["matches"] if m["vehicle"] == "T2")
    assert small["g"] <= 700000
    body = dict(version=0, revision=state["revision"], **small)
    send(ops, "match", 409, **dict(body, gain=0))
    result = send(ops, "match", **body)
    assert result["vehicle"] == "T2" and result["capacity"] == 700
    assert result["best"]["fee"] == small["fee"]
    assert any(m["vehicle"] == "T1" for m in result["matches"])
    send(ops, "demo-switch", 403, username="Unknown")
    send(ops, "demo-switch", username="Asha")
    snapshot = ops.get("state").json()
    assert snapshot["user"] == "Asha" and "lots" not in snapshot
    send(ops, "reset", 403)
