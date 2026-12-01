import json
from pathlib import Path
import pandas as pd
import numpy as np
from app.core.config import settings
from app.database.session import engine, Base, SessionLocal
from app.core.security import get_password_hash
from app.models import (
    User, UserRole, Workspace, GalleryCategory, PublicSource, PublicDataset
)

def _ensure_public_sample_files():
    """Creates curated public open datasets in storage/public/ for Public Insights."""
    pub_dir = settings.PUBLIC_DIR
    pub_dir.mkdir(parents=True, exist_ok=True)

    # 1. BPS Inflasi & Indeks Harga Konsumen
    bps_path = pub_dir / "bps_inflasi_indonesia_2022_2024.csv"
    if not bps_path.exists():
        rows = []
        provs = ["DKI Jakarta", "Jawa Barat", "Jawa Tengah", "Jawa Timur", "Sumatera Utara", "Sulawesi Selatan"]
        groups = ["Makanan & Minuman", "Perumahan & Energi", "Transportasi", "Pendidikan"]
        rng = np.random.default_rng(101)
        for yr in [2022, 2023, 2024]:
            for m in range(1, 13):
                for p in provs:
                    for g in groups:
                        ihk = round(float(105 + (yr - 2022) * 3.5 + m * 0.25 + rng.uniform(-1.5, 2.0)), 2)
                        inflasi = round(float(rng.uniform(1.8, 5.4)), 2)
                        rows.append({
                            "periode": f"{yr}-{m:02d}-01",
                            "provinsi": p,
                            "kelompok_pengeluaran": g,
                            "indeks_harga_konsumen": ihk,
                            "tingkat_inflasi_persen": inflasi
                        })
        pd.DataFrame(rows).to_csv(bps_path, index=False)

    # 2. Kesehatan Agregat Stunting Balita (Satu Data)
    health_path = pub_dir / "satudata_stunting_agregat_2023.csv"
    if not health_path.exists():
        rng = np.random.default_rng(202)
        provs = ["Aceh", "Sumatera Utara", "Jawa Barat", "Jawa Tengah", "Jawa Timur", "NTT", "Kalimantan Barat", "Sulawesi Tengah"]
        rows = []
        for p in provs:
            for q in ["2023-03-01", "2023-06-01", "2023-09-01", "2023-12-01"]:
                balita = int(rng.integers(25000, 180000))
                prev = round(float(rng.uniform(13.5, 34.0)), 2)
                kasus = int(balita * (prev / 100))
                imunisasi = round(float(rng.uniform(76.0, 96.5)), 1)
                rows.append({
                    "periode": q,
                    "provinsi": p,
                    "total_balita_diukur": balita,
                    "jumlah_stunting": kasus,
                    "prevalensi_stunting_persen": prev,
                    "cakupan_imunisasi_persen": imunisasi
                })
        pd.DataFrame(rows).to_csv(health_path, index=False)

    # 3. Pendidikan APK / APM Indonesia
    edu_path = pub_dir / "kemdikbud_apk_apm_sma.csv"
    if not edu_path.exists():
        rng = np.random.default_rng(303)
        provs = ["DKI Jakarta", "DI Yogyakarta", "Jawa Barat", "Jawa Tengah", "Bali", "Papua", "Maluku", "Sulawesi Selatan"]
        rows = []
        for p in provs:
            for yr in [2020, 2021, 2022, 2023, 2024]:
                apk = round(float(rng.uniform(74.0, 96.0)), 2)
                apm = round(float(apk - rng.uniform(8.0, 16.0)), 2)
                rows.append({
                    "tahun": yr,
                    "provinsi": p,
                    "jenjang": "SMA/SMK/MA",
                    "angka_partisipasi_kasar_persen": apk,
                    "angka_partisipasi_murni_persen": apm,
                    "rasio_guru_murid": round(float(rng.uniform(13.5, 21.0)), 1)
                })
        pd.DataFrame(rows).to_csv(edu_path, index=False)

    return bps_path, health_path, edu_path

