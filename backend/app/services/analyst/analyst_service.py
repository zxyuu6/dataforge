import json
import re
from typing import Dict, Any, List, Optional
import pandas as pd
from app.services.analytics.duckdb_engine import duckdb_engine
from app.services.ai_provider import llm_provider

NUMERIC_SEMANTICS = {"Currency", "Quantity", "Percentage", "Measurement"}

def _quote_ident(name: str) -> str:
    return '"' + str(name).replace('"', '""') + '"'

def _extract_matching_column(question_lower: str, columns: List[Dict[str, Any]], preferred_semantics: Optional[set] = None) -> Optional[Dict[str, Any]]:
    best_col = None
    best_score = 0
    for c in columns:
        if preferred_semantics and c["semantic_type"] not in preferred_semantics:
            continue
        cname = c["column_name"].lower()
        tokens = [t for t in re.split(r"[_\s]+", cname) if len(t) >= 2]
        score = 0
        if cname in question_lower:
            score += 5
        for t in tokens:
            if t in question_lower:
                score += 2
        if score > best_score:
            best_score = score
            best_col = c
    return best_col

def _format_num(val: Any, semantic: str = "Quantity") -> str:
    if val is None:
        return "N/A"
    try:
        num = float(val)
        if semantic == "Currency":
            return f"Rp {num:,.0f}".replace(",", ".")
        if semantic == "Percentage":
            return f"{num:.2f}%"
        if num.is_integer():
            return f"{int(num):,}".replace(",", ".")
        return f"{num:,.2f}".replace(",", ".")
    except Exception:
        return str(val)

