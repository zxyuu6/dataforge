import math
from typing import Dict, Any, List
import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from statsmodels.tsa.holtwinters import SimpleExpSmoothing, Holt
from statsmodels.tsa.arima.model import ARIMA
from fastapi import HTTPException, status

def check_forecasting_eligibility(df: pd.DataFrame, date_col: str, target_col: str) -> Dict[str, Any]:
    """Validates dataset eligibility for time-series forecasting (FR-041)."""
    reasons = []
    if date_col not in df.columns:
        reasons.append(f"Kolom waktu '{date_col}' tidak ditemukan.")
    if target_col not in df.columns:
        reasons.append(f"Kolom target numerik '{target_col}' tidak ditemukan.")
    if reasons:
        return {"eligible": False, "reasons": reasons, "series_length": 0}

    work = df[[date_col, target_col]].copy()
    # Handle integer years like 2021, 2022 cleanly
    if pd.api.types.is_integer_dtype(work[date_col]) and work[date_col].between(1900, 2100).all():
        work["_dt"] = pd.to_datetime(work[date_col].astype(str) + "-01-01", errors="coerce")
    else:
        work["_dt"] = pd.to_datetime(work[date_col], errors="coerce")
    work["_val"] = pd.to_numeric(work[target_col], errors="coerce")
    work = work.dropna(subset=["_dt", "_val"])

    if work.empty:
        return {"eligible": False, "reasons": ["Tidak ada pasangan tanggal dan nilai numerik yang valid."], "series_length": 0}

    agg = work.groupby("_dt", as_index=False)["_val"].sum().sort_values("_dt")
    n_obs = len(agg)
    if n_obs < 6:
        reasons.append(f"Observasi historis terlalu sedikit ({n_obs} periode unik). Minimal dibutuhkan 6 periode waktu untuk forecasting yang andal.")

    return {
        "eligible": len(reasons) == 0,
        "reasons": reasons,
        "series_length": n_obs
    }

def _calc_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> Dict[str, float]:
    mae = float(np.mean(np.abs(y_true - y_pred)))
    rmse = float(np.sqrt(np.mean((y_true - y_pred) ** 2)))
    non_zero = y_true != 0
    mape = float(np.mean(np.abs((y_true[non_zero] - y_pred[non_zero]) / y_true[non_zero])) * 100) if np.any(non_zero) else 0.0
    return {"mae": round(mae, 2), "rmse": round(rmse, 2), "mape": round(mape, 2)}