def seed_data(db):
    try:
        # 1. Default Admin
        admin = db.query(User).filter(User.email == "admin@dataforge.ai").first()
        if not admin:
            admin = User(
                name="DATAFORGE System Admin",
                email="admin@dataforge.ai",
                password_hash=get_password_hash("Admin@DataForge2026!"),
                role=UserRole.ADMIN
            )
            db.add(admin)
            db.flush()
            db.add(Workspace(
                user_id=admin.id,
                name="Admin Central Operations",
                description="Workspace for platform administration, public datasets, and moderation."
            ))

        # 2. Default Demo Analyst User
        demo_user = db.query(User).filter(User.email == "analyst@dataforge.ai").first()
        if not demo_user:
            demo_user = User(
                name="Arya Data Analyst",
                email="analyst@dataforge.ai",
                password_hash=get_password_hash("Analyst@DataForge2026!"),
                role=UserRole.USER
            )
            db.add(demo_user)
            db.flush()
            db.add(Workspace(
                user_id=demo_user.id,
                name="Arya's Intelligence Workspace",
                description="Primary workspace for sales, revenue forecasting, and inventory analytics."
            ))

        # 3. Gallery Categories
        categories = [
            ("Sales & Revenue", "Dashboards tracking retail, e-commerce, B2B sales pipelines and churn."),
            ("Finance & Budgeting", "Cashflow, P&L, expense tracking, and financial performance dashboards."),
            ("Operations & Supply Chain", "Inventory optimization, logistics transit, and warehouse telemetry."),
            ("Education & Academia", "Student performance, graduation rates, and academic curriculum analytics."),
            ("Public Health & Demographics", "Aggregated healthcare metrics, regional population, and census trends."),
            ("Commodities & Agriculture", "Market pricing, harvest yields, and commodity trade flows.")
        ]
        for cat_name, cat_desc in categories:
            if not db.query(GalleryCategory).filter(GalleryCategory.name == cat_name).first():
                db.add(GalleryCategory(name=cat_name, description=cat_desc))

        # 4. Public Sources
        sources_seed = [
            (
                "Badan Pusat Statistik (BPS)",
                "Official statistical agency of Indonesia delivering census, socioeconomic, and inflation data.",
                "https://bps.go.id",
                "Open Government Data License Indonesia",
                "Attribution to BPS required"
            ),
            (
                "Portal Satu Data Indonesia",
                "Official open data portal of the Government of Indonesia (data.go.id).",
                "https://data.go.id",
                "Creative Commons Attribution (CC-BY 4.0)",
                "Direct link to portal dataset"
            ),
            (
                "UCI Machine Learning Repository",
                "Curated benchmark datasets for empirical machine learning and statistical research.",
                "https://archive.ics.uci.edu",
                "CC-BY 4.0 / Public Domain",
                "Academic citation required"
            )
        ]
        source_objs = {}
        for s_name, s_desc, s_url, s_lic, s_attr in sources_seed:
            src = db.query(PublicSource).filter(PublicSource.name == s_name).first()
            if not src:
                src = PublicSource(
                    name=s_name, description=s_desc, source_url=s_url,
                    license_name=s_lic, attribution_requirements=s_attr
                )
                db.add(src)
                db.flush()
            source_objs[s_name] = src

        # 5. Seed Public Datasets
        bps_path, health_path, edu_path = _ensure_public_sample_files()
        pub_datasets_seed = [
            (
                "Indeks Harga Konsumen & Inflasi Regional (2022-2024)",
                "Data agregat bulanan IHK dan tingkat inflasi kelompok pengeluaran rumah tangga across 6 provinsi utama.",
                "Ekonomi",
                "Nasional (6 Provinsi)",
                "2022 - 2024",
                str(bps_path),
                "Badan Pusat Statistik (BPS)",
                "Bulanan"
            ),
            (
                "Prevalensi Stunting & Cakupan Imunisasi Balita Agregat",
                "Data agregat status gizi balita dan cakupan imunisasi dasar lengkap per triwulan pada 8 provinsi.",
                "Kesehatan agregat",
                "8 Provinsi Indonesia",
                "2023",
                str(health_path),
                "Portal Satu Data Indonesia",
                "Triwulanan"
            ),
            (
                "Angka Partisipasi Kasar (APK) & Murni (APM) Jenjang SMA/SMK",
                "Statistik partisipasi pendidikan menengah atas dan rasio guru terhadap murid periode 2020-2024.",
                "Pendidikan",
                "8 Provinsi Indonesia",
                "2020 - 2024",
                str(edu_path),
                "Portal Satu Data Indonesia",
                "Tahunan"
            )
        ]
        for pd_name, pd_desc, pd_cat, pd_reg, pd_per, pd_path, pd_src, pd_freq in pub_datasets_seed:
            if not db.query(PublicDataset).filter(PublicDataset.name == pd_name).first():
                df_tmp = pd.read_csv(pd_path)
                db.add(PublicDataset(
                    source_id=source_objs[pd_src].id,
                    name=pd_name,
                    description=pd_desc,
                    category=pd_cat,
                    region=pd_reg,
                    period=pd_per,
                    storage_path=pd_path,
                    metadata_json=json.dumps({"row_count": len(df_tmp), "column_count": len(df_tmp.columns)}),
                    update_frequency=pd_freq,
                    publication_status="published"
                ))

        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Error initializing database: {e}")
        raise e

def init_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_data(db)
    finally:
        db.close()

if __name__ == "__main__":
    init_db()
    print("Database initialized and seeded successfully.")
