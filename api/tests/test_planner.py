from api.app.planner import compare, morning, split


def test_fixture():
    s = morning()
    assert [(p["id"], p["eta"], p["net"]) for p in compare(s)] == [
        ("C", 500, 2050000),
        ("B", 520, 2020000),
        ("A", 490, 1880000),
    ]
    s["closed"] = ["XC"]
    b, a, c = compare(s)
    assert c["eta"] == 585 and b["shares"]["L1"]["net"] == 404000
    s["closed"].append("XB")
    assert compare(s)[0]["id"] == "A"
    s["capacity"] = 999
    assert "1 kg" in compare(s)[0]["reason"]


def test_boundary():
    s = morning()
    s["offers"][2]["cut"] = 500
    assert compare(s)[0]["id"] == "C"
    s["depart"] += 1
    assert compare(s)[0]["id"] == "B"
    s["depart"] = 601
    assert all(p["reason"] for p in compare(s))
    assert split(10000, dict(c=1, b=1, a=1)) == dict(a=3334, b=3333, c=3333)
    s = morning()
    s["loss"] = 14000
    b, c, _ = compare(s)
    assert b["id"] == "B" and b["net"] - c["net"] == 800
