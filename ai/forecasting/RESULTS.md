# Forecast model comparison (synthetic data)

Backtest: 2 years of synthetic daily demand per group (`ai/data/synthetic_demand.py`);
rolling-origin backtest: 6 windows of 30 hidden days, 60 days apart (the last year, including summer
and Ramadan). MAE = mean absolute error in units per day (lower is better).

| Model | O+ | A+ | B+ | AB+ | O- | A- | B- | AB- | Mean |
|---|---|---|---|---|---|---|---|---|---|
| moving_average | 3.68 | 3.24 | 2.66 | 1.52 | 1.16 | 0.95 | 0.80 | 0.52 | **1.82** |
| xgboost | 3.67 | 3.24 | 2.76 | 1.47 | 1.03 | 0.98 | 0.78 | 0.52 | **1.81** |
| prophet | 3.65 | 2.99 | 2.68 | 1.45 | 1.07 | 0.95 | 0.76 | 0.52 | **1.76** |

**Chosen model: `prophet`** (lowest mean MAE of the trained models, Prophet vs XGBoost).

`moving_average` is the fallback used when no model has been trained (for example on the API
server, which cannot install these libraries). Daily demand per group is small and noisy
(Poisson), so the gap between the models is small; the trained models earn their place in
seasonal periods (summer, Ramadan, Eid) that the baseline only sees after they started.
