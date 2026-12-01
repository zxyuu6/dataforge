import json
from datetime import datetime, timezone
from typing import Optional
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, get_current_user_optional, get_user_workspace
from app.database.session import get_db
from app.models.user import User, UserRole
from app.models.workspace import Workspace
from app.models.dataset import Dataset, DatasetColumn
from app.models.dashboard import Dashboard, DashboardWidget, DashboardVisibility
from app.models.community import GalleryCategory, DashboardPublication, DashboardView, PublicationVisibility
from app.models.audit import AuditLog
from app.services.ingestion.file_parser import get_active_dataset_dataframe
from app.services.dashboard.planner import execute_widget_query

router = APIRouter()

SENSITIVE_PATTERNS = ["password", "nik", "ktp", "telepon", "phone", "alamat_rumah", "email", "rekening", "ssn", "gaji_pribadi"]

class PublishDashboardRequest(BaseModel):
    dashboard_id: str
    title: Optional[str] = None
    description: Optional[str] = None
    category_id: Optional[str] = None
    visibility: PublicationVisibility = PublicationVisibility.PUBLIC

class UpdatePublicationRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    visibility: Optional[PublicationVisibility] = None

class DuplicateLayoutRequest(BaseModel):
    target_workspace_id: str
    new_title: Optional[str] = None

@router.get("/categories")
def list_categories(db: Session = Depends(get_db)):
    cats = db.query(GalleryCategory).order_by(GalleryCategory.name.asc()).all()
    return [{"id": c.id, "name": c.name, "description": c.description} for c in cats]