def analyze_question(
    question: str,
    dataset_name: str,
    columns: List[Dict[str, Any]],
    df: pd.DataFrame
) -> Dict[str, Any]:
    """
    Natural Language AI Data Analyst (FR-033 through FR-040).
    Generates read-only SQL, validates against schema, executes on DuckDB,
    and returns verifiable evidence-based answers with full traceability.
    """
    q_lower = question.strip().lower()
    col_names = [c["column_name"] for c in columns]

    numeric_cols = [c for c in columns if c["semantic_type"] in NUMERIC_SEMANTICS]
    dim_cols = [c for c in columns if c["semantic_type"] in {"Category", "Geography", "Boolean"}]
    date_cols = [c for c in columns if c["semantic_type"] == "Date"]

    # Check if user asks about an explicit domain concept not in dataset (Insufficient Data Check FR-040)
    impossible_keywords = ["gaji karyawan", "password", "nik penduduk", "rekening bank", "bitcoin", "saham bbca"]
    for kw in impossible_keywords:
        if kw in q_lower and not any(kw.split()[0] in cn.lower() for cn in col_names):
            return {
                "answer": f"Data tidak mencukupi untuk menjawab pertanyaan ini. Dataset '{dataset_name}' tidak memiliki kolom yang berkaitan dengan '{kw}'. Kolom yang tersedia adalah: {', '.join(col_names)}.",
                "sufficient_data": False,
                "traceability": {
                    "dataset": dataset_name,
                    "columns_used": [],
                    "filters": [],
                    "period": "N/A",
                    "sql_query": None,
                    "execution_time_ms": 0
                },
                "data": []
            }

    # Try LLM SQL Generation if configured
    if llm_provider.is_configured():
        schema_str = json.dumps([{"name": c["column_name"], "type": c["physical_type"], "semantic": c["semantic_type"]} for c in columns])
        llm_out = llm_provider.generate_json_or_text(
            system_prompt=(
                "You are a verifiable DuckDB SQL analyst. Table name is 'dataset'. "
                "Return JSON: {\"sufficient_data\": bool, \"sql\": str, \"columns_used\": [str], \"intent\": str, \"limitation\": str}. "
                "Use ONLY double-quoted exact column names from schema. Strictly SELECT only. If dataset lacks required columns, set sufficient_data=false."
            ),
            user_prompt=f"Dataset: {dataset_name}\nSchema: {schema_str}\nQuestion: {question}",
            expect_json=True
        )
        if isinstance(llm_out, dict):
            if not llm_out.get("sufficient_data", True):
                return {
                    "answer": llm_out.get("limitation") or f"Data pada '{dataset_name}' tidak mencukupi untuk menjawab pertanyaan tersebut secara akurat.",
                    "sufficient_data": False,
                    "traceability": {"dataset": dataset_name, "columns_used": [], "filters": [], "period": "N/A", "sql_query": None, "execution_time_ms": 0},
                    "data": []
                }
            sql = llm_out.get("sql")
            if sql:
                try:
                    exec_res = duckdb_engine.execute_query(df, sql)
                    narrative = llm_provider.generate_json_or_text(
                        system_prompt="Summarize the verified query results concisely in Bahasa Indonesia (or match user language). Cite ONLY numbers present in the result JSON. Never invent numbers.",
                        user_prompt=f"Question: {question}\nSQL: {sql}\nResult rows: {json.dumps(exec_res['rows'][:20])}"
                    )
                    return {
                        "answer": narrative or f"Ditemukan {exec_res['row_count']} baris hasil analisis dari dataset '{dataset_name}'.",
                        "sufficient_data": True,
                        "traceability": {
                            "dataset": dataset_name,
                            "columns_used": llm_out.get("columns_used", []),
                            "filters": [],
                            "period": _infer_period_range(df, date_cols),
                            "sql_query": sql,
                            "execution_time_ms": exec_res["execution_time_ms"]
                        },
                        "data": exec_res["rows"][:25]
                    }
                except Exception:
                    pass  # Fall through cleanly to deterministic SQL engine

    # Deterministic Verifiable Intent & SQL Engine
    # 1. Detect Intent
    is_trend = any(w in q_lower for w in ["tren", "trend", "bulanan", "harian", "tahunan", "per bulan", "per tahun", "perkembangan", "waktu"])
    is_avg = any(w in q_lower for w in ["rata-rata", "rata rata", "average", "avg", "mean"])
    is_min = any(w in q_lower for w in ["terendah", "paling sedikit", "minimum", "min", "paling rendah", "terkecil", "lowest"])
    is_max = any(w in q_lower for w in ["terlaris", "tertinggi", "terbanyak", "terbesar", "top", "paling laris", "paling tinggi", "maksimum", "max", "highest"])
    is_count = any(w in q_lower for w in ["berapa banyak baris", "jumlah transaksi", "berapa transaksi", "total baris", "count"])

    # 2. Match Metric & Dimension
    metric_col = _extract_matching_column(q_lower, columns, NUMERIC_SEMANTICS)
    if not metric_col:
        if "penjualan" in q_lower or "omset" in q_lower or "pendapatan" in q_lower or "sales" in q_lower:
            metric_col = next((c for c in numeric_cols if any(k in c["column_name"].lower() for k in ["total", "penjualan", "revenue", "harga"])), None)
        elif "stok" in q_lower or "persediaan" in q_lower or "stock" in q_lower:
            metric_col = next((c for c in numeric_cols if any(k in c["column_name"].lower() for k in ["stok", "stock", "jumlah", "qty"])), None)
    if not metric_col and numeric_cols:
        metric_col = numeric_cols[0]

    dim_col = _extract_matching_column(q_lower, columns, {"Category", "Geography", "Boolean"})
    if not dim_col and any(w in q_lower for w in ["wilayah", "kota", "provinsi", "daerah", "cabang", "region", "kecamatan"]):
        dim_col = next((c for c in dim_cols if c["semantic_type"] == "Geography"), None)
    if not dim_col and any(w in q_lower for w in ["produk", "barang", "item", "kategori", "komoditas"]):
        dim_col = next((c for c in dim_cols if any(k in c["column_name"].lower() for k in ["produk", "komoditas", "kategori", "nama"])), dim_cols[0] if dim_cols else None)

    date_col = date_cols[0] if date_cols else None

    if not metric_col and not is_count and not dim_col:
        return {
            "answer": f"Dataset '{dataset_name}' tidak memiliki kolom numerik atau kategorikal yang cukup untuk menjawab pertanyaan '{question}'.",
            "sufficient_data": False,
            "traceability": {"dataset": dataset_name, "columns_used": [], "filters": [], "period": "N/A", "sql_query": None, "execution_time_ms": 0},
            "data": []
        }

    # 3. Build Read-Only DuckDB SQL
    used_cols: List[str] = []
    agg_fn = "AVG" if is_avg else "SUM"
    agg_desc = "rata-rata" if is_avg else "total"

    if is_trend and date_col and metric_col:
        qd = _quote_ident(date_col["column_name"])
        qm = _quote_ident(metric_col["column_name"])
        used_cols = [date_col["column_name"], metric_col["column_name"]]
        sql = f"SELECT CAST({qd} AS VARCHAR) AS periode, ROUND({agg_fn}(TRY_CAST({qm} AS DOUBLE)), 2) AS nilai FROM dataset GROUP BY {qd} ORDER BY {qd} ASC LIMIT 50"
        res = duckdb_engine.execute_query(df, sql)
        rows = res["rows"]
        if not rows:
            answer = "Tidak ada data deret waktu yang tersedia."
        else:
            first_r, last_r = rows[0], rows[-1]
            answer = (
                f"Berdasarkan analisis tren kolom `{metric_col['column_name']}` per `{date_col['column_name']}` "
                f"pada dataset **{dataset_name}** ({len(rows)} periode): nilai awal tercatat **{_format_num(first_r['nilai'], metric_col['semantic_type'])}** "
                f"({first_r['periode']}) dan periode terbaru **{_format_num(last_r['nilai'], metric_col['semantic_type'])}** ({last_r['periode']})."
            )
    elif (dim_col or is_max or is_min) and (dim_col or dim_cols) and metric_col:
        target_dim = dim_col or dim_cols[0]
        q_dim = _quote_ident(target_dim["column_name"])
        q_m = _quote_ident(metric_col["column_name"])
        used_cols = [target_dim["column_name"], metric_col["column_name"]]
        order_dir = "ASC" if is_min else "DESC"
        sql = (
            f"SELECT CAST({q_dim} AS VARCHAR) AS kategori, ROUND({agg_fn}(TRY_CAST({q_m} AS DOUBLE)), 2) AS nilai, COUNT(*) AS jumlah_data "
            f"FROM dataset GROUP BY {q_dim} ORDER BY nilai {order_dir} LIMIT 10"
        )
        res = duckdb_engine.execute_query(df, sql)
        rows = res["rows"]
        top_r = rows[0] if rows else None
        if top_r:
            rank_word = "terendah" if is_min else "tertinggi"
            answer = (
                f"Berdasarkan perhitungan `{agg_fn}({metric_col['column_name']})` yang dikelompokkan menurut `{target_dim['column_name']}` "
                f"pada **{dataset_name}**: posisi {rank_word} adalah **{top_r['kategori']}** dengan nilai **{_format_num(top_r['nilai'], metric_col['semantic_type'])}** "
                f"(dari {top_r['jumlah_data']} baris data)."
            )
        else:
            answer = "Tidak ditemukan baris data yang memenuhi kriteria."
    elif metric_col and not is_count:
        q_m = _quote_ident(metric_col["column_name"])
        used_cols = [metric_col["column_name"]]
        sql = (
            f"SELECT ROUND(SUM(TRY_CAST({q_m} AS DOUBLE)), 2) AS total_nilai, "
            f"ROUND(AVG(TRY_CAST({q_m} AS DOUBLE)), 2) AS rata_rata, "
            f"MIN(TRY_CAST({q_m} AS DOUBLE)) AS minimum, "
            f"MAX(TRY_CAST({q_m} AS DOUBLE)) AS maksimum, "
            f"COUNT(*) AS total_baris FROM dataset"
        )
        res = duckdb_engine.execute_query(df, sql)
        rows = res["rows"]
        r = rows[0]
        primary_val = r["rata_rata"] if is_avg else r["total_nilai"]
        answer = (
            f"Untuk kolom `{metric_col['column_name']}` pada **{dataset_name}** ({r['total_baris']} baris): "
            f"{agg_desc}nya adalah **{_format_num(primary_val, metric_col['semantic_type'])}** "
            f"(Total: {_format_num(r['total_nilai'], metric_col['semantic_type'])}, "
            f"Rata-rata: {_format_num(r['rata_rata'], metric_col['semantic_type'])}, "
            f"Rentang: {_format_num(r['minimum'], metric_col['semantic_type'])} s/d {_format_num(r['maksimum'], metric_col['semantic_type'])})."
        )
    else:
        sql = "SELECT COUNT(*) AS total_baris FROM dataset"
        res = duckdb_engine.execute_query(df, sql)
        rows = res["rows"]
        answer = f"Dataset **{dataset_name}** memiliki total **{rows[0]['total_baris']}** baris observasi aktif."

    return {
        "answer": answer,
        "sufficient_data": True,
        "traceability": {
            "dataset": dataset_name,
            "columns_used": used_cols,
            "filters": [],
            "period": _infer_period_range(df, date_cols),
            "sql_query": sql,
            "execution_time_ms": res["execution_time_ms"]
        },
        "data": rows
    }

def _infer_period_range(df: pd.DataFrame, date_cols: List[Dict[str, Any]]) -> str:
    if not date_cols:
        return "Seluruh baris dataset"
    col = date_cols[0]["column_name"]
    vals = df[col].dropna().astype(str).sort_values()
    if vals.empty:
        return "Tidak ada periode valid"
    return f"{vals.iloc[0]} s/d {vals.iloc[-1]}"
