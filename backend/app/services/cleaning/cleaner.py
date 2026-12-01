from typing import Dict, Any
import pandas as pd
import numpy as np

def _apply_cleaning_ops(df: pd.DataFrame, config: Dict[str, Any]):
    clean_df = df.copy()
    original_rows = len(clean_df)
    original_missing = int(clean_df.isna().sum().sum())
    original_duplicates = int(clean_df.duplicated().sum())
    actions_taken = []

    if config.get("remove_duplicates", False):
        clean_df = clean_df.drop_duplicates()
        actions_taken.append(f"Removed {original_duplicates} duplicate rows")

    mv_strategy = config.get("missing_values", {})
    if mv_strategy.get("drop_rows", False):
        before_drop = len(clean_df)
        clean_df = clean_df.dropna()
        dropped = before_drop - len(clean_df)
        actions_taken.append(f"Dropped {dropped} rows containing null values")
    else:
        num_strategy = mv_strategy.get("numeric_impute", "mean")
        for col in clean_df.select_dtypes(include=[np.number]).columns:
            nulls = int(clean_df[col].isna().sum())
            if nulls > 0:
                if num_strategy == "mean":
                    val = clean_df[col].mean()
                elif num_strategy == "median":
                    val = clean_df[col].median()
                else:
                    val = 0
                clean_df[col] = clean_df[col].fillna(val)
                actions_taken.append(f"Imputed {nulls} null(s) in '{col}' using {num_strategy}")

        for col in clean_df.select_dtypes(exclude=[np.number]).columns:
            nulls = int(clean_df[col].isna().sum())
            if nulls > 0:
                mode_val = clean_df[col].mode().iloc[0] if not clean_df[col].mode().empty else "Unknown"
                clean_df[col] = clean_df[col].fillna(mode_val)
                actions_taken.append(f"Imputed {nulls} null(s) in '{col}' with '{mode_val}'")

    if config.get("normalize_currency", False):
        for col in clean_df.select_dtypes(include=["object"]).columns:
            sample = clean_df[col].dropna().head(20).astype(str).tolist()
            if any("rp" in s.lower() or "$" in s for s in sample):
                try:
                    cleaned_col = clean_df[col].astype(str).str.replace(r"[^\d.-]", "", regex=True)
                    numeric_col = pd.to_numeric(cleaned_col, errors="coerce")
                    if numeric_col.notna().sum() > 0:
                        clean_df[col] = numeric_col
                        actions_taken.append(f"Normalized currency symbols in '{col}' to numeric values")
                except Exception:
                    pass

    if config.get("normalize_dates", False):
        for col in clean_df.select_dtypes(include=["object"]).columns:
            if any(kw in str(col).lower() for kw in ["tanggal", "tgl", "date", "periode"]):
                try:
                    parsed = pd.to_datetime(clean_df[col], errors="coerce")
                    if parsed.notna().sum() > len(clean_df) * 0.6:
                        clean_df[col] = parsed.dt.strftime("%Y-%m-%d")
                        actions_taken.append(f"Standardized date format in '{col}' to YYYY-MM-DD")
                except Exception:
                    pass

    if not actions_taken:
        actions_taken.append("No anomalies requiring transformation detected; data verified clean.")

    return clean_df, actions_taken, original_rows, original_missing, original_duplicates

def generate_cleaning_preview(df: pd.DataFrame, config: Dict[str, Any]) -> Dict[str, Any]:
    """Simulates cleaning operations without modifying stored data (FR-023)."""
    preview_df, actions_taken, orig_rows, orig_missing, orig_dups = _apply_cleaning_ops(df, config)
    return {
        "actions_taken": actions_taken,
        "metrics_before": {
            "row_count": orig_rows,
            "missing_cells": orig_missing,
            "duplicate_rows": orig_dups
        },
        "metrics_after": {
            "row_count": len(preview_df),
            "missing_cells": int(preview_df.isna().sum().sum()),
            "duplicate_rows": int(preview_df.duplicated().sum())
        },
        "preview_sample": preview_df.head(10).fillna("").to_dict(orient="records")
    }

def apply_cleaning_transformation(df: pd.DataFrame, config: Dict[str, Any], output_path: str) -> pd.DataFrame:
    """Executes transformation and persists to processed parquet storage (FR-024)."""
    clean_df, _, _, _, _ = _apply_cleaning_ops(df, config)
    clean_df.to_parquet(output_path, index=False)
    return clean_df
