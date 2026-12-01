import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Any, Optional, List
import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from app.core.config import settings

def generate_excel_report(
    report_id: str,
    title: str,
    dataset_name: str,
    profile_data: Dict[str, Any],
    df: pd.DataFrame,
    dashboard_title: Optional[str] = None,
    kpis: Optional[List[Dict[str, Any]]] = None,
    anomalies_summary: Optional[Dict[str, Any]] = None,
    forecast_summary: Optional[Dict[str, Any]] = None
) -> str:
    """Generates verifiable multi-sheet Excel report via OpenPyXL (FR-047, FR-048, FR-049)."""
    out_path = settings.REPORTS_DIR / f"{report_id}.xlsx"
    wb = Workbook()

    # Sheet 1: Executive Summary
    ws_sum = wb.active
    ws_sum.title = "Executive Summary"
    ws_sum.append(["DATAFORGE AI — ANALYTICAL REPORT"])
    ws_sum["A1"].font = Font(bold=True, size=14, color="059669")
    ws_sum.append(["Report Title", title])
    ws_sum.append(["Dataset Source", dataset_name])
    ws_sum.append(["Dashboard", dashboard_title or "Dataset Profile Overview"])
    ws_sum.append(["Generated At (UTC)", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")])
    ws_sum.append([])

    summary = profile_data.get("summary", {})
    ws_sum.append(["DATA QUALITY & STATISTICAL SUMMARY"])
    ws_sum.append(["Total Rows", summary.get("row_count", len(df))])
    ws_sum.append(["Total Columns", summary.get("column_count", len(df.columns))])
    ws_sum.append(["Missing Cells", summary.get("missing_cells", 0)])
    ws_sum.append(["Duplicate Rows", summary.get("duplicate_count", 0)])
    ws_sum.append(["Data Quality Score (%)", summary.get("quality_score", 100.0)])

    if kpis:
        ws_sum.append([])
        ws_sum.append(["KEY PERFORMANCE INDICATORS (VERIFIED)"])
        for k in kpis:
            ws_sum.append([k.get("title", "KPI"), k.get("value", "")])

    if anomalies_summary:
        ws_sum.append([])
        ws_sum.append(["ANOMALY DETECTION SUMMARY"])
        ws_sum.append(["Method", anomalies_summary.get("method_label", "")])
        ws_sum.append(["Target Column", anomalies_summary.get("target_column", "")])
        ws_sum.append(["Detected Anomalies", anomalies_summary.get("anomaly_count", 0)])

    ws_sum.append([])
    ws_sum.append(["LIMITATIONS & TRACEABILITY"])
    ws_sum.append(["Note", "All numeric figures are calculated directly from verified DuckDB/Pandas executions."])

    # Sheet 2: Column Profiling
    ws_prof = wb.create_sheet(title="Column Profile")
    ws_prof.append(["Column Name", "Physical Type", "Semantic Type", "Null Count", "Unique Count", "Min", "Max", "Mean", "Median"])
    for c in profile_data.get("columns", []):
        st = c.get("stats", {})
        ws_prof.append([
            c.get("name"),
            c.get("physical_type"),
            c.get("semantic_type"),
            c.get("null_count"),
            c.get("unique_count"),
            st.get("min", ""),
            st.get("max", ""),
            st.get("mean", ""),
            st.get("median", "")
        ])

    # Sheet 3: Dataset Sample / Data
    ws_data = wb.create_sheet(title="Dataset Preview")
    ws_data.append([str(col) for col in df.columns])
    for _, row in df.head(500).iterrows():
        ws_data.append([None if pd.isna(v) else (v.item() if hasattr(v, "item") else str(v) if not isinstance(v, (int, float, bool)) else v) for v in row.values])

    wb.save(out_path)
    return str(out_path)

def generate_pdf_report(
    report_id: str,
    title: str,
    dataset_name: str,
    profile_data: Dict[str, Any],
    df: pd.DataFrame,
    dashboard_title: Optional[str] = None,
    kpis: Optional[List[Dict[str, Any]]] = None,
    anomalies_summary: Optional[Dict[str, Any]] = None,
    forecast_summary: Optional[Dict[str, Any]] = None
) -> str:
    """Generates verifiable PDF dossier via ReportLab (FR-046, FR-048, FR-049)."""
    out_path = settings.REPORTS_DIR / f"{report_id}.pdf"
    doc = SimpleDocTemplate(str(out_path), pagesize=A4)
    styles = getSampleStyleSheet()
    elements: List[Any] = []

    elements.append(Paragraph(f"DATAFORGE AI — {title}", styles["Title"]))
    elements.append(Spacer(1, 8))
    elements.append(Paragraph(
        f"<b>Dataset Sumber:</b> {dataset_name}<br/>"
        f"<b>Dashboard Konteks:</b> {dashboard_title or 'Analisis Dataset Workspace'}<br/>"
        f"<b>Waktu Pembuatan:</b> {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
        styles["Normal"]
    ))
    elements.append(Spacer(1, 14))

    summary = profile_data.get("summary", {})
    elements.append(Paragraph("1. Ringkasan Kualitas & Statistik Dataset", styles["Heading2"]))
    sum_table_data = [
        ["Metrik", "Nilai Terverifikasi"],
        ["Jumlah Baris", f"{summary.get('row_count', len(df)):,}"],
        ["Jumlah Kolom", f"{summary.get('column_count', len(df.columns))}"],
        ["Missing Cells", f"{summary.get('missing_cells', 0):,}"],
        ["Baris Duplikat", f"{summary.get('duplicate_count', 0):,}"],
        ["Skor Kualitas Data", f"{summary.get('quality_score', 100.0)}%"],
    ]
    t1 = Table(sum_table_data, colWidths=[200, 250])
    t1.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F1626")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    elements.append(t1)
    elements.append(Spacer(1, 14))

    if kpis:
        elements.append(Paragraph("2. Key Performance Indicators (KPI)", styles["Heading2"]))
        kpi_data = [["Indikator", "Nilai"]]
        for k in kpis:
            kpi_data.append([str(k.get("title", "")), str(k.get("value", ""))])
        tk = Table(kpi_data, colWidths=[250, 200])
        tk.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#059669")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
            ("PADDING", (0, 0), (-1, -1), 6),
        ]))
        elements.append(tk)
        elements.append(Spacer(1, 14))

    elements.append(Paragraph("3. Skema Semantik Kolom", styles["Heading2"]))
    col_rows = [["Kolom", "Tipe Semantik", "Nulls", "Unik"]]
    for c in profile_data.get("columns", [])[:15]:
        col_rows.append([
            str(c.get("name", ""))[:28],
            str(c.get("semantic_type", "")),
            str(c.get("null_count", 0)),
            str(c.get("unique_count", 0)),
        ])
    t2 = Table(col_rows, colWidths=[180, 110, 80, 80])
    t2.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#141D30")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("PADDING", (0, 0), (-1, -1), 5),
    ]))
    elements.append(t2)
    elements.append(Spacer(1, 14))

    if anomalies_summary:
        elements.append(Paragraph("4. Hasil Deteksi Anomali", styles["Heading2"]))
        elements.append(Paragraph(
            f"Metode: {anomalies_summary.get('method_label')} | Kolom: {anomalies_summary.get('target_column')} | "
            f"Terdeteksi: {anomalies_summary.get('anomaly_count')} anomali statistik ({anomalies_summary.get('anomaly_rate_pct')}%).",
            styles["Normal"]
        ))
        elements.append(Spacer(1, 10))

    if forecast_summary:
        elements.append(Paragraph("5. Ringkasan Prediksi (Forecasting)", styles["Heading2"]))
        m = forecast_summary.get("metrics", {})
        elements.append(Paragraph(
            f"Model: {forecast_summary.get('model_info')} | Target: {forecast_summary.get('target_column')} | "
            f"MAE: {m.get('mae')} | RMSE: {m.get('rmse')} | MAPE: {m.get('mape')}%.",
            styles["Normal"]
        ))
        elements.append(Spacer(1, 10))

    elements.append(Paragraph("Catatan Keterbatasan & Traceability", styles["Heading2"]))
    elements.append(Paragraph(
        "Laporan ini dibuat secara otomatis oleh mesin analitik DATAFORGE AI. Seluruh angka statistik, KPI, dan agregasi berasal "
        "dari hasil eksekusi aktual pada dataset sumber. Nilai ekstrem pada deteksi anomali merupakan indikasi statistik yang memerlukan verifikasi konteks.",
        styles["Normal"]
    ))

    doc.build(elements)
    return str(out_path)
