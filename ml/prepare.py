"""Offline observation import. No field from this table is a bookable offer."""

from datetime import datetime, date, timezone, timedelta
from pathlib import Path
from decimal import Decimal
from csv import DictReader
import argparse, hashlib, json, shutil
from statistics import median, mean


def args():
    p = argparse.ArgumentParser()
    p.add_argument(
        "--target", required=True, choices=["price", "demand", "quality_loss"]
    )
    p.add_argument("--input", type=Path, default=Path("imports/prices.csv"))
    return p.parse_args()


def prepare(path):
    groups = {}
    errors = []
    seen = set()
    with path.open(encoding="utf-8-sig", newline="") as f:
        for line, row in enumerate(DictReader(f), 2):
            try:
                key = tuple(
                    row[k].strip()
                    for k in [
                        "source",
                        "state",
                        "district",
                        "market_id",
                        "crop",
                        "variety",
                        "grade",
                    ]
                )
                if not all(key):
                    raise ValueError("missing identifier")
                day = date.fromisoformat(row["date"])
                observed = datetime.fromisoformat(row["available_at"])
                if (
                    observed.utcoffset() is None
                    or observed.astimezone(
                        timezone(timedelta(hours=5, minutes=30))
                    ).date()
                    != day
                ):
                    raise ValueError("not available by close of day")
                mult = {"INR/kg": 100, "INR/quintal": 1}[row["price_unit"]]
                values = [
                    Decimal(row[k]) * mult
                    for k in ["min_price", "modal_price", "max_price"]
                ]
                if not all(
                    v.is_finite() and v >= 0 and v == int(v) for v in values
                ) or values != sorted(values):
                    raise ValueError("invalid range or fractional paise")
                if (key, day) in seen:
                    raise ValueError("duplicate observation")
                seen.add((key, day))
                groups.setdefault(key, []).append((day, int(values[1])))
            except (
                ValueError,
                ArithmeticError,
                KeyError,
                TypeError,
                AttributeError,
            ) as ex:
                errors.append(dict(line=line, reason=str(ex)))
    features = []
    coverage = []
    for key, rows in groups.items():
        rows.sort()
        series = []
        coverage.append(
            dict(
                series=key,
                first=rows[0][0].isoformat(),
                last=rows[-1][0].isoformat(),
                missing_calendar_days=(rows[-1][0] - rows[0][0]).days + 1 - len(rows),
            )
        )
        for i, (day, price) in enumerate(rows[:-1]):
            series.append(price)
            if len(series) < 28:
                continue
            target, y = rows[i + 1]
            features.append(
                dict(
                    market=key[3],
                    series=key,
                    cutoff=day.isoformat(),
                    date=target.isoformat(),
                    x=[
                        price,
                        series[-8],
                        mean(series[-7:]),
                        mean(series[-28:]),
                        max(series[-7:]) - min(series[-7:]),
                        day.month,
                        day.weekday(),
                    ],
                    median=median(series[-7:]),
                    y=y,
                )
            )
    return dict(
        features=features,
        accepted=len(seen),
        rejected=errors,
        coverage=coverage,
        sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
        received_at=datetime.now(timezone.utc).isoformat(),
    )


def run():
    a = args()
    if a.target != "price" or not a.input.exists():
        raise SystemExit(
            "Unavailable: supply approved price observations. Demand and quality require separate labelled records."
        )
    batch = prepare(a.input)
    dest = Path("artifacts") / batch["sha256"]
    dest.mkdir(exist_ok=True, parents=True)
    shutil.copyfile(a.input, dest / "raw.csv")
    (dest / "prepared.json").write_text(json.dumps(batch))
    Path("artifacts/current").write_text(batch["sha256"])
    print(batch["accepted"], "accepted,", len(batch["rejected"]), "rejected")


if __name__ == "__main__":
    run()
