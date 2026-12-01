import os
import json
from typing import Optional
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.api.deps import get_current_admin
from app.database.session import get_db
from app.models.user import User
from app.models.public_dataset import PublicSource, PublicDataset
from app.services.ingestion.file_parser import load_dataset_dataframe
from app.services.profiling.profiler import generate_dataset_profile
from app.services.dashboard.planner import plan_context_aware_widgets, execute_widget_query

router = APIRouter()

class PublicDatasetStatusUpdate(BaseModel):
    publication_status: str  # published, inactive

@router.get("/sources")
def list_public_sources(db: Session = Depends(get_db)):
    sources = db.query(PublicSource).all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "description": s.description,
            "source_url": s.source_url,
            "license_name": s.license_name,
            "attribution_requirements": s.attribution_requirements
        }
        for s in sources
    ]

@router.get("/datasets")
def list_public_datasets(
    search: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    region: Optional[str] = Query(None),
    period: Optional[str] = Query(None),
    source_id: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    q = db.query(PublicDataset).filter(PublicDataset.publication_status == "published")
    if category:
        q = q.filter(PublicDataset.category.ilike(f"%{category}%"))
    if region:
        q = q.filter(PublicDataset.region.ilike(f"%{region}%"))
    if period:
        q = q.filter(PublicDataset.period.ilike(f"%{period}%"))
    if source_id:
        q = q.filter(PublicDataset.source_id == source_id)
    if search:
        q = q.filter(
            (PublicDataset.name.ilike(f"%{search}%")) |
            (PublicDataset.description.ilike(f"%{search}%")) |
            (PublicDataset.category.ilike(f"%{search}%"))
        )

    datasets = q.order_by(PublicDataset.last_updated_at.desc()).all()
    out = []
    for ds in datasets:
        meta = json.loads(ds.metadata_json or "{}")
        out.append({
            "id": ds.id,
            "name": ds.name,
            "description": ds.description,
            "category": ds.category,
            "region": ds.region,
            "period": ds.period,
            "update_frequency": ds.update_frequency,
            "last_updated_at": ds.last_updated_at,
            "row_count": meta.get("row_count", 0),
            "column_count": meta.get("column_count", 0),
            "source": {
                "id": ds.source.id,
                "name": ds.source.name,
                "source_url": ds.source.source_url,
                "license_name": ds.source.license_name,
                "attribution_requirements": ds.source.attribution_requirements
            } if ds.source else None
        })
    return out

@router.get("/datasets/{dataset_id}")
def get_public_dataset_detail(dataset_id: str, db: Session = Depends(get_db)):
    ds = db.query(PublicDataset).filter(PublicDataset.id == dataset_id).first()
    if not ds or ds.publication_status != "published":
        raise HTTPException(status_code=404, detail="Public dataset not found")

    fmt = ds.storage_path.split(".")[-1].lower()
    df = load_dataset_dataframe(ds.storage_path, fmt)
    profile = generate_dataset_profile(df)

    return {
        "id": ds.id,
        "name": ds.name,
        "description": ds.description,
        "category": ds.category,
        "region": ds.region,
        "period": ds.period,
        "update_frequency": ds.update_frequency,
        "last_updated_at": ds.last_updated_at,
        "source": {
            "name": ds.source.name,
            "source_url": ds.source.source_url,
            "license_name": ds.source.license_name,
            "attribution_requirements": ds.source.attribution_requirements
        } if ds.source else None,
        "profile": profile,
        "preview": {
            "columns": [str(c) for c in df.columns],
            "rows": df.head(30).fillna("").to_dict(orient="records")
        }
    }

@router.get("/datasets/{dataset_id}/visualizations")
def get_public_dataset_visualizations(dataset_id: str, db: Session = Depends(get_db)):
    ds = db.query(PublicDataset).filter(PublicDataset.id == dataset_id).first()
    if not ds or ds.publication_status != "published":
        raise HTTPException(status_code=404, detail="Public dataset not found")

    fmt = ds.storage_path.split(".")[-1].lower()
    df = load_dataset_dataframe(ds.storage_path, fmt)
    profile = generate_dataset_profile(df)
    cols_meta = [
        {"column_name": c["name"], "physical_type": c["physical_type"], "semantic_type": c["semantic_type"]}
        for c in profile["columns"]
    ]
    planned = plan_context_aware_widgets(ds.name, cols_meta, df)
    widgets_data = []
    for idx, pw in enumerate(planned):
        data = execute_widget_query(df, pw["widget_type"], pw["widget_config"])
        widgets_data.append({
            "id": f"pub-w-{idx}",
            "widget_type": pw["widget_type"],
            "widget_config": pw["widget_config"],
            "position_json": pw["position_json"],
            "data": data
        })
    return {"dataset_id": ds.id, "name": ds.name, "widgets": widgets_data}

@router.patch("/datasets/{dataset_id}/status")
def admin_update_public_dataset_status(
    dataset_id: str,
    body: PublicDatasetStatusUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin)
):
    """Admin moderation/management for public catalog (FR-056)."""
    ds = db.query(PublicDataset).filter(PublicDataset.id == dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Public dataset not found")
    ds.publication_status = body.publication_status
    db.commit()
    return {"id": ds.id, "publication_status": ds.publication_status}
