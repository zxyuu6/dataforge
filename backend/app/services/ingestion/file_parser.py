import os
import uuid
from pathlib import Path
from typing import Tuple, Optional
import pandas as pd
from fastapi import UploadFile, HTTPException, status
from app.core.config import settings

ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".json"}
MAX_FILE_SIZE = 50 * 1024 * 1024  # 50 MB

def validate_and_save_upload(file: UploadFile, workspace_id: str) -> Tuple[str, str, str, int]:
    """
    Validates file extension, size, and saves to storage/uploads.
    Returns: (dataset_id, storage_path, file_format, file_size)
    """
    original_filename = file.filename or "dataset"
    ext = Path(original_filename).suffix.lower()

    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format '{ext}'. Allowed formats: CSV, XLSX, JSON."
        )

    dataset_id = str(uuid.uuid4())
    stored_filename = f"{dataset_id}{ext}"
    storage_path = settings.UPLOAD_DIR / stored_filename

    content = file.file.read()
    file_size = len(content)

    if file_size > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File exceeds maximum allowed size of 50MB (received {file_size / (1024*1024):.2f}MB)."
        )

    if file_size == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty."
        )

    with open(storage_path, "wb") as f:
        f.write(content)

    file_format = ext.replace(".", "")
    return dataset_id, str(storage_path), file_format, file_size

def load_dataset_dataframe(storage_path: str, file_format: str, nrows: Optional[int] = None) -> pd.DataFrame:
    """Loads dataset file into a Pandas DataFrame reliably across encodings."""
    if not os.path.exists(storage_path):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset storage file not found on server."
        )

    try:
        if file_format == "csv":
            try:
                df = pd.read_csv(storage_path, nrows=nrows, encoding="utf-8")
            except UnicodeDecodeError:
                df = pd.read_csv(storage_path, nrows=nrows, encoding="latin1")
        elif file_format == "xlsx":
            df = pd.read_excel(storage_path, nrows=nrows)
        elif file_format == "json":
            df = pd.read_json(storage_path)
            if nrows:
                df = df.head(nrows)
        elif file_format == "parquet":
            df = pd.read_parquet(storage_path)
            if nrows:
                df = df.head(nrows)
        else:
            raise ValueError(f"Unknown format: {file_format}")

        if df.empty and nrows is None:
            raise ValueError("Dataset contains 0 rows.")

        return df
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Failed to parse dataset file: {str(e)}"
        )

def get_active_dataset_dataframe(dataset_id: str, storage_path: str, file_format: str, nrows: Optional[int] = None) -> Tuple[pd.DataFrame, bool]:
    """Loads cleaned parquet version if approved by user, else raw original file."""
    processed_path = settings.PROCESSED_DIR / f"{dataset_id}.parquet"
    if processed_path.exists():
        return load_dataset_dataframe(str(processed_path), "parquet", nrows=nrows), True
    return load_dataset_dataframe(storage_path, file_format, nrows=nrows), False
