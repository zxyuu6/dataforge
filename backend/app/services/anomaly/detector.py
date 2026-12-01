from typing import Dict, Any, List
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from fastapi import HTTPException, status

def detect_anomalies(
    df: pd.DataFrame,
    target_col: str,
    method: str = "iqr",
    z_threshold: float = 2.5,
    contamination: float = 0.05
) -> Dict[str, Any]:
    """
    Detects statistical anomalies using IQR, Z-score, or Isolation Forest (FR-044, FR-045).
    Explicitly frames extreme values as statistical anomalies rather than automatic data errors.
    """
    if target_col not in df.columns:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Kolom '{target_col}' tidak ditemukan.")

    series = pd.to_numeric(df[target_col], errors="coerce")
    valid_mask = series.notna()
    valid_vals = series[valid_mask]

    if len(valid_vals) < 5:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Minimal 5 observasi numerik valid diperlukan untuk deteksi anomali."
        )

    anomalies: List[Dict[str, Any]] = []
    lower_bound = None
    upper_bound = None

    if method == "z_score":
        mean_v = float(valid_vals.mean())
        std_v = float(valid_vals.std()) or 1e-9
        z_scores = (valid_vals - mean_v) / std_v
        lower_bound = round(mean_v - z_threshold * std_v, 2)
        upper_bound = round(mean_v + z_threshold * std_v, 2)
        flagged_idx = z_scores[abs(z_scores) > z_threshold].index
        for idx in flagged_idx:
            z = float(z_scores.loc[idx])
            anomalies.append({
                "row_index": int(idx),
                "value": round(float(series.loc[idx]), 2),
                "score": round(abs(z), 2),
                "direction": "Tinggi Ekstrem" if z > 0 else "Rendah Ekstrem",
                "reason": f"Z-score = {z:.2f} melebihi batas ±{z_threshold} standar deviasi (rata-rata {mean_v:.2f}).",
                "context": {str(k): (v.item() if hasattr(v, "item") else str(v)) for k, v in df.loc[idx].items()}
            })
        method_label = f"Z-Score (threshold ±{z_threshold})"

    elif method == "isolation_forest":
        X = valid_vals.values.reshape(-1, 1)
        iso = IsolationForest(contamination=min(0.25, max(0.01, contamination)), random_state=42)
        preds = iso.fit_predict(X)
        scores = -iso.decision_function(X)
        median_v = float(valid_vals.median())
        for pos, (idx, pred) in enumerate(zip(valid_vals.index, preds)):
            if pred == -1:
                val = float(series.loc[idx])
                anomalies.append({
                    "row_index": int(idx),
                    "value": round(val, 2),
                    "score": round(float(scores[pos]), 3),
                    "direction": "Tinggi Ekstrem" if val > median_v else "Rendah Ekstrem",
                    "reason": f"Terisolasi oleh Isolation Forest sebagai titik penyimpangan dari distribusi mayoritas (median {median_v:.2f}).",
                    "context": {str(k): (v.item() if hasattr(v, "item") else str(v)) for k, v in df.loc[idx].items()}
                })
        method_label = f"Isolation Forest (contamination={contamination})"

    else:  # IQR
        q1 = float(valid_vals.quantile(0.25))
        q3 = float(valid_vals.quantile(0.75))
        iqr = q3 - q1
        lower_bound = round(q1 - 1.5 * iqr, 2)
        upper_bound = round(q3 + 1.5 * iqr, 2)
        flagged_idx = valid_vals[(valid_vals < lower_bound) | (valid_vals > upper_bound)].index
        for idx in flagged_idx:
            val = float(series.loc[idx])
            anomalies.append({
                "row_index": int(idx),
                "value": round(val, 2),
                "score": round(abs(val - (q1 + q3) / 2) / max(iqr, 1e-9), 2),
                "direction": "Tinggi Ekstrem" if val > upper_bound else "Rendah Ekstrem",
                "reason": f"Nilai {val:,.2f} berada di luar rentang normal IQR [{lower_bound:,.2f} .. {upper_bound:,.2f}].",
                "context": {str(k): (v.item() if hasattr(v, "item") else str(v)) for k, v in df.loc[idx].items()}
            })
        method_label = "Interquartile Range (IQR 1.5x)"

    # All points summary for scatter/line chart highlighting
    sample_points = []
    flagged_set = {a["row_index"] for a in anomalies}
    for idx, val in valid_vals.head(200).items():
        sample_points.append({
            "index": int(idx),
            "value": round(float(val), 2),
            "is_anomaly": int(idx) in flagged_set
        })

    return {
        "method": method,
        "method_label": method_label,
        "target_column": target_col,
        "total_checked": int(len(valid_vals)),
        "anomaly_count": len(anomalies),
        "anomaly_rate_pct": round((len(anomalies) / len(valid_vals)) * 100, 2),
        "bounds": {"lower": lower_bound, "upper": upper_bound},
        "note": "Nilai ekstrem yang terdeteksi merupakan anomali statistik dan tidak otomatis berarti kesalahan input (perlu verifikasi konteks bisnis).",
        "anomalies": anomalies[:50],
        "series": sample_points
    }
