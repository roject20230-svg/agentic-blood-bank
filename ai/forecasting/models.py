"""Demand forecasters (AI-01…05): baseline, XGBoost and Prophet, plus a backtest.

Every forecaster has the same shape: `fit_predict(history, horizon) -> [units per day]`,
where history is [(day, units), ...] ending yesterday. XGBoost and Prophet are
optional imports: without them only the baseline is available.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from datetime import date, timedelta

from .baseline import moving_average

Forecaster = Callable[[list[tuple[date, int]], int], list[float]]
LAGS = (1, 2, 3, 7, 14, 28)


def _features(values: list[float], day: date) -> list[float]:
    """Lags, rolling means and calendar features for the day after `values`."""
    lags = [values[-lag] for lag in LAGS]
    doy = day.timetuple().tm_yday
    return [
        *lags,
        sum(values[-7:]) / 7,
        sum(values[-28:]) / 28,
        float(day.weekday()),
        float(day.month),
        math.sin(2 * math.pi * doy / 365.25),
        math.cos(2 * math.pi * doy / 365.25),
    ]


def xgboost_forecast(history: list[tuple[date, int]], horizon: int) -> list[float]:
    """Gradient-boosted trees on lag + calendar features, forecasting one day at a time."""
    import numpy as np
    import xgboost as xgb

    values = [float(u) for _, u in history]
    days = [d for d, _ in history]
    start = max(LAGS)
    x = [_features(values[:i], days[i]) for i in range(start, len(values))]
    y = values[start:]
    params = {"objective": "count:poisson", "max_depth": 4, "eta": 0.05, "subsample": 0.9, "seed": 2026}
    model = xgb.train(params, xgb.DMatrix(np.array(x), label=np.array(y)), num_boost_round=300)
    out: list[float] = []
    last = days[-1]
    for step in range(1, horizon + 1):
        row = xgb.DMatrix(np.array([_features(values, last + timedelta(days=step))]))
        pred = float(model.predict(row)[0])
        out.append(max(0.0, pred))
        values.append(pred)
    return out


def prophet_forecast(history: list[tuple[date, int]], horizon: int) -> list[float]:
    """Prophet with weekly and yearly seasonality."""
    import logging

    import pandas as pd
    from prophet import Prophet

    logging.getLogger("cmdstanpy").setLevel(logging.WARNING)
    logging.getLogger("prophet").setLevel(logging.ERROR)  # "less than 2 years of history" on backtest windows
    frame = pd.DataFrame({"ds": [d for d, _ in history], "y": [u for _, u in history]})
    model = Prophet(weekly_seasonality=True, yearly_seasonality=True, daily_seasonality=False)
    model.fit(frame)
    future = model.make_future_dataframe(periods=horizon, include_history=False)
    return [max(0.0, float(v)) for v in model.predict(future)["yhat"]]


FORECASTERS: dict[str, Forecaster] = {
    "moving_average": moving_average,
    "xgboost": xgboost_forecast,
    "prophet": prophet_forecast,
}


def available() -> list[str]:
    """Forecasters whose libraries are installed here."""
    names = ["moving_average"]
    for name, module in (("xgboost", "xgboost"), ("prophet", "prophet")):
        try:
            __import__(module)
            names.append(name)
        except ImportError:
            pass
    return names


def backtest_mae(
    history: list[tuple[date, int]], forecaster: Forecaster, holdout: int = 30, folds: int = 1, step: int = 60
) -> float:
    """Mean absolute error (units per day) of predicting `holdout` hidden days.

    With `folds` > 1 the test window moves back `step` days each time (rolling origin),
    so one quiet or busy month does not decide the result.
    """
    errors: list[float] = []
    for fold in range(folds):
        end = len(history) - fold * step
        train, test = history[: end - holdout], history[end - holdout : end]
        predicted = forecaster(train, holdout)
        errors.extend(abs(p - u) for p, (_, u) in zip(predicted, test, strict=True))
    return sum(errors) / len(errors)
