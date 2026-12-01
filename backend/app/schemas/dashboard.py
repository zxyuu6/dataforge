from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, ConfigDict
from app.models.dashboard import DashboardVisibility

class WidgetCreate(BaseModel):
    widget_type: str
    widget_config: Dict[str, Any]
    position_json: Dict[str, Any] = {"x": 0, "y": 0, "w": 6, "h": 4}

class WidgetUpdate(BaseModel):
    widget_type: Optional[str] = None
    widget_config: Optional[Dict[str, Any]] = None
    position_json: Optional[Dict[str, Any]] = None

class WidgetResponse(BaseModel):
    id: str
    dashboard_id: str
    widget_type: str
    widget_config: Dict[str, Any]
    position_json: Dict[str, Any]
    data: Optional[Dict[str, Any]] = None
    created_at: datetime

class DashboardCreate(BaseModel):
    workspace_id: str
    dataset_id: Optional[str] = None
    title: str
    description: Optional[str] = None
    layout_json: Dict[str, Any] = {}
    widgets: List[WidgetCreate] = []

class DashboardGenerateRequest(BaseModel):
    workspace_id: str
    dataset_id: str
    instruction: Optional[str] = None
    title: Optional[str] = None

class DashboardUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    layout_json: Optional[Dict[str, Any]] = None
    visibility: Optional[DashboardVisibility] = None

class DashboardResponse(BaseModel):
    id: str
    workspace_id: str
    dataset_id: Optional[str] = None
    title: str
    description: Optional[str] = None
    layout_json: Dict[str, Any] = {}
    visibility: DashboardVisibility
    created_at: datetime
    updated_at: datetime
    widget_count: int = 0

    model_config = ConfigDict(from_attributes=True)

class DashboardDetailResponse(DashboardResponse):
    widgets: List[WidgetResponse] = []
    available_filters: Dict[str, Any] = {}
