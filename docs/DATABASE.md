# DATAFORGE AI — DATABASE DESIGN SPECIFICATION

DATAFORGE AI separates metadata from bulk tabular data:
- **PostgreSQL / SQLite (SQLAlchemy 2.0):** Stores relational metadata across 14+ tables (`users`, `workspaces`, `datasets`, `dataset_columns`, `data_profiles`, `data_transformations`, `dashboards`, `dashboard_widgets`, `conversations`, `messages`, `analytics_jobs`, `reports`, `audit_logs`, `public_sources`, `public_datasets`, `gallery_categories`, `dashboard_publications`, `dashboard_views`).
- **Private Storage (`backend/storage/`):** Raw uploaded CSV/XLSX/JSON files live in `uploads/`, cleansed Parquet snapshots in `processed/`, PDF/XLSX exports in `reports/`, and curated open datasets in `public/`.
- **DuckDB OLAP Engine:** Executes validated read-only SQL queries directly against active datasets in-process.
