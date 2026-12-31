import json, joblib, sklearn
from pathlib import Path
from datetime import date, timedelta
from sklearn.ensemble import RandomForestRegressor
from statistics import mean
from .prepare import args


def folder():
    if args().target != "price" or not Path("artifacts/current").exists():
        raise SystemExit("Unavailable: prepare approved observations first")
    return Path("artifacts") / Path("artifacts/current").read_text()


def train(rows):
    if not rows:
        raise ValueError("Insufficient training observations")
    start = date.fromisoformat(min(r["cutoff"] for r in rows))
    end = date.fromisoformat(max(r["date"] for r in rows))
    span = (end - start).days
    d1 = (start + timedelta(days=span * 2 // 3)).isoformat()
    d2 = (start + timedelta(days=span * 5 // 6)).isoformat()
    fit = [r for r in rows if r["date"] < d1]
    val = [r for r in rows if r["cutoff"] >= d1 and r["date"] < d2]
    test = [r for r in rows if r["cutoff"] >= d2]
    if min(len(fit), len(val), len(test)) < 10:
        raise ValueError("Insufficient chronological coverage")
    model = RandomForestRegressor(n_estimators=80, random_state=42, min_samples_leaf=3)
    model.fit([r["x"] for r in fit], [r["y"] for r in fit])
    for r in val + test:
        r["last"] = r["x"][0]
    baseline = min(
        ["last", "median"], key=lambda k: mean(abs(r[k] - r["y"]) for r in val)
    )

    def predict(data):
        return model.predict([r["x"] for r in data])

    residuals = sorted(abs(p - r["y"]) for p, r in zip(predict(val), val))
    radius = float(residuals[int(0.9 * (len(val) - 1))])
    return model, dict(
        validation_start=d1,
        test_start=d2,
        seed=42,
        version=sklearn.__version__,
        baseline=baseline,
        radius_paise=radius,
        rows=[
            dict(
                market=r["market"],
                date=r["date"],
                actual=r["y"],
                baseline=r[baseline],
                predicted=float(p),
            )
            for r, p in zip(test, predict(test))
        ],
    )


if __name__ == "__main__":
    d = folder()
    model, result = train(json.loads((d / "prepared.json").read_text())["features"])
    joblib.dump(model, d / "candidate.joblib")
    (d / "predictions.json").write_text(json.dumps(result))
