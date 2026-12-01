# DATAFORGE AI — SYSTEM ARCHITECTURE SPECIFICATION

## 1. System Overview
DATAFORGE AI is a Universal AI-Powered Data Intelligence & Business Intelligence Platform consisting of three core ecosystems:
1. **My Workspace:** Private tenant-isolated analytical workspaces for uploading CSV/XLSX/JSON, automatic statistical profiling, semantic type classification, approval-based cleaning, context-aware dashboards, verifiable AI Data Analyst, time-series forecasting, anomaly detection, and PDF/Excel report exports.
2. **Public Insights:** Curated Indonesian open-data catalog (BPS, Portal Satu Data Indonesia) with interactive ECharts visualizations, metadata, and strict source attribution.
3. **Community Gallery:** Privacy-preserving dashboard showcase allowing users to publish dashboards (Private, Unlisted, Public), unpublish, and duplicate dashboard layouts without exposing raw creator datasets.

## 2. Technology Stack
- **Frontend:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Apache ECharts 5.5, Lucide Icons.
- **Backend:** FastAPI, Python 3.13, SQLAlchemy 2.0, Pydantic v2, PyJWT, Bcrypt.
- **Data Processing & OLAP:** Pandas, PyArrow (Parquet), DuckDB 2.0 (in-memory read-only SQL execution).
- **Predictive Analytics & ML:** Statsmodels (Exponential Smoothing / Holt / ARIMA), Scikit-learn (Linear Regression, Isolation Forest), SciPy/NumPy (IQR, Z-Score).
- **Reporting:** ReportLab (PDF), OpenPyXL (Excel .xlsx).