@router.post("/publish", status_code=status.HTTP_201_CREATED)
def publish_dashboard(
    req: PublishDashboardRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Publishes dashboard after ownership and sensitive-column validation (FR-057, FR-058, FR-065)."""
    dash = db.query(Dashboard).filter(Dashboard.id == req.dashboard_id).first()
    if not dash:
        raise HTTPException(status_code=404, detail="Dashboard not found")
    ws = db.query(Workspace).filter(Workspace.id == dash.workspace_id).first()
    if not ws or (ws.user_id != current_user.id and current_user.role != UserRole.ADMIN):
        raise HTTPException(status_code=403, detail="Only dashboard owners may publish.")

    # Check if referenced widgets expose potentially sensitive raw PII column names
    widgets = db.query(DashboardWidget).filter(DashboardWidget.dashboard_id == dash.id).all()
    for w in widgets:
        cfg = json.loads(w.widget_config)
        for field in [cfg.get("metric"), cfg.get("dimension")]:
            if field and any(pat in str(field).lower() for pat in SENSITIVE_PATTERNS):
                raise HTTPException(
                    status_code=400,
                    detail=f"Publication blocked: widget references potentially sensitive field '{field}'. Remove PII columns before publishing."
                )

    existing = db.query(DashboardPublication).filter(
        DashboardPublication.dashboard_id == dash.id,
        DashboardPublication.publication_status == "active"
    ).first()
    if existing:
        existing.title = req.title or dash.title
        existing.description = req.description or dash.description
        existing.category_id = req.category_id
        existing.visibility = req.visibility
        dash.visibility = DashboardVisibility(req.visibility.value)
        db.commit()
        return {"id": existing.id, "visibility": existing.visibility, "status": existing.publication_status}

    pub = DashboardPublication(
        dashboard_id=dash.id,
        publisher_id=current_user.id,
        category_id=req.category_id,
        title=req.title or dash.title,
        description=req.description or dash.description,
        visibility=req.visibility,
        publication_status="active"
    )
    dash.visibility = DashboardVisibility(req.visibility.value)
    db.add(pub)
    db.add(AuditLog(
        user_id=current_user.id,
        action="dashboard_published",
        resource_type="dashboard_publication",
        resource_id=dash.id,
        metadata_json=json.dumps({"visibility": req.visibility.value})
    ))
    db.commit()
    db.refresh(pub)
    return {"id": pub.id, "dashboard_id": pub.dashboard_id, "visibility": pub.visibility, "status": pub.publication_status}

@router.get("")
def browse_gallery(
    search: Optional[str] = Query(None),
    category_id: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """Lists strictly PUBLIC & active community dashboards (Private/Unlisted hidden per FR-058)."""
    q = db.query(DashboardPublication).filter(
        DashboardPublication.publication_status == "active",
        DashboardPublication.visibility == PublicationVisibility.PUBLIC
    )
    if category_id:
        q = q.filter(DashboardPublication.category_id == category_id)
    if search:
        q = q.filter(
            (DashboardPublication.title.ilike(f"%{search}%")) |
            (DashboardPublication.description.ilike(f"%{search}%"))
        )

    pubs = q.order_by(DashboardPublication.published_at.desc()).all()
    results = []
    for p in pubs:
        wc = db.query(DashboardWidget).filter(DashboardWidget.dashboard_id == p.dashboard_id).count()
        results.append({
            "id": p.id,
            "dashboard_id": p.dashboard_id,
            "title": p.title,
            "description": p.description,
            "category": p.category.name if p.category else "General",
            "category_id": p.category_id,
            "creator": p.publisher.name if p.publisher else "Anonymous",
            "publisher_id": p.publisher_id,
            "visibility": p.visibility,
            "view_count": p.view_count,
            "widget_count": wc,
            "published_at": p.published_at
        })
    return results

@router.get("/my-publications")
def my_publications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    pubs = db.query(DashboardPublication).filter(DashboardPublication.publisher_id == current_user.id).order_by(DashboardPublication.published_at.desc()).all()
    return [
        {
            "id": p.id,
            "dashboard_id": p.dashboard_id,
            "title": p.title,
            "visibility": p.visibility,
            "publication_status": p.publication_status,
            "view_count": p.view_count,
            "published_at": p.published_at
        }
        for p in pubs
    ]

@router.get("/{publication_id}")
def get_publication_detail(
    publication_id: str,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """
    Returns public/unlisted dashboard visualization summaries WITHOUT exposing raw private datasets (FR-061, FR-062).
    """
    pub = db.query(DashboardPublication).filter(DashboardPublication.id == publication_id).first()
    if not pub or pub.publication_status != "active":
        raise HTTPException(status_code=404, detail="Published dashboard not found")

    if pub.visibility == PublicationVisibility.PRIVATE:
        if not current_user or (current_user.id != pub.publisher_id and current_user.role != UserRole.ADMIN):
            raise HTTPException(status_code=403, detail="This dashboard is private.")

    # Track view
    pub.view_count += 1
    db.add(DashboardView(
        publication_id=pub.id,
        viewer_type="user" if current_user else "anonymous"
    ))
    db.commit()

    dash = pub.dashboard
    widgets = db.query(DashboardWidget).filter(DashboardWidget.dashboard_id == dash.id).all()
    df = None
    source_name = "Aggregated Workspace Dataset"
    if dash.dataset_id:
        ds = db.query(Dataset).filter(Dataset.id == dash.dataset_id).first()
        if ds:
            source_name = ds.name
            df, _ = get_active_dataset_dataframe(ds.id, ds.storage_path, ds.format)

    rendered_widgets = []
    for w in widgets:
        # Never expose raw row tables from private user datasets in Community Gallery
        if w.widget_type == "table":
            continue
        cfg = json.loads(w.widget_config)
        pos = json.loads(w.position_json)
        data = execute_widget_query(df, w.widget_type, cfg) if df is not None else None
        rendered_widgets.append({
            "id": w.id,
            "widget_type": w.widget_type,
            "widget_config": cfg,
            "position_json": pos,
            "data": data
        })

    return {
        "id": pub.id,
        "dashboard_id": pub.dashboard_id,
        "title": pub.title,
        "description": pub.description,
        "category": pub.category.name if pub.category else "General",
        "creator": pub.publisher.name if pub.publisher else "Anonymous",
        "source_dataset_name": source_name,
        "visibility": pub.visibility,
        "view_count": pub.view_count,
        "published_at": pub.published_at,
        "widgets": rendered_widgets
    }

@router.post("/{publication_id}/unpublish")
def unpublish_dashboard(
    publication_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Allows owner or admin to unpublish a dashboard immediately (FR-063)."""
    pub = db.query(DashboardPublication).filter(DashboardPublication.id == publication_id).first()
    if not pub:
        raise HTTPException(status_code=404, detail="Publication not found")
    if pub.publisher_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Only the publisher or admin may unpublish.")

    pub.publication_status = "unpublished"
    pub.visibility = PublicationVisibility.PRIVATE
    pub.unpublished_at = datetime.now(timezone.utc)
    if pub.dashboard:
        pub.dashboard.visibility = DashboardVisibility.PRIVATE

    db.add(AuditLog(
        user_id=current_user.id,
        action="dashboard_unpublished",
        resource_type="dashboard_publication",
        resource_id=pub.id
    ))
    db.commit()
    return {"message": "Dashboard unpublished successfully", "status": "unpublished"}

@router.post("/{publication_id}/duplicate-layout", status_code=status.HTTP_201_CREATED)
def duplicate_dashboard_layout(
    publication_id: str,
    req: DuplicateLayoutRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Duplicates ONLY the dashboard layout and widget blueprint into the user's own workspace.
    Strict privacy rule (FR-064): Private raw dataset_id of the original creator is NEVER copied!
    """
    pub = db.query(DashboardPublication).filter(
        DashboardPublication.id == publication_id,
        DashboardPublication.publication_status == "active"
    ).first()
    if not pub:
        raise HTTPException(status_code=404, detail="Published dashboard not found")

    if pub.visibility == PublicationVisibility.PRIVATE and pub.publisher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Cannot duplicate private dashboard")

    target_ws = get_user_workspace(req.target_workspace_id, db, current_user)
    source_dash = pub.dashboard
    source_widgets = db.query(DashboardWidget).filter(DashboardWidget.dashboard_id == source_dash.id).all()

    new_dash = Dashboard(
        workspace_id=target_ws.id,
        dataset_id=None,  # NEVER copy creator's private raw dataset!
        title=req.new_title or f"Copy of {pub.title}",
        description=f"Duplicated layout blueprint from Community Gallery ('{pub.title}'). Bind your own dataset to populate data.",
        layout_json=source_dash.layout_json,
        visibility=DashboardVisibility.PRIVATE
    )
    db.add(new_dash)
    db.flush()

    for w in source_widgets:
        db.add(DashboardWidget(
            dashboard_id=new_dash.id,
            widget_type=w.widget_type,
            widget_config=w.widget_config,
            position_json=w.position_json
        ))

    db.commit()
    db.refresh(new_dash)
    return {
        "id": new_dash.id,
        "workspace_id": new_dash.workspace_id,
        "dataset_id": None,
        "title": new_dash.title,
        "widget_count": len(source_widgets),
        "message": "Dashboard layout duplicated to your workspace without creator's private data."
    }
