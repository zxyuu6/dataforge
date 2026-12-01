import json
from typing import List
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.api.deps import get_current_user, get_user_workspace
from app.database.session import get_db
from app.models.user import User, UserRole
from app.models.workspace import Workspace
from app.models.dataset import Dataset
from app.models.dashboard import Dashboard
from app.models.audit import AuditLog
from app.schemas.workspace import WorkspaceCreate, WorkspaceUpdate, WorkspaceResponse

router = APIRouter()

@router.get("", response_model=List[WorkspaceResponse])
def get_workspaces(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Workspace)
    if current_user.role != UserRole.ADMIN:
        query = query.filter(Workspace.user_id == current_user.id)

    workspaces = query.order_by(Workspace.created_at.desc()).all()
    results = []
    for ws in workspaces:
        ds_count = db.query(func.count(Dataset.id)).filter(Dataset.workspace_id == ws.id).scalar() or 0
        db_count = db.query(func.count(Dashboard.id)).filter(Dashboard.workspace_id == ws.id).scalar() or 0
        results.append(WorkspaceResponse(
            id=ws.id,
            user_id=ws.user_id,
            name=ws.name,
            description=ws.description,
            created_at=ws.created_at,
            updated_at=ws.updated_at,
            dataset_count=ds_count,
            dashboard_count=db_count
        ))
    return results

@router.post("", response_model=WorkspaceResponse, status_code=status.HTTP_201_CREATED)
def create_workspace(
    ws_in: WorkspaceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    workspace = Workspace(
        user_id=current_user.id,
        name=ws_in.name,
        description=ws_in.description
    )
    db.add(workspace)
    db.commit()
    db.refresh(workspace)

    audit = AuditLog(
        user_id=current_user.id,
        action="workspace_created",
        resource_type="workspace",
        resource_id=workspace.id,
        metadata_json=json.dumps({"name": workspace.name})
    )
    db.add(audit)
    db.commit()

    return WorkspaceResponse(
        id=workspace.id,
        user_id=workspace.user_id,
        name=workspace.name,
        description=workspace.description,
        created_at=workspace.created_at,
        updated_at=workspace.updated_at,
        dataset_count=0,
        dashboard_count=0
    )

@router.get("/{workspace_id}", response_model=WorkspaceResponse)
def get_workspace(
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace: Workspace = Depends(get_user_workspace)
):
    ds_count = db.query(func.count(Dataset.id)).filter(Dataset.workspace_id == workspace.id).scalar() or 0
    db_count = db.query(func.count(Dashboard.id)).filter(Dashboard.workspace_id == workspace.id).scalar() or 0
    return WorkspaceResponse(
        id=workspace.id,
        user_id=workspace.user_id,
        name=workspace.name,
        description=workspace.description,
        created_at=workspace.created_at,
        updated_at=workspace.updated_at,
        dataset_count=ds_count,
        dashboard_count=db_count
    )

@router.patch("/{workspace_id}", response_model=WorkspaceResponse)
def update_workspace(
    workspace_id: str,
    ws_in: WorkspaceUpdate,
    db: Session = Depends(get_db),
    workspace: Workspace = Depends(get_user_workspace),
    current_user: User = Depends(get_current_user)
):
    if ws_in.name is not None:
        workspace.name = ws_in.name
    if ws_in.description is not None:
        workspace.description = ws_in.description

    db.commit()
    db.refresh(workspace)

    audit = AuditLog(
        user_id=current_user.id,
        action="workspace_updated",
        resource_type="workspace",
        resource_id=workspace.id,
        metadata_json=json.dumps({"name": workspace.name})
    )
    db.add(audit)
    db.commit()

    ds_count = db.query(func.count(Dataset.id)).filter(Dataset.workspace_id == workspace.id).scalar() or 0
    db_count = db.query(func.count(Dashboard.id)).filter(Dashboard.workspace_id == workspace.id).scalar() or 0
    return WorkspaceResponse(
        id=workspace.id,
        user_id=workspace.user_id,
        name=workspace.name,
        description=workspace.description,
        created_at=workspace.created_at,
        updated_at=workspace.updated_at,
        dataset_count=ds_count,
        dashboard_count=db_count
    )

@router.delete("/{workspace_id}", status_code=status.HTTP_200_OK)
def delete_workspace(
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace: Workspace = Depends(get_user_workspace),
    current_user: User = Depends(get_current_user)
):
    ws_name = workspace.name
    db.delete(workspace)

    audit = AuditLog(
        user_id=current_user.id,
        action="workspace_deleted",
        resource_type="workspace",
        resource_id=workspace_id,
        metadata_json=json.dumps({"name": ws_name})
    )
    db.add(audit)
    db.commit()

    return {"message": f"Workspace '{ws_name}' and all associated assets deleted successfully"}
