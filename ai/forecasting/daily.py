"""Daily forecast run, in GitHub Actions (free CPU; the API server cannot install Prophet/XGBoost).

    API_URL=https://…/api JOBS_TOKEN=… python -m ai.forecasting.daily

1. GET  {API_URL}/jobs/demand-history/  units issued per group per day (synthetic in the demo);
2. fit the model named in choice.json for each group, plus a 6-window backtest for its MAE;
3. POST {API_URL}/jobs/forecasts/      7- and 30-day totals, the model name and MAE.
The API stores them; the admin screen (S-51) only reads what was stored.
If a group has too little history the baseline is used for it, and the API's own
run_daily() keeps a moving-average forecast when this job never runs.
"""

from __future__ import annotations

import json
import os
import urllib.request
from datetime import date
from pathlib import Path

from .models import FORECASTERS, backtest_mae

#: Two seasons of history give the trained models something to learn from.
MIN_HISTORY_DAYS = 120


def _call(method: str, path: str, body: object | None = None) -> object:
    request = urllib.request.Request(  # noqa: S310 - fixed https API URL from a repository variable
        f"{os.environ['API_URL'].rstrip('/')}{path}",
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"X-Jobs-Token": os.environ["JOBS_TOKEN"], "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=120) as response:  # noqa: S310
        return json.loads(response.read() or b"null")


def forecast_all(history: dict[str, list[tuple[date, int]]], model: str) -> list[dict[str, object]]:
    rows = []
    for group, series in history.items():
        name = model if len(series) >= MIN_HISTORY_DAYS else "moving_average"
        forecaster = FORECASTERS[name]
        daily = forecaster(series, 30)
        folds = 6 if len(series) >= 30 + 5 * 60 + MIN_HISTORY_DAYS else 1
        mae = backtest_mae(series, forecaster, folds=folds) if len(series) > 60 else None
        rows.append(
            {
                "blood_group": group,
                "next_7_days": round(sum(daily[:7]), 1),
                "next_30_days": round(sum(daily), 1),
                "model": name,
                "mae": None if mae is None else round(mae, 3),
            }
        )
    return rows


def main() -> None:
    model = json.loads((Path(__file__).parent / "choice.json").read_text(encoding="utf-8"))["model"]
    raw = _call("GET", "/jobs/demand-history/")
    history = {
        group: [(date.fromisoformat(day), units) for day, units in points]
        for group, points in raw["groups"].items()  # type: ignore[index]
    }
    rows = forecast_all(history, model)
    result = _call("POST", "/jobs/forecasts/", {"forecasts": rows})
    print(json.dumps(result))


if __name__ == "__main__":
    main()
