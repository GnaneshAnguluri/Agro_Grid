from datetime import date, timedelta
from ml.prepare import prepare
from ml.train import train
from ml.evaluate import score


def test_offline_price(tmp_path):
    p = tmp_path / "prices.csv"
    lines = [
        "date,state,district,market_id,crop,variety,grade,price_unit,min_price,modal_price,max_price,available_at,source"
    ]
    for i in range(150):
        day = date(2024, 1, 1) + timedelta(days=i)
        lines.append(
            f"{day},UP,Lucknow,C,Tomato,local,A,INR/quintal,2000,2300,2600,{day}T19:00:00+05:30,test"
        )
    lines.append(lines[-1])
    lines.append(lines[-1].replace("INR/quintal", "unknown"))
    p.write_text("\n".join(lines))
    batch = prepare(p)
    assert len(batch["rejected"]) == 2
    rows = batch["features"]
    assert rows[0]["y"] == 2300
    assert all(r["cutoff"] < r["date"] for r in rows)
    _, result = train(rows)
    assert score(result)["overall"]["count"] > 10
