from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, ConfigDict
from app.models.dataset import DatasetStatus

class ColumnBase(BaseModel):
    column_name: str
    physical_type: str
    semantic_type: str
    description: Optional[str] = None
    nullable: bool = True
    metadata_json: str = "{}"

class ColumnResponse(ColumnBase):
    id: str
    dataset_id: str

    model_config = ConfigDict(from_attributes=True)

class ColumnUpdate(BaseModel):
    semantic_type: Optional[str] = None
    description: Optional[str] = None

class DatasetResponse(BaseModel):
    id: str
    workspace_id: str
    name: str
    original_filename: str
    format: str
    file_size: int
    row_count: int
    column_count: int
    status: DatasetStatus
    created_at: datetime
    updated_at: datetime
    quality_score: Optional[float] = 100.0

    model_config = ConfigDict(from_attributes=True)

class DatasetDetailResponse(DatasetResponse):
    columns: List[ColumnResponse] = []

class CleaningConfig(BaseModel):
    remove_duplicates: bool = True
    missing_values: Dict[str, Any] = {
        "drop_rows": False,
        "numeric_impute": "mean",
        "categorical_impute": "mode"
    }
    normalize_currency: bool = True
    normalize_dates: bool = True
