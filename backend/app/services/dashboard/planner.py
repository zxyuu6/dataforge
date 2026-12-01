import json
import re
from typing import Dict, Any, List, Optional
import pandas as pd
from app.services.analytics.duckdb_engine import duckdb_engine
from app.services.ai_provider import llm_provider

NUMERIC_SEMANTICS = {"Currency", "Quantity", "Percentage", "Measurement"}
DIMENSION_SEMANTICS = {"Category", "Geography", "Boolean"}

def _quote_ident(name: str) -> str:
    return '"' + str(name).replace('"', '""') + '"'

def _find_best_columns_for_instruction(
    instruction: str,
    columns: List[Dict[str, Any]],
    df: pd.DataFrame
) -> Dict[str, Any]:
    text = (instruction or "").lower()

    date_cols = [c for c in columns if c["semantic_type"] == "Date"]
    geo_cols = [c for c in columns if c["semantic_type"] == "Geography"]
    cat_cols = [c for c in columns if c["semantic_type"] in {"Category", "Boolean"}]
    currency_cols = [c for c in columns if c["semantic_type"] == "Currency"]
    qty_cols = [c for c in columns if c["semantic_type"] in {"Quantity", "Measurement", "Percentage"}]
    numeric_cols = [c for c in columns if c["semantic_type"] in NUMERIC_SEMANTICS]

    # Pick primary metric based on instruction or semantic priority (Currency > Quantity > Measurement > Percentage)
    chosen_metric = None
    for c in numeric_cols:
        col_l = c["column_name"].lower().replace("_", " ")
        if any(tok in text for tok in col_l.split() if len(tok) > 2):
            chosen_metric = c
            break
    if not chosen_metric:
        if "penjualan" in text or "omset" in text or "revenue" in text or "harga" in text or "sales" in text:
            chosen_metric = next((c for c in numeric_cols if any(k in c["column_name"].lower() for k in ["total", "penjualan", "revenue", "sales", "harga"])), None)
        if not chosen_metric:
            chosen_metric = (currency_cols or qty_cols or numeric_cols or [None])[0]

    secondary_metric = next((c for c in numeric_cols if chosen_metric and c["column_name"] != chosen_metric["column_name"]), None)

    # Pick dimension prioritized by instruction keywords
    chosen_dim = None
    for c in geo_cols + cat_cols:
        col_l = c["column_name"].lower().replace("_", " ")
        if any(tok in text for tok in col_l.split() if len(tok) > 2):
            chosen_dim = c
            break
    if not chosen_dim and any(w in text for w in ["wilayah", "kota", "daerah", "provinsi", "cabang", "region", "area"]):
        chosen_dim = geo_cols[0] if geo_cols else None
    if not chosen_dim:
        # Prefer low-to-medium cardinality categorical/geography column
        candidates = [c for c in (cat_cols + geo_cols) if 1 < df[c["column_name"]].nunique(dropna=True) <= 25]
        chosen_dim = candidates[0] if candidates else ((cat_cols + geo_cols)[0] if (cat_cols or geo_cols) else None)

    secondary_dim = next(
        (c for c in (cat_cols + geo_cols) if chosen_dim and c["column_name"] != chosen_dim["column_name"] and 1 < df[c["column_name"]].nunique(dropna=True) <= 15),
        None
    )

    chosen_date = date_cols[0] if date_cols else None

    return {
        "metric": chosen_metric,
        "secondary_metric": secondary_metric,
        "dimension": chosen_dim,
        "secondary_dimension": secondary_dim,
        "date": chosen_date,
        "all_numeric": numeric_cols,
        "all_dimensions": geo_cols + cat_cols
    }

