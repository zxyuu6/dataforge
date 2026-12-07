# DATAFORGE AI
## Universal AI-Powered Data Intelligence & Business Intelligence Platform

DATAFORGE AI adalah platform Business Intelligence berbasis AI untuk mengunggah, memahami, membersihkan, memvisualisasikan, memprediksi, dan membagikan insight dari berbagai dataset terstruktur (Penjualan, Komoditas, Pendidikan, Kesehatan Agregat, Keuangan).

## Arsitektur & Fitur Utama
- **My Workspace:** Upload CSV/XLSX/JSON, Statistical Profiling, 10 Semantic Types + User Override, Approval-Based Cleaning Preview & Apply, Isolasi Tenant Ketat.
- **AI Dashboard Builder:** Context-Aware & Natural Language Dashboard Generation, Manual Builder, Filter Dinamis, Apache ECharts (KPI, Line, Bar, Pie, Donut, Table).
- **AI Data Analyst:** Pertanyaan Bahasa Alami -> Validasi SQL Read-Only -> Eksekusi DuckDB -> Jawaban Berbasis Bukti + Traceability & Penanganan Data Tidak Cukup.
- **Predictive Analytics:** Forecasting Eligibility Check, Moving Average, Exponential Smoothing, ARIMA, Linear Regression + MAE/RMSE/MAPE + Anomaly Detection (IQR, Z-Score, Isolation Forest).
- **Automated Reporting:** Ekspor laporan PDF (ReportLab) & Excel (OpenPyXL) terverifikasi.
- **Public Insights:** Katalog dataset publik terkurasi (BPS, Satu Data Indonesia) dengan atribusi sumber & grafik interaktif.
- **Community Gallery:** Publikasi dashboard (Private/Unlisted/Public), unpublish, dan Duplicate Layout tanpa menyalin data privat.

## Akun Demo Default
- **Admin:** `admin@dataforge.ai` / `Admin@DataForge2026!`
- **Analyst:** `analyst@dataforge.ai` / `Analyst@DataForge2026!`

## Deployment

Frontend Next.js dapat dideploy ke Vercel dengan Root Directory `frontend`.

Konfigurasi environment pada Vercel:
- `BACKEND_URL`: URL backend FastAPI publik, contoh `https://dataforge-backend.example.com`

Pada backend FastAPI, set:
- `SECRET_KEY`: secret acak yang kuat
- `DATABASE_URL`: URL database production
- `LLM_PROVIDER`: `gemini`, `openai`, atau provider lain yang didukung
- `GEMINI_API_KEY` atau `OPENAI_API_KEY`, jika fitur AI digunakan
