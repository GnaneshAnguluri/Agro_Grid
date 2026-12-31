from statistics import mean
from .train import folder
import json


def score(report):
    def metrics(rows):
        err = lambda key: [abs(r[key] - r["actual"]) for r in rows]
        return dict(
            count=len(rows),
            mae_INR_kg=mean(err("predicted")) / 100,
            baseline_mae_INR_kg=mean(err("baseline")) / 100,
            interval_coverage=mean(
                e <= report["radius_paise"] for e in err("predicted")
            ),
        )

    rows = report["rows"]
    return dict(
        status="offline candidate only",
        overall=metrics(rows),
        markets={
            m: metrics([r for r in rows if r["market"] == m])
            for m in sorted({r["market"] for r in rows})
        },
    )


if __name__ == "__main__":
    d = folder()
    result = score(json.loads((d / "predictions.json").read_text()))
    (d / "report.json").write_text(json.dumps(result, indent=2))
    print(result)
