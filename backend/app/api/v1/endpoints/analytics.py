import json
from datetime import datetime, timezone
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, get_verified_dataset
from app.database.session import get_db
from app.models.user import User
from app.models.analytics import AnalyticsJob
from app.services.ingestion.file_parser import get_active_dataset_dataframe
from app.services.forecasting.forecaster import check_forecasting_eligibility, run_forecast
from app.services.anomaly.detector import detect_anomalies

router = APIRouter()

class ForecastRequest(BaseModel):
    dataset_id: str
    date_column: str
    target_column: str
    method: str = "exponential_smoothing"  # moving_average, exponential_smoothing, regression, arima
    horizon: int = 7

class AnomalyRequest(BaseModel):
    dataset_id: str
    target_column: str
    method: str = "iqr"  # iqr, z_score, isolation_forest
    z_threshold: float = 2.5
    contamination: float = 0.05

@router.post("/forecast/eligibility")
def forecast_eligibility(
    req: ForecastRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dataset = get_verified_dataset(req.dataset_id, db, current_user)
    df, _ = get_active_dataset_dataframe(dataset.id, dataset.storage_path, dataset.format)
    return check_forecasting_eligibility(df, req.date_column, req.target_column)

@router.post("/forecast")
def create_forecast(
    req: ForecastRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dataset = get_verified_dataset(req.dataset_id, db, current_user)
    df, _ = get_active_dataset_dataframe(dataset.id, dataset.storage_path, dataset.format)

    job = AnalyticsJob(
        dataset_id=dataset.id,
        job_type="forecast",
        parameters_json=json.dumps(req.model_dump()),
        status="processing"
    )
    db.add(job)
    db.flush()

    try:
        res = run_forecast(df, req.date_column, req.target_column, method=req.method, horizon=req.horizon)
        job.status = "completed"
        job.completed_at = datetime.now(timezone.utc)
        db.commit()
        return {"job_id": job.id, "status": "completed", **res}
    except Exception as e:
        job.status = "failed"
        job.error_message = str(e)
        db.commit()
        raise e

@router.post("/anomaly")
def create_anomaly_detection(
    req: AnomalyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dataset = get_verified_dataset(req.dataset_id, db, current_user)
    df, _ = get_active_dataset_dataframe(dataset.id, dataset.storage_path, dataset.format)

    job = AnalyticsJob(
        dataset_id=dataset.id,
        job_type="anomaly",
        parameters_json=json.dumps(req.model_dump()),
        status="processing"
    )
    db.add(job)
    db.flush()

    try:
        res = detect_anomalies(
            df, req.target_column,
            method=req.method,
            z_threshold=req.z_threshold,
            contamination=req.contamination
        )
        job.status = "completed"
        job.completed_at = datetime.now(timezone.utc)
        db.commit()
        return {"job_id": job.id, "status": "completed", **res}
    except Exception as e:
        job.status = "failed"
        job.error_message = str(e)
        db.commit()
        raise e

@router.get("/jobs/{job_id}")
def get_job_status(
    job_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    job = db.query(AnalyticsJob).filter(AnalyticsJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Analytics job not found")
    get_verified_dataset(job.dataset_id, db, current_user)
    return {
        "id": job.id,
        "dataset_id": job.dataset_id,
        "job_type": job.job_type,
        "status": job.status,
        "error_message": job.error_message,
        "created_at": job.created_at,
        "completed_at": job.completed_at
    }