def plan_context_aware_widgets(
    dataset_name: str,
    columns: List[Dict[str, Any]],
    df: pd.DataFrame,
    instruction: Optional[str] = None
) -> List[Dict[str, Any]]:
    """
    Context-Aware Universal Dashboard Planner (FR-025, FR-026, FR-032).
    Never forces inappropriate chart types onto incompatible schemas.
    """
    picks = _find_best_columns_for_instruction(instruction or "", columns, df)
    metric = picks["metric"]
    sec_metric = picks["secondary_metric"]
    dim = picks["dimension"]
    sec_dim = picks["secondary_dimension"]
    date_col = picks["date"]

    widgets: List[Dict[str, Any]] = []
    col_names = {c["column_name"] for c in columns}

    # Optional LLM enhancement if configured, validated strictly against existing columns
    if instruction and llm_provider.is_configured():
        schema_desc = [{"name": c["column_name"], "semantic_type": c["semantic_type"], "unique": int(df[c["column_name"]].nunique())} for c in columns]
        llm_plan = llm_provider.generate_json_or_text(
            system_prompt="You are a BI Dashboard Planner. Return JSON array of widgets with keys: widget_type (kpi,bar,line,pie,donut,table), title, metric_column, dimension_column, aggregation (SUM,AVG,COUNT), rationale. Use ONLY exact column names from schema.",
            user_prompt=f"Dataset: {dataset_name}\nSchema: {json.dumps(schema_desc)}\nInstruction: {instruction}",
            expect_json=True
        )
        if isinstance(llm_plan, list) and len(llm_plan) >= 2:
            valid_llm_widgets = []
            for idx, w in enumerate(llm_plan[:6]):
                w_type = w.get("widget_type")
                m_col = w.get("metric_column")
                d_col = w.get("dimension_column")
                if w_type in {"kpi", "bar", "line", "pie", "donut", "table"}:
                    if m_col and m_col not in col_names:
                        continue
                    if d_col and d_col not in col_names:
                        continue
                    valid_llm_widgets.append({
                        "widget_type": w_type,
                        "widget_config": {
                            "title": w.get("title", f"Widget {idx+1}"),
                            "metric": m_col,
                            "dimension": d_col,
                            "aggregation": w.get("aggregation", "SUM"),
                            "rationale": w.get("rationale", "LLM context-aware selection")
                        },
                        "position_json": {"x": (idx % 2) * 6, "y": idx // 2, "w": 6 if w_type != "kpi" else 3, "h": 4 if w_type != "kpi" else 2}
                    })
            if len(valid_llm_widgets) >= 2:
                return valid_llm_widgets

    # Deterministic Context-Aware Planner (FR-032)
    # 1. KPI Cards (row count + up to 2 primary metric KPIs)
    widgets.append({
        "widget_type": "kpi",
        "widget_config": {
            "title": "Total Observasi / Baris",
            "metric": None,
            "dimension": None,
            "aggregation": "COUNT",
            "rationale": "Ringkasan cakupan data aktif"
        },
        "position_json": {"x": 0, "y": 0, "w": 3, "h": 2}
    })

    if metric:
        agg = "AVG" if metric["semantic_type"] in {"Percentage", "Measurement"} else "SUM"
        agg_label = "Rata-rata" if agg == "AVG" else "Total"
        widgets.append({
            "widget_type": "kpi",
            "widget_config": {
                "title": f"{agg_label} {metric['column_name'].replace('_', ' ').title()}",
                "metric": metric["column_name"],
                "dimension": None,
                "aggregation": agg,
                "semantic_type": metric["semantic_type"],
                "rationale": f"Metrik utama ({metric['semantic_type']}) terdeteksi"
            },
            "position_json": {"x": 3, "y": 0, "w": 3, "h": 2}
        })

    if sec_metric:
        agg2 = "AVG" if sec_metric["semantic_type"] in {"Percentage", "Measurement"} else "SUM"
        agg_label2 = "Rata-rata" if agg2 == "AVG" else "Total"
        widgets.append({
            "widget_type": "kpi",
            "widget_config": {
                "title": f"{agg_label2} {sec_metric['column_name'].replace('_', ' ').title()}",
                "metric": sec_metric["column_name"],
                "dimension": None,
                "aggregation": agg2,
                "semantic_type": sec_metric["semantic_type"],
                "rationale": f"Metrik pendukung ({sec_metric['semantic_type']})"
            },
            "position_json": {"x": 6, "y": 0, "w": 3, "h": 2}
        })

    if dim:
        widgets.append({
            "widget_type": "kpi",
            "widget_config": {
                "title": f"Segmen {dim['column_name'].replace('_', ' ').title()}",
                "metric": dim["column_name"],
                "dimension": None,
                "aggregation": "COUNT_DISTINCT",
                "rationale": f"Kardinalitas unik dimensi {dim['semantic_type']}"
            },
            "position_json": {"x": 9, "y": 0, "w": 3, "h": 2}
        })

    # 2. Temporal Line Chart (ONLY when valid Date column with >= 2 unique points exists)
    if date_col and df[date_col["column_name"]].nunique(dropna=True) >= 2 and metric:
        agg = "AVG" if metric["semantic_type"] in {"Percentage", "Measurement"} else "SUM"
        widgets.append({
            "widget_type": "line",
            "widget_config": {
                "title": f"Tren {metric['column_name'].replace('_', ' ').title()} per {date_col['column_name'].replace('_', ' ').title()}",
                "metric": metric["column_name"],
                "dimension": date_col["column_name"],
                "aggregation": agg,
                "rationale": "Kolom temporal valid terdeteksi -> cocok untuk analisis tren (Line Chart)"
            },
            "position_json": {"x": 0, "y": 1, "w": 8, "h": 4}
        })

    # 3. Categorical / Geographic Bar Chart
    if dim and metric:
        agg = "AVG" if metric["semantic_type"] in {"Percentage", "Measurement"} else "SUM"
        widgets.append({
            "widget_type": "bar",
            "widget_config": {
                "title": f"Perbandingan {metric['column_name'].replace('_', ' ').title()} berdasarkan {dim['column_name'].replace('_', ' ').title()}",
                "metric": metric["column_name"],
                "dimension": dim["column_name"],
                "aggregation": agg,
                "limit": 10,
                "rationale": f"Dimensi {dim['semantic_type']} tepat untuk perbandingan kategori teratas (Bar Chart)"
            },
            "position_json": {"x": 0, "y": 2, "w": 6, "h": 4}
        })
    elif dim:
        widgets.append({
            "widget_type": "bar",
            "widget_config": {
                "title": f"Distribusi Frekuensi {dim['column_name'].replace('_', ' ').title()}",
                "metric": None,
                "dimension": dim["column_name"],
                "aggregation": "COUNT",
                "limit": 10,
                "rationale": "Dataset kategorikal tanpa metrik numerik utama -> distribusi frekuensi (Bar Chart)"
            },
            "position_json": {"x": 0, "y": 2, "w": 6, "h": 4}
        })

    # 4. Donut / Pie Chart (ONLY if low cardinality <= 8)
    donut_dim = sec_dim or dim
    if donut_dim and 2 <= df[donut_dim["column_name"]].nunique(dropna=True) <= 8:
        donut_metric = metric
        agg = "SUM" if (donut_metric and donut_metric["semantic_type"] not in {"Percentage", "Measurement"}) else ("AVG" if donut_metric else "COUNT")
        widgets.append({
            "widget_type": "donut",
            "widget_config": {
                "title": f"Proporsi berdasarkan {donut_dim['column_name'].replace('_', ' ').title()}",
                "metric": donut_metric["column_name"] if donut_metric else None,
                "dimension": donut_dim["column_name"],
                "aggregation": agg,
                "rationale": f"Kardinalitas rendah ({df[donut_dim['column_name']].nunique()} kategori) -> proporsi ideal dengan Donut Chart"
            },
            "position_json": {"x": 6, "y": 2, "w": 6, "h": 4}
        })
    elif sec_dim and metric:
        agg = "AVG" if metric["semantic_type"] in {"Percentage", "Measurement"} else "SUM"
        widgets.append({
            "widget_type": "bar",
            "widget_config": {
                "title": f"Top {sec_dim['column_name'].replace('_', ' ').title()} ({metric['column_name'].replace('_', ' ').title()})",
                "metric": metric["column_name"],
                "dimension": sec_dim["column_name"],
                "aggregation": agg,
                "limit": 10,
                "rationale": "Kardinalitas tinggi (>8 kategori) -> dialihkan dari Pie ke Bar Chart demi keterbacaan"
            },
            "position_json": {"x": 6, "y": 2, "w": 6, "h": 4}
        })

    # 5. Summary Data Table
    widgets.append({
        "widget_type": "table",
        "widget_config": {
            "title": "Ringkasan Data Terperinci",
            "metric": metric["column_name"] if metric else None,
            "dimension": dim["column_name"] if dim else None,
            "aggregation": "RAW",
            "limit": 15,
            "rationale": "Inspeksi baris aktual untuk verifikasi dan audit"
        },
        "position_json": {"x": 0, "y": 3, "w": 12, "h": 4}
    })

    return widgets

def execute_widget_query(
    df: pd.DataFrame,
    widget_type: str,
    config: Dict[str, Any],
    filters: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Executes read-only DuckDB query for a widget with optional global dashboard filters (FR-029).
    """
    where_clauses: List[str] = []
    if filters:
        date_col = filters.get("date_column")
        date_from = filters.get("date_from")
        date_to = filters.get("date_to")
        if date_col and date_col in df.columns:
            q_dc = _quote_ident(date_col)
            if date_from:
                safe_from = str(date_from).replace("'", "''")
                where_clauses.append(f"CAST({q_dc} AS VARCHAR) >= '{safe_from}'")
            if date_to:
                safe_to = str(date_to).replace("'", "''")
                where_clauses.append(f"CAST({q_dc} AS VARCHAR) <= '{safe_to}'")

        for col_filter_key in ["category_filter", "geography_filter"]:
            cf = filters.get(col_filter_key)
            if isinstance(cf, dict) and cf.get("column") in df.columns and cf.get("value"):
                q_col = _quote_ident(cf["column"])
                safe_val = str(cf["value"]).replace("'", "''")
                where_clauses.append(f"CAST({q_col} AS VARCHAR) = '{safe_val}'")

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""

    metric = config.get("metric")
    dimension = config.get("dimension")
    agg = (config.get("aggregation") or "SUM").upper()
    limit = int(config.get("limit") or 12)

    if metric and metric not in df.columns:
        metric = None
    if dimension and dimension not in df.columns:
        dimension = None

    if widget_type == "table":
        sql = f"SELECT * FROM dataset {where_sql} LIMIT {limit}"
        res = duckdb_engine.execute_query(df, sql)
        return {"type": "table", "columns": res["columns"], "rows": res["rows"], "sql": sql}

    if widget_type == "kpi":
        if agg == "COUNT" or not metric:
            sql = f"SELECT COUNT(*) AS value FROM dataset {where_sql}"
        elif agg == "COUNT_DISTINCT":
            q_m = _quote_ident(metric)
            sql = f"SELECT COUNT(DISTINCT {q_m}) AS value FROM dataset {where_sql}"
        else:
            q_m = _quote_ident(metric)
            fn = agg if agg in {"SUM", "AVG", "MIN", "MAX"} else "SUM"
            sql = f"SELECT COALESCE({fn}(TRY_CAST({q_m} AS DOUBLE)), 0) AS value FROM dataset {where_sql}"
        res = duckdb_engine.execute_query(df, sql)
        val = res["rows"][0]["value"] if res["rows"] else 0
        return {"type": "kpi", "value": round(float(val), 2) if isinstance(val, (int, float)) else val, "sql": sql}

    # Chart widgets: line, bar, pie, donut
    if not dimension:
        return {"type": widget_type, "categories": [], "values": [], "sql": ""}

    q_dim = _quote_ident(dimension)
    if metric and agg in {"SUM", "AVG", "MIN", "MAX"}:
        q_m = _quote_ident(metric)
        agg_expr = f"ROUND(COALESCE({agg}(TRY_CAST({q_m} AS DOUBLE)), 0), 2)"
    else:
        agg_expr = "COUNT(*)"

    if widget_type == "line":
        sql = (
            f"SELECT CAST({q_dim} AS VARCHAR) AS label, {agg_expr} AS value "
            f"FROM dataset {where_sql} "
            f"GROUP BY {q_dim} ORDER BY {q_dim} ASC LIMIT 60"
        )
    else:
        sql = (
            f"SELECT CAST({q_dim} AS VARCHAR) AS label, {agg_expr} AS value "
            f"FROM dataset {where_sql} "
            f"GROUP BY {q_dim} ORDER BY value DESC LIMIT {limit}"
        )

    res = duckdb_engine.execute_query(df, sql)
    return {
        "type": widget_type,
        "categories": [str(r["label"]) for r in res["rows"]],
        "values": [r["value"] for r in res["rows"]],
        "rows": res["rows"],
        "sql": sql
    }
