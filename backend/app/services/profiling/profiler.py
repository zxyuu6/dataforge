from typing import Dict, Any
import pandas as pd
import numpy as np
from app.services.semantic.classifier import infer_semantic_type

def generate_dataset_profile(df: pd.DataFrame) -> Dict[str, Any]:
    """
    Computes comprehensive statistical profiling on DataFrame (FR-013).
    """
    row_count = len(df)
    col_count = len(df.columns)
    duplicate_count = int(df.duplicated().sum())
    duplicate_ratio = (duplicate_count / max(row_count, 1)) * 100

    total_cells = row_count * max(col_count, 1)
    missing_cells = int(df.isna().sum().sum())
    completeness_score = max(0.0, 100.0 - (missing_cells / max(total_cells, 1) * 100))
    uniqueness_score = max(0.0, 100.0 - duplicate_ratio)
    quality_score = round((completeness_score * 0.7) + (uniqueness_score * 0.3), 1)

    columns_profile = []

    for col in df.columns:
        series = df[col]
        null_count = int(series.isna().sum())
        null_pct = round((null_count / max(row_count, 1)) * 100, 2)
        unique_count = int(series.nunique(dropna=True))
        physical_type = str(series.dtype)
        semantic_type = infer_semantic_type(str(col), series, row_count)

        col_meta: Dict[str, Any] = {
            "name": str(col),
            "physical_type": physical_type,
            "semantic_type": semantic_type,
            "null_count": null_count,
            "null_percentage": null_pct,
            "unique_count": unique_count,
            "cardinality_ratio": round(unique_count / max(row_count, 1), 4),
            "stats": {},
            "top_values": [],
            "distribution": []
        }

        if pd.api.types.is_numeric_dtype(series) and not pd.api.types.is_bool_dtype(series):
            clean_series = series.dropna()
            if not clean_series.empty:
                col_meta["stats"] = {
                    "min": float(clean_series.min()),
                    "max": float(clean_series.max()),
                    "mean": round(float(clean_series.mean()), 2),
                    "median": round(float(clean_series.median()), 2),
                    "std": round(float(clean_series.std()), 2) if len(clean_series) > 1 else 0.0,
                    "q25": round(float(clean_series.quantile(0.25)), 2),
                    "q75": round(float(clean_series.quantile(0.75)), 2),
                }
                try:
                    counts, bin_edges = np.histogram(clean_series, bins=min(7, max(3, unique_count)))
                    col_meta["distribution"] = [
                        {"bin": f"{round(bin_edges[i], 1)} - {round(bin_edges[i+1], 1)}", "count": int(counts[i])}
                        for i in range(len(counts))
                    ]
                except Exception:
                    col_meta["distribution"] = []
        else:
            clean_series = series.dropna().astype(str)
            if not clean_series.empty:
                val_counts = clean_series.value_counts().head(5)
                col_meta["top_values"] = [
                    {"value": str(k), "count": int(v), "percentage": round((v / max(row_count, 1)) * 100, 1)}
                    for k, v in val_counts.items()
                ]

        columns_profile.append(col_meta)

    return {
        "summary": {
            "row_count": row_count,
            "column_count": col_count,
            "duplicate_count": duplicate_count,
            "duplicate_percentage": round(duplicate_ratio, 2),
            "missing_cells": missing_cells,
            "quality_score": quality_score
        },
        "columns": columns_profile
    }
