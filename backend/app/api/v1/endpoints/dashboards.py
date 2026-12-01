import json
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status, Query, Body
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.api.deps import get_current_user, get_user_workspace, get_verified_dataset
from app.database.session import get_db
from app.models.user import User, UserRole
from app.models.workspace import Workspace
from app.models.dataset import Dataset, DatasetColumn
from app.models.dashboard import Dashboard, DashboardWidget, DashboardVisibility
from app.models.audit import AuditLog
from app.schemas.dashboard import (
    DashboardCreate, DashboardGenerateRequest, DashboardUpdate,
    DashboardResponse, DashboardDetailResponse, WidgetCreate, WidgetUpdate, WidgetResponse
)
from app.services.ingestion.file_parser import get_active_dataset_dataframe
from app.services.dashboard.planner import plan_context_aware_widgets, execute_widget_query

router = APIRouter()

def _get_verified_dashboard(dashboard_id: str, db: Session, current_user: User) -> Dashboard:
    dash = db.query(Dashboard).filter(Dashboard.id == dashboard_id).first()
    if not dash:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dashboard not found")
    ws = db.query(Workspace).filter(Workspace.id == dash.workspace_id).first()
    if not ws or (ws.user_id != current_user.id and current_user.role != UserRole.ADMIN):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to this dashboard")
    return dash

def _build_available_filters(df, columns_meta: List[Dict[str, Any]]) -> Dict[str, Any]:
    filters_info: Dict[str, Any] = {"date_column": None, "categories": []}
    for c in columns_meta:
        cname = c["column_name"]
        if cname not in df.columns:
            continue
        if c["semantic_type"] == "Date" and not filters_info["date_column"]:
            vals = df[cname].dropna().astype(str).sort_values()
            if not vals.empty:
                filters_info["date_column"] = {
                    "column": cname,
                    "min": vals.iloc[0],
                    "max": vals.iloc[-1]
                }
        elif c["semantic_type"] in {"Category", "Geography"}:
            unique_vals = df[cname].dropna().astype(str).unique().tolist()
            if 1 < len(unique_vals) <= 30:
                filters_info["categories"].append({
                    "column": cname,
                    "semantic_type": c["semantic_type"],
                    "values": sorted(unique_vals)
                })
    return filters_info

def _hydrate_dashboard(dash: Dashboard, db: Session, filters: Optional[Dict[str, Any]] = None) -> DashboardDetailResponse:
    widgets = db.query(DashboardWidget).filter(DashboardWidget.dashboard_id == dash.id).order_by(DashboardWidget.created_at.asc()).all()
    df = None
    avail_filters: Dict[str, Any] = {}
    if dash.dataset_id:
        dataset = db.query(Dataset).filter(Dataset.id == dash.dataset_id).first()
        if dataset:
            df, _ = get_active_dataset_dataframe(dataset.id, dataset.storage_path, dataset.format)
            cols = db.query(DatasetColumn).filter(DatasetColumn.dataset_id == dataset.id).all()
            cols_meta = [{"column_name": c.column_name, "semantic_type": c.semantic_type} for c in cols]
            avail_filters = _build_available_filters(df, cols_meta)

    hydrated_widgets: List[WidgetResponse] = []
    for w in widgets:
        w_cfg = json.loads(w.widget_config)
        w_pos = json.loads(w.position_json)
        data = None
        if df is not None:
            try:
                data = execute_widget_query(df, w.widget_type, w_cfg, filters=filters)
            except Exception as e:
                data = {"error": str(e)}
        hydrated_widgets.append(WidgetResponse(
            id=w.id,
            dashboard_id=w.dashboard_id,
            widget_type=w.widget_type,
            widget_config=w_cfg,
            position_json=w_pos,
            data=data,
            created_at=w.created_at
        ))

    return DashboardDetailResponse(
        id=dash.id,
        workspace_id=dash.workspace_id,
        dataset_id=dash.dataset_id,
        title=dash.title,
        description=dash.description,
        layout_json=json.loads(dash.layout_json or "{}"),
        visibility=dash.visibility,
        created_at=dash.created_at,
        updated_at=dash.updated_at,
        widget_count=len(hydrated_widgets),
        widgets=hydrated_widgets,
        available_filters=avail_filters
    )

