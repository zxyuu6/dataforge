from fastapi import APIRouter
from app.api.v1.endpoints import (
    auth, workspaces, datasets, dashboards, ai_analyst, analytics, reports, public_insights, community
)

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(workspaces.router, prefix="/workspaces", tags=["Workspaces"])
api_router.include_router(datasets.router, prefix="/datasets", tags=["Datasets"])
api_router.include_router(dashboards.router, prefix="/dashboards", tags=["Dashboards"])
api_router.include_router(ai_analyst.router, prefix="/ai", tags=["AI Data Analyst"])
api_router.include_router(analytics.router, prefix="/analytics", tags=["Predictive Analytics & Anomaly Detection"])
api_router.include_router(reports.router, prefix="/reports", tags=["Reports"])
api_router.include_router(public_insights.router, prefix="/public", tags=["Public Insights"])
api_router.include_router(community.router, prefix="/gallery", tags=["Community Gallery"])
