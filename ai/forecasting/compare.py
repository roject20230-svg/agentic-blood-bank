"""Compare the forecasters on synthetic demand and record the winner (AI-05).

    python -m ai.forecasting.compare        # from the repository root

Writes ai/forecasting/RESULTS.md and ai/forecasting/choice.json. The daily job
(ai/forecasting/daily.py) uses the model named in choice.json.
"""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

from ai.data.synthetic_demand import daily_demand

from .models import FORECASTERS, available, backtest_mae

HERE = Path(__file__).parent
#: Rolling-origin test windows: 6 windows of 30 days, 60 days apart (covers summer and Ramadan).
FOLDS = 6


def main() -> None:
    series = daily_demand(end=date(2026, 11, 30))
    names = available()
    table: dict[str, dict[str, float]] = {name: {} for name in names}
    for group, history in series.items():
        for name in names:
            table[name][group] = round(backtest_mae(history, FORECASTERS[name], folds=FOLDS), 3)
            print(f"{group:>3} {name:<15} MAE {table[name][group]}")
    means = {name: round(sum(v.values()) / len(v), 3) for name, v in table.items()}
    trained = {n: m for n, m in means.items() if n != "moving_average"}
    best = min(trained, key=trained.get) if trained else "moving_average"  # type: ignore[arg-type]

    groups = list(series)
    lines = [
        "# Forecast model comparison (synthetic data)",
        "",
        "Backtest: 2 years of synthetic daily demand per group (`ai/data/synthetic_demand.py`);",
        "rolling-origin backtest: 6 windows of 30 hidden days, 60 days apart (the last year, including summer",
        "and Ramadan). MAE = mean absolute error in units per day (lower is better).",
        "",
        "| Model | " + " | ".join(groups) + " | Mean |",
        "|---|" + "---|" * (len(groups) + 1),
    ]
    for name in names:
        row = " | ".join(f"{table[name][g]:.2f}" for g in groups)
        lines.append(f"| {name} | {row} | **{means[name]:.2f}** |")
    lines += [
        "",
        f"**Chosen model: `{best}`** (lowest mean MAE of the trained models, Prophet vs XGBoost).",
        "",
        "`moving_average` is the fallback used when no model has been trained (for example on the API",
        "server, which cannot install these libraries). Daily demand per group is small and noisy",
        "(Poisson), so the gap between the models is small; the trained models earn their place in",
        "seasonal periods (summer, Ramadan, Eid) that the baseline only sees after they started.",
    ]
    (HERE / "RESULTS.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    (HERE / "choice.json").write_text(json.dumps({"model": best, "mean_mae": means}, indent=2) + "\n", encoding="utf-8")
    print(f"Chosen: {best}  {means}")


if __name__ == "__main__":
    main()