def run_forecast(
    df: pd.DataFrame,
    date_col: str,
    target_col: str,
    method: str = "exponential_smoothing",
    horizon: int = 7
) -> Dict[str, Any]:
    """
    Runs time-series forecasting with temporal validation split (FR-042, FR-043).
    Supported methods: moving_average, exponential_smoothing, regression, arima.
    """
    eligibility = check_forecasting_eligibility(df, date_col, target_col)
    if not eligibility["eligible"]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Dataset belum memenuhi syarat forecasting: " + " ".join(eligibility["reasons"])
        )

    work = df[[date_col, target_col]].copy()
    is_year_only = pd.api.types.is_integer_dtype(work[date_col]) and work[date_col].between(1900, 2100).all()
    if is_year_only:
        work["_dt"] = pd.to_datetime(work[date_col].astype(str) + "-01-01", errors="coerce")
    else:
        work["_dt"] = pd.to_datetime(work[date_col], errors="coerce")
    work["_val"] = pd.to_numeric(work[target_col], errors="coerce")
    agg = work.dropna(subset=["_dt", "_val"]).groupby("_dt", as_index=False)["_val"].sum().sort_values("_dt").reset_index(drop=True)

    y = agg["_val"].values.astype(float)
    dates = agg["_dt"].tolist()
    n = len(y)

    # Infer average step delta for future dates
    if n >= 2:
        diffs = np.diff(agg["_dt"].values).astype("timedelta64[D]").astype(int)
        step_days = max(1, int(np.median(diffs)))
    else:
        step_days = 1

    future_dates = [dates[-1] + pd.Timedelta(days=step_days * (i + 1)) for i in range(horizon)]

    # Temporal split for error evaluation (last 20%, min 2 points)
    test_size = max(2, min(int(n * 0.2), n - 4))
    y_train, y_test = y[:-test_size], y[-test_size:]

    def _fit_predict(series: np.ndarray, steps: int, selected_method: str):
        if selected_method == "moving_average":
            w = min(3, len(series))
            avg = float(np.mean(series[-w:]))
            preds = np.array([avg] * steps)
            resid_std = float(np.std(series[-min(10, len(series)):]))
            return preds, resid_std, f"Moving Average (window={w})"

        elif selected_method == "regression":
            X_tr = np.arange(len(series)).reshape(-1, 1)
            model = LinearRegression().fit(X_tr, series)
            X_fut = np.arange(len(series), len(series) + steps).reshape(-1, 1)
            preds = model.predict(X_fut)
            in_pred = model.predict(X_tr)
            resid_std = float(np.std(series - in_pred))
            return preds, resid_std, "Linear Regression Baseline"

        elif selected_method == "arima":
            try:
                model = ARIMA(series, order=(1, 1, 1)).fit()
                preds = np.asarray(model.forecast(steps=steps))
                resid_std = float(np.std(model.resid))
                return preds, resid_std, "ARIMA(1,1,1)"
            except Exception:
                try:
                    model = SimpleExpSmoothing(series, initialization_method="estimated").fit(optimized=True)
                    preds = np.asarray(model.forecast(steps))
                    resid_std = float(np.std(series - model.fittedvalues))
                    return preds, resid_std, "Simple Exponential Smoothing (ARIMA fallback)"
                except Exception:
                    alpha = 0.4
                    level = float(series[0])
                    for val in series[1:]:
                        level = alpha * float(val) + (1 - alpha) * level
                    return np.array([level] * steps), float(np.std(series)), "Exponential Smoothing (alpha=0.4)"

        else:  # exponential_smoothing
            try:
                model = Holt(series, initialization_method="estimated").fit(optimized=True)
                model_label = "Holt Exponential Smoothing (Trend)"
                preds = np.asarray(model.forecast(steps))
                resid_std = float(np.std(series - model.fittedvalues))
                return preds, resid_std, model_label
            except Exception:
                try:
                    model = SimpleExpSmoothing(series, initialization_method="estimated").fit(optimized=True)
                    preds = np.asarray(model.forecast(steps))
                    resid_std = float(np.std(series - model.fittedvalues))
                    return preds, resid_std, "Simple Exponential Smoothing"
                except Exception:
                    alpha = 0.4
                    level = float(series[0])
                    for val in series[1:]:
                        level = alpha * float(val) + (1 - alpha) * level
                    return np.array([level] * steps), float(np.std(series)), "Exponential Smoothing (alpha=0.4)"

    val_preds, _, _ = _fit_predict(y_train, test_size, method)
    metrics = _calc_metrics(y_test, val_preds)

    full_preds, resid_std, model_info = _fit_predict(y, horizon, method)
    resid_std = max(resid_std, float(np.std(y)) * 0.1)

    historical_points = [
        {
            "date": d.strftime("%Y") if is_year_only else d.strftime("%Y-%m-%d"),
            "actual": round(float(val), 2)
        }
        for d, val in zip(dates, y)
    ]

    forecast_points = []
    for i, (fd, fval) in enumerate(zip(future_dates, full_preds)):
        margin = 1.96 * resid_std * math.sqrt(i + 1) * 0.5
        val_clean = max(0.0, float(fval)) if np.all(y >= 0) else float(fval)
        forecast_points.append({
            "date": fd.strftime("%Y") if is_year_only else fd.strftime("%Y-%m-%d"),
            "forecast": round(val_clean, 2),
            "lower": round(max(0.0, val_clean - margin) if np.all(y >= 0) else val_clean - margin, 2),
            "upper": round(val_clean + margin, 2)
        })

    return {
        "method": method,
        "model_info": model_info,
        "date_column": date_col,
        "target_column": target_col,
        "horizon": horizon,
        "metrics": metrics,
        "historical": historical_points,
        "forecast": forecast_points
    }
