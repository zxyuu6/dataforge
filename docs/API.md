# DATAFORGE AI — REST API SPECIFICATION (v1)

Base Prefix: `/api/v1` (Interactive Docs at `/api/v1/docs`)

- **Authentication:** `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`
- **Workspaces:** `GET /workspaces`, `POST /workspaces`, `GET /workspaces/{id}`, `PATCH /workspaces/{id}`, `DELETE /workspaces/{id}`
- **Datasets & Preparation:** `POST /datasets/upload`, `GET /datasets`, `GET /datasets/{id}`, `GET /datasets/{id}/preview`, `GET /datasets/{id}/profile`, `GET /datasets/{id}/schema`, `PATCH /datasets/{id}/columns/{col_id}`, `POST /datasets/{id}/clean/preview`, `POST /datasets/{id}/clean/apply`, `GET /datasets/{id}/transformations`, `DELETE /datasets/{id}`
- **Dashboards:** `POST /dashboards/generate`, `POST /dashboards`, `GET /dashboards`, `GET /dashboards/{id}`, `PATCH /dashboards/{id}`, `DELETE /dashboards/{id}`, `POST /dashboards/{id}/widgets`, `PATCH /dashboards/{id}/widgets/{wid}`, `DELETE /dashboards/{id}/widgets/{wid}`
- **AI Analyst:** `POST /ai/chat`, `GET /ai/conversations`, `GET /ai/conversations/{id}`
- **Analytics:** `POST /analytics/forecast/eligibility`, `POST /analytics/forecast`, `POST /analytics/anomaly`, `GET /analytics/jobs/{id}`
- **Reports:** `POST /reports/generate`, `GET /reports`, `GET /reports/{id}/download`
- **Public Insights:** `GET /public/sources`, `GET /public/datasets`, `GET /public/datasets/{id}`, `GET /public/datasets/{id}/visualizations`, `PATCH /public/datasets/{id}/status`
- **Community Gallery:** `GET /gallery/categories`, `GET /gallery`, `GET /gallery/{id}`, `POST /gallery/publish`, `POST /gallery/{id}/unpublish`, `POST /gallery/{id}/duplicate-layout`
