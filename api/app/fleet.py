"""Independent five-farm exercise. All solver weights in whole kg."""

from ortools.sat.python import cp_model
from pydantic import BaseModel, Field

from .planner import split


class Experiment(BaseModel):
    loads: list[int] = Field(min_length=5, max_length=5)
    medium: bool = True
    large: bool = True
    c_capacity: int = Field(ge=0, le=2000)
    extra_minutes: int = Field(ge=0, le=300)
    split_fee: int = Field(ge=0, le=100000)
    accepted: int = Field(ge=0, le=500)


def solve(a: Experiment):
    if any(not 1 <= x <= 5000 for x in a.loads) or a.accepted > a.loads[0]:
        raise ValueError("Check load or accepted weight")
    trucks = [(1000, 1500, True), (2500, 2500, a.medium), (5000, 4000, a.large)]
    m = cp_model.CpModel()
    x = [[m.new_bool_var(f"{i}-{j}") for j in range(3)] for i in range(5)]
    used = [m.new_bool_var(str(j)) for j in range(3)]
    for row in x:
        m.add(sum(row) <= 1)
    loads = [sum(w * r[j] for w, r in zip(a.loads, x)) for j in range(3)]
    for j, (cap, fee, on) in enumerate(trucks):
        m.add(loads[j] <= cap * used[j])
        m.add(used[j] <= int(on))
    m.maximize(sum(loads) * 10000 - sum(t[1] * u for t, u in zip(trucks, used)))
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 2
    code = solver.solve(m)
    if code not in [cp_model.OPTIMAL, cp_model.FEASIBLE]:
        return {"status": "Manual review", "trucks": []}
    chosen = [
        dict(
            capacity=cap,
            fee=fee,
            load=solver.value(loads[j]),
            lots=[i + 1 for i in range(5) if solver.value(x[i][j])],
        )
        for j, (cap, fee, _) in enumerate(trucks)
        if solver.value(used[j])
    ]
    total = sum(a.loads)
    unresolved = total - sum(t["load"] for t in chosen)
    # Independent single-vehicle quotes. Demo time matrix: C 08:10 then B at +35 min.
    choices = []
    if len(chosen) == 1 and not unresolved and total <= 2000:
        for dest, rate, fee, loss in [
            ("A", 20, 1500, 200),
            ("B", 25, 6000, 1500),
            ("C", 23, 2500, 500),
        ]:
            if dest == "C" and total > a.c_capacity:
                continue
            choices.append(
                dict(
                    route=dest,
                    gross=total * rate,
                    fee=fee,
                    loss=loss,
                    net=total * rate - fee - loss,
                )
            )
        c = min(total, a.c_capacity)
        if 0 < c < total and 490 + 35 + a.extra_minutes <= 540:
            gross = c * 23 + (total - c) * 25
            choices.append(
                dict(
                    route=f"C {c} kg → B {total - c} kg",
                    gross=gross,
                    fee=a.split_fee,
                    loss=600,
                    net=gross - a.split_fee - 600,
                )
            )
        choices.sort(key=lambda c: -c["net"])
    w = {str(i): g for i, g in enumerate(a.loads)}
    cost = split(250000, w)["0"]
    forecast_loss = split(50000, w)["0"]
    estimate = a.loads[0] * 2300 - cost - forecast_loss
    actual = a.accepted * 2300 - cost
    return dict(
        status="Optimal" if code == cp_model.OPTIMAL else "Best found",
        trucks=chosen,
        unresolved=unresolved,
        choices=choices,
        estimate=estimate,
        actual=actual,
        delta=actual - estimate,
    )
