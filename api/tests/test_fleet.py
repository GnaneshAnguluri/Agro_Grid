from api.app.fleet import Experiment, solve


def test_fleet():
    a = Experiment(
        loads=[500, 300, 400, 600, 200],
        c_capacity=1200,
        extra_minutes=0,
        split_fee=4000,
        accepted=490,
    )
    r = solve(a)
    assert r["trucks"][0]["capacity"] == 2500
    assert [o["net"] for o in r["choices"]][:2] == [43000, 42500]
    assert r["actual"] == 1064500 and r["delta"] == -10500
    a.extra_minutes = 16
    assert solve(a)["choices"][0]["route"] == "B"
    a.medium = a.large = False
    assert solve(a)["unresolved"] == 1000
