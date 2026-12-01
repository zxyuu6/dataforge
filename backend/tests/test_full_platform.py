import io
import pytest
import pandas as pd
from app.services.analytics.duckdb_engine import duckdb_engine

def test_full_platform_end_to_end(client):
    # 1. Register creator user & second user
    u1 = client.post("/api/v1/auth/register", json={"name": "Creator", "email": "creator@dataforge.ai", "password": "Creator123!"}).json()
    h1 = {"Authorization": f"Bearer {u1['access_token']}"}
    u2 = client.post("/api/v1/auth/register", json={"name": "Viewer", "email": "viewer@dataforge.ai", "password": "Viewer123!"}).json()
    h2 = {"Authorization": f"Bearer {u2['access_token']}"}

    ws1_id = client.get("/api/v1/workspaces", headers=h1).json()[0]["id"]
    ws2_id = client.get("/api/v1/workspaces", headers=h2).json()[0]["id"]

    # 2. Upload dataset with 10 temporal rows + 1 outlier + 1 duplicate
    csv_content = """transaksi_id,tanggal,kategori_produk,kota_cabang,total_penjualan,jumlah_terjual,is_member
T01,2024-01-01,Elektronik,Jakarta,1500000,2,true
T02,2024-01-02,Fashion,Bandung,450000,3,false
T03,2024-01-03,Elektronik,Surabaya,3200000,1,true
T04,2024-01-04,Kuliner,Medan,180000,5,false
T05,2024-01-05,Fashion,Jakarta,600000,2,true
T06,2024-01-06,Elektronik,Bandung,2100000,1,true
T07,2024-01-07,Kuliner,Jakarta,250000,4,false
T08,2024-01-08,Elektronik,Jakarta,1950000,2,true
T09,2024-01-09,Fashion,Surabaya,520000,2,false
T10,2024-01-10,Elektronik,Jakarta,25000000,10,true
T10,2024-01-10,Elektronik,Jakarta,25000000,10,true
"""
    upload = client.post(
        "/api/v1/datasets/upload",
        data={"workspace_id": ws1_id, "name": "Sales 2024"},
        files={"file": ("sales.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")},
        headers=h1
    )
    assert upload.status_code == 201
    ds = upload.json()
    ds_id = ds["id"]
    assert ds["row_count"] == 11

    # Verify tenant isolation on dataset
    assert client.get(f"/api/v1/datasets/{ds_id}", headers=h2).status_code == 403

    # 3. Clean preview & apply
    prev_clean = client.post(f"/api/v1/datasets/{ds_id}/clean/preview", json={"remove_duplicates": True}, headers=h1)
    assert prev_clean.status_code == 200
    assert prev_clean.json()["metrics_after"]["row_count"] == 10

    apply_clean = client.post(f"/api/v1/datasets/{ds_id}/clean/apply", json={"remove_duplicates": True}, headers=h1)
    assert apply_clean.status_code == 200
    assert apply_clean.json()["new_row_count"] == 10

    # 4. Context-Aware AI Dashboard Generation (FR-025, FR-026)
    dash_res = client.post(
        "/api/v1/dashboards/generate",
        json={"workspace_id": ws1_id, "dataset_id": ds_id, "instruction": "Buat dashboard penjualan berdasarkan wilayah"},
        headers=h1
    )
    assert dash_res.status_code == 201
    dash = dash_res.json()
    dash_id = dash["id"]
    assert dash["widget_count"] >= 4
    assert any(w["widget_type"] == "line" for w in dash["widgets"])

    # Filter test on dashboard
    filtered = client.get(f"/api/v1/dashboards/{dash_id}?filter_col=kota_cabang&filter_val=Jakarta", headers=h1)
    assert filtered.status_code == 200

    # 5. AI Data Analyst (FR-033 - FR-040)
    chat_res = client.post(
        "/api/v1/ai/chat",
        json={"dataset_id": ds_id, "question": "Berapa total penjualan berdasarkan kota_cabang?"},
        headers=h1
    )
    assert chat_res.status_code == 200
    chat = chat_res.json()
    assert chat["sufficient_data"] is True
    assert "SELECT" in chat["traceability"]["sql_query"]
    assert len(chat["data"]) > 0

    # Insufficient data handling (FR-040)
    insufficient = client.post(
        "/api/v1/ai/chat",
        json={"dataset_id": ds_id, "question": "Berapa gaji karyawan di perusahaan ini?"},
        headers=h1
    )
    assert insufficient.status_code == 200
    assert insufficient.json()["sufficient_data"] is False

    # 6. Forecasting & Anomaly Detection (FR-041 - FR-045)
    fc_res = client.post(
        "/api/v1/analytics/forecast",
        json={"dataset_id": ds_id, "date_column": "tanggal", "target_column": "total_penjualan", "method": "exponential_smoothing", "horizon": 5},
        headers=h1
    )
    assert fc_res.status_code == 200
    assert len(fc_res.json()["forecast"]) == 5
    assert "mae" in fc_res.json()["metrics"]

    anom_res = client.post(
        "/api/v1/analytics/anomaly",
        json={"dataset_id": ds_id, "target_column": "total_penjualan", "method": "iqr"},
        headers=h1
    )
    assert anom_res.status_code == 200
    assert anom_res.json()["anomaly_count"] >= 1

    # 7. Reports PDF & Excel (FR-046 - FR-049)
    pdf_rep = client.post("/api/v1/reports/generate", json={"dataset_id": ds_id, "dashboard_id": dash_id, "format": "pdf"}, headers=h1)
    assert pdf_rep.status_code == 200
    assert client.get(pdf_rep.json()["download_url"], headers=h1).status_code == 200

    xlsx_rep = client.post("/api/v1/reports/generate", json={"dataset_id": ds_id, "dashboard_id": dash_id, "format": "xlsx"}, headers=h1)
    assert xlsx_rep.status_code == 200
    assert client.get(xlsx_rep.json()["download_url"], headers=h1).status_code == 200

    # 8. Public Insights (FR-050 - FR-055)
    pub_list = client.get("/api/v1/public/datasets")
    assert pub_list.status_code == 200
    assert len(pub_list.json()) >= 3
    pub_id = pub_list.json()[0]["id"]
    assert client.get(f"/api/v1/public/datasets/{pub_id}/visualizations").status_code == 200

    # 9. Community Gallery & Privacy-Preserving Duplicate Layout (FR-057 - FR-065)
    pub_create = client.post(
        "/api/v1/gallery/publish",
        json={"dashboard_id": dash_id, "title": "Public Sales Showcase", "visibility": "public"},
        headers=h1
    )
    assert pub_create.status_code == 201
    pub_dash_id = pub_create.json()["id"]

    # Viewer browses gallery and duplicates layout -> raw dataset_id MUST be None!
    gallery_items = client.get("/api/v1/gallery").json()
    assert any(g["id"] == pub_dash_id for g in gallery_items)

    dup_res = client.post(
        f"/api/v1/gallery/{pub_dash_id}/duplicate-layout",
        json={"target_workspace_id": ws2_id, "new_title": "My Cloned Layout"},
        headers=h2
    )
    assert dup_res.status_code == 201
    assert dup_res.json()["dataset_id"] is None

    # Unpublish removes from public gallery
    assert client.post(f"/api/v1/gallery/{pub_dash_id}/unpublish", headers=h1).status_code == 200
    gallery_after = client.get("/api/v1/gallery").json()
    assert not any(g["id"] == pub_dash_id for g in gallery_after)