@router.post("/generate", response_model=DashboardDetailResponse, status_code=status.HTTP_201_CREATED)
def generate_ai_dashboard(
    req: DashboardGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Generates a Context-Aware or Natural Language Dashboard and persists it (FR-025, FR-026, FR-031)."""
    ws = get_user_workspace(req.workspace_id, db, current_user)
    dataset = get_verified_dataset(req.dataset_id, db, current_user)
    if dataset.workspace_id != ws.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Dataset does not belong to target workspace.")

    df, _ = get_active_dataset_dataframe(dataset.id, dataset.storage_path, dataset.format)
    cols = db.query(DatasetColumn).filter(DatasetColumn.dataset_id == dataset.id).all()
    cols_meta = [
        {"column_name": c.column_name, "physical_type": c.physical_type, "semantic_type": c.semantic_type}
        for c in cols
    ]

    planned_widgets = plan_context_aware_widgets(dataset.name, cols_meta, df, req.instruction)
    dash_title = req.title or (
        f"AI Dashboard: {req.instruction[:45]}..." if req.instruction and len(req.instruction) > 45
        else (f"AI Dashboard — {dataset.name}" if not req.instruction else req.instruction)
    )

    dash = Dashboard(
        workspace_id=ws.id,
        dataset_id=dataset.id,
        title=dash_title,
        description=req.instruction or f"Context-aware dashboard automatically generated from '{dataset.name}'.",
        layout_json=json.dumps({"mode": "context_aware", "instruction": req.instruction}),
        visibility=DashboardVisibility.PRIVATE
    )
    db.add(dash)
    db.flush()

    for pw in planned_widgets:
        db.add(DashboardWidget(
            dashboard_id=dash.id,
            widget_type=pw["widget_type"],
            widget_config=json.dumps(pw["widget_config"]),
            position_json=json.dumps(pw["position_json"])
        ))

    db.add(AuditLog(
        user_id=current_user.id,
        action="dashboard_generated",
        resource_type="dashboard",
        resource_id=dash.id,
        metadata_json=json.dumps({"dataset_id": dataset.id, "instruction": req.instruction})
    ))
    db.commit()
    db.refresh(dash)

    return _hydrate_dashboard(dash, db)

@router.post("", response_model=DashboardDetailResponse, status_code=status.HTTP_201_CREATED)
def create_manual_dashboard(
    req: DashboardCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Creates a custom manual dashboard (FR-027)."""
    ws = get_user_workspace(req.workspace_id, db, current_user)
    if req.dataset_id:
        get_verified_dataset(req.dataset_id, db, current_user)

    dash = Dashboard(
        workspace_id=ws.id,
        dataset_id=req.dataset_id,
        title=req.title,
        description=req.description,
        layout_json=json.dumps(req.layout_json),
        visibility=DashboardVisibility.PRIVATE
    )
    db.add(dash)
    db.flush()

    for w in req.widgets:
        db.add(DashboardWidget(
            dashboard_id=dash.id,
            widget_type=w.widget_type,
            widget_config=json.dumps(w.widget_config),
            position_json=json.dumps(w.position_json)
        ))

    db.commit()
    db.refresh(dash)
    return _hydrate_dashboard(dash, db)

@router.get("", response_model=List[DashboardResponse])
def list_dashboards(
    workspace_id: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Dashboard).join(Workspace, Dashboard.workspace_id == Workspace.id)
    if current_user.role != UserRole.ADMIN:
        query = query.filter(Workspace.user_id == current_user.id)
    if workspace_id:
        query = query.filter(Dashboard.workspace_id == workspace_id)

    dashboards = query.order_by(Dashboard.updated_at.desc()).all()
    results = []
    for d in dashboards:
        wc = db.query(func.count(DashboardWidget.id)).filter(DashboardWidget.dashboard_id == d.id).scalar() or 0
        results.append(DashboardResponse(
            id=d.id,
            workspace_id=d.workspace_id,
            dataset_id=d.dataset_id,
            title=d.title,
            description=d.description,
            layout_json=json.loads(d.layout_json or "{}"),
            visibility=d.visibility,
            created_at=d.created_at,
            updated_at=d.updated_at,
            widget_count=wc
        ))
    return results

@router.get("/{dashboard_id}", response_model=DashboardDetailResponse)
def get_dashboard_detail(
    dashboard_id: str,
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    date_column: Optional[str] = Query(None),
    filter_col: Optional[str] = Query(None),
    filter_val: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dash = _get_verified_dashboard(dashboard_id, db, current_user)
    filters = {}
    if date_column and (date_from or date_to):
        filters["date_column"] = date_column
        filters["date_from"] = date_from
        filters["date_to"] = date_to
    if filter_col and filter_val:
        filters["category_filter"] = {"column": filter_col, "value": filter_val}
    return _hydrate_dashboard(dash, db, filters=filters or None)

@router.patch("/{dashboard_id}", response_model=DashboardDetailResponse)
def update_dashboard(
    dashboard_id: str,
    req: DashboardUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dash = _get_verified_dashboard(dashboard_id, db, current_user)
    if req.title is not None:
        dash.title = req.title
    if req.description is not None:
        dash.description = req.description
    if req.layout_json is not None:
        dash.layout_json = json.dumps(req.layout_json)
    if req.visibility is not None:
        dash.visibility = req.visibility
    db.commit()
    db.refresh(dash)
    return _hydrate_dashboard(dash, db)

@router.delete("/{dashboard_id}")
def delete_dashboard(
    dashboard_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dash = _get_verified_dashboard(dashboard_id, db, current_user)
    db.delete(dash)
    db.commit()
    return {"message": f"Dashboard '{dash.title}' deleted successfully."}

@router.post("/{dashboard_id}/widgets", response_model=DashboardDetailResponse, status_code=status.HTTP_201_CREATED)
def add_widget(
    dashboard_id: str,
    req: WidgetCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dash = _get_verified_dashboard(dashboard_id, db, current_user)
    db.add(DashboardWidget(
        dashboard_id=dash.id,
        widget_type=req.widget_type,
        widget_config=json.dumps(req.widget_config),
        position_json=json.dumps(req.position_json)
    ))
    db.commit()
    return _hydrate_dashboard(dash, db)

@router.patch("/{dashboard_id}/widgets/{widget_id}", response_model=DashboardDetailResponse)
def update_widget(
    dashboard_id: str,
    widget_id: str,
    req: WidgetUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dash = _get_verified_dashboard(dashboard_id, db, current_user)
    widget = db.query(DashboardWidget).filter(
        DashboardWidget.id == widget_id, DashboardWidget.dashboard_id == dash.id
    ).first()
    if not widget:
        raise HTTPException(status_code=404, detail="Widget not found")
    if req.widget_type is not None:
        widget.widget_type = req.widget_type
    if req.widget_config is not None:
        widget.widget_config = json.dumps(req.widget_config)
    if req.position_json is not None:
        widget.position_json = json.dumps(req.position_json)
    db.commit()
    return _hydrate_dashboard(dash, db)

@router.delete("/{dashboard_id}/widgets/{widget_id}", response_model=DashboardDetailResponse)
def delete_widget(
    dashboard_id: str,
    widget_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dash = _get_verified_dashboard(dashboard_id, db, current_user)
    widget = db.query(DashboardWidget).filter(
        DashboardWidget.id == widget_id, DashboardWidget.dashboard_id == dash.id
    ).first()
    if not widget:
        raise HTTPException(status_code=404, detail="Widget not found")
    db.delete(widget)
    db.commit()
    return _hydrate_dashboard(dash, db)
