import os
import json
import uuid
from typing import Optional
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, get_verified_dataset
from app.database.session import get_db
from app.models.user import User, UserRole
from app.models.workspace import Workspace
from app.models.dataset import Dataset, DataProfile
from app.models.dashboard import Dashboard, DashboardWidget
from app.models.analytics import Report
from app.models.audit import AuditLog
from app.services.ingestion.file_parser import get_active_dataset_dataframe
from app.services.dashboard.planner import execute_widget_query
from app.services.reporting.report_generator import generate_pdf_report, generate_excel_report

router = APIRouter()

class ReportGenerateRequest(BaseModel):
    dataset_id: str
    dashboard_id: Optional[str] = None
    title: Optional[str] = None
    format: str = "pdf"  # pdf or xlsx

@router.post("/generate")
def create_report(
    req: ReportGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    fmt = req.format.lower()
    if fmt not in {"pdf", "xlsx"}:
        raise HTTPException(status_code=400, detail="Format must be 'pdf' or 'xlsx'")

    dataset = get_verified_dataset(req.dataset_id, db, current_user)
    df, _ = get_active_dataset_dataframe(dataset.id, dataset.storage_path, dataset.format)

    profile_rec = db.query(DataProfile).filter(DataProfile.dataset_id == dataset.id).first()
    profile_data = json.loads(profile_rec.profile_json) if profile_rec else {"summary": {}, "columns": []}

    dashboard_title = None
    kpis = []
    if req.dashboard_id:
        dash = db.query(Dashboard).filter(Dashboard.id == req.dashboard_id).first()
        if dash and dash.workspace_id == dataset.workspace_id:
            dashboard_title = dash.title
            widgets = db.query(DashboardWidget).filter(DashboardWidget.dashboard_id == dash.id, DashboardWidget.widget_type == "kpi").all()
            for w in widgets:
                cfg = json.loads(w.widget_config)
                res = execute_widget_query(df, "kpi", cfg)
                kpis.append({"title": cfg.get("title", "KPI"), "value": res.get("value", 0)})

    report_id = str(uuid.uuid4())
    title = req.title or f"Laporan Analisis — {dataset.name}"

    if fmt == "pdf":
        file_path = generate_pdf_report(report_id, title, dataset.name, profile_data, df, dashboard_title=dashboard_title, kpis=kpis)
    else:
        file_path = generate_excel_report(report_id, title, dataset.name, profile_data, df, dashboard_title=dashboard_title, kpis=kpis)

    report = Report(
        id=report_id,
        dashboard_id=req.dashboard_id,
        dataset_id=dataset.id,
        workspace_id=dataset.workspace_id,
        title=title,
        file_path=file_path,
        format=fmt,
        status="ready"
    )
    db.add(report)
    db.add(AuditLog(
        user_id=current_user.id,
        action="report_exported",
        resource_type="report",
        resource_id=report_id,
        metadata_json=json.dumps({"format": fmt, "dataset_id": dataset.id})
    ))
    db.commit()
    db.refresh(report)

    return {
        "id": report.id,
        "title": report.title,
        "format": report.format,
        "status": report.status,
        "created_at": report.created_at,
        "download_url": f"/api/v1/reports/{report.id}/download"
    }

@router.get("")
def list_reports(
    workspace_id: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    q = db.query(Report).join(Workspace, Report.workspace_id == Workspace.id)
    if current_user.role != UserRole.ADMIN:
        q = q.filter(Workspace.user_id == current_user.id)
    if workspace_id:
        q = q.filter(Report.workspace_id == workspace_id)
    items = q.order_by(Report.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "title": r.title,
            "dataset_id": r.dataset_id,
            "dashboard_id": r.dashboard_id,
            "format": r.format,
            "status": r.status,
            "created_at": r.created_at,
            "download_url": f"/api/v1/reports/{r.id}/download"
        }
        for r in items
    ]

@router.get("/{report_id}/download")
def download_report(
    report_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    ws = db.query(Workspace).filter(Workspace.id == report.workspace_id).first()
    if not ws or (ws.user_id != current_user.id and current_user.role != UserRole.ADMIN):
        raise HTTPException(status_code=403, detail="Access denied")
    if not os.path.exists(report.file_path):
        raise HTTPException(status_code=404, detail="Report file missing on storage")

    media_type = "application/pdf" if report.format == "pdf" else "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    filename = f"{report.title.replace(' ', '_')}.{report.format}"
    return FileResponse(path=report.file_path, media_type=media_type, filename=filename)
