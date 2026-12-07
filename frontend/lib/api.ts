const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  created_at: string;
  updated_at: string;
}

export interface Workspace {
  id: string;
  user_id: string;
  name: string;
  description?: string;
  created_at: string;
  updated_at: string;
  dataset_count: number;
  dashboard_count: number;
}

export interface DatasetColumn {
  id: string;
  dataset_id: string;
  column_name: string;
  physical_type: string;
  semantic_type: string;
  description?: string;
  nullable: boolean;
  metadata_json: string;
}

export interface Dataset {
  id: string;
  workspace_id: string;
  name: string;
  original_filename: string;
  format: string;
  file_size: number;
  row_count: number;
  column_count: number;
  status: string;
  created_at: string;
  updated_at: string;
  quality_score: number;
}

export interface DatasetDetail extends Dataset {
  columns: DatasetColumn[];
}

export interface DatasetPreview {
  columns: string[];
  rows: Record<string, any>[];
  total_rows: number;
  is_cleaned: boolean;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

class ApiService {
  private getHeaders(contentType: string | null = 'application/json'): HeadersInit {
    const headers: HeadersInit = {};
    if (contentType) {
      headers['Content-Type'] = contentType;
    }
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('dataforge_token');
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }
    return headers;
  }

  private async handleResponse<T>(res: Response): Promise<T> {
    if (!res.ok) {
      let errorData: unknown;
      try {
        errorData = await res.json();
      } catch {
        const contentType = res.headers.get('content-type');
        const responseType = contentType ? ` (${contentType})` : '';
        throw new Error(`Request failed with status ${res.status}${responseType}.`);
      }

      if (typeof errorData === 'object' && errorData !== null && 'detail' in errorData) {
        const detail = errorData.detail;
        if (typeof detail === 'string') {
          throw new Error(detail);
        }
        if (Array.isArray(detail)) {
          const messages = detail
            .map((issue) => {
              if (typeof issue !== 'object' || issue === null || !('msg' in issue)) {
                return null;
              }
              const message = issue.msg;
              if (typeof message !== 'string') {
                return null;
              }
              const location = 'loc' in issue && Array.isArray(issue.loc)
                ? issue.loc.filter((part: unknown): part is string => typeof part === 'string').slice(1).join('.')
                : '';
              return location ? `${location}: ${message}` : message;
            })
            .filter((message): message is string => message !== null);
          if (messages.length > 0) {
            throw new Error(messages.join('; '));
          }
        }
      }
      throw new Error(`Request failed with status ${res.status}.`);
    }
    return res.json();
  }

  // Auth
  async register(data: { name: string; email: string; password: string }): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<AuthResponse>(res);
  }

  async login(data: { email: string; password: string }): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<AuthResponse>(res);
  }

  async getMe(): Promise<User> {
    const res = await fetch(`${API_BASE_URL}/auth/me`, { headers: this.getHeaders() });
    return this.handleResponse<User>(res);
  }

  async logout(): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE_URL}/auth/logout`, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    return this.handleResponse(res);
  }

  // Workspaces
  async getWorkspaces(): Promise<Workspace[]> {
    const res = await fetch(`${API_BASE_URL}/workspaces`, { headers: this.getHeaders() });
    return this.handleResponse<Workspace[]>(res);
  }

  async createWorkspace(data: { name: string; description?: string }): Promise<Workspace> {
    const res = await fetch(`${API_BASE_URL}/workspaces`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<Workspace>(res);
  }

  async updateWorkspace(id: string, data: { name?: string; description?: string }): Promise<Workspace> {
    const res = await fetch(`${API_BASE_URL}/workspaces/${id}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<Workspace>(res);
  }

  async deleteWorkspace(id: string): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE_URL}/workspaces/${id}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    return this.handleResponse(res);
  }

  // Datasets
  async uploadDataset(formData: FormData): Promise<DatasetDetail> {
    const res = await fetch(`${API_BASE_URL}/datasets/upload`, {
      method: 'POST',
      headers: this.getHeaders(null),
      body: formData,
    });
    return this.handleResponse<DatasetDetail>(res);
  }

  async getDatasets(workspaceId?: string): Promise<Dataset[]> {
    const url = workspaceId
      ? `${API_BASE_URL}/datasets?workspace_id=${encodeURIComponent(workspaceId)}`
      : `${API_BASE_URL}/datasets`;
    const res = await fetch(url, { headers: this.getHeaders() });
    return this.handleResponse<Dataset[]>(res);
  }

  async getDataset(id: string): Promise<DatasetDetail> {
    const res = await fetch(`${API_BASE_URL}/datasets/${id}`, { headers: this.getHeaders() });
    return this.handleResponse<DatasetDetail>(res);
  }

  async getDatasetPreview(id: string, limit = 50): Promise<DatasetPreview> {
    const res = await fetch(`${API_BASE_URL}/datasets/${id}/preview?limit=${limit}`, { headers: this.getHeaders() });
    return this.handleResponse<DatasetPreview>(res);
  }

  async getDatasetProfile(id: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/datasets/${id}/profile`, { headers: this.getHeaders() });
    return this.handleResponse<any>(res);
  }

  async updateColumn(datasetId: string, columnId: string, data: { semantic_type?: string; description?: string }): Promise<DatasetColumn> {
    const res = await fetch(`${API_BASE_URL}/datasets/${datasetId}/columns/${columnId}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<DatasetColumn>(res);
  }

  async previewCleaning(datasetId: string, config: any): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/datasets/${datasetId}/clean/preview`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(config),
    });
    return this.handleResponse<any>(res);
  }

  async applyCleaning(datasetId: string, config: any): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/datasets/${datasetId}/clean/apply`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(config),
    });
    return this.handleResponse<any>(res);
  }

  async deleteDataset(id: string): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE_URL}/datasets/${id}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    return this.handleResponse(res);
  }

  // Dashboards
  async generateDashboard(data: { workspace_id: string; dataset_id: string; instruction?: string; title?: string }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/dashboards/generate`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<any>(res);
  }

  async createDashboard(data: any): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/dashboards`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<any>(res);
  }

  async getDashboards(workspaceId?: string): Promise<any[]> {
    const url = workspaceId
      ? `${API_BASE_URL}/dashboards?workspace_id=${encodeURIComponent(workspaceId)}`
      : `${API_BASE_URL}/dashboards`;
    const res = await fetch(url, { headers: this.getHeaders() });
    return this.handleResponse<any[]>(res);
  }

  async getDashboard(id: string, params?: Record<string, string>): Promise<any> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    const res = await fetch(`${API_BASE_URL}/dashboards/${id}${qs}`, { headers: this.getHeaders() });
    return this.handleResponse<any>(res);
  }

  async addWidget(dashboardId: string, widget: any): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/dashboards/${dashboardId}/widgets`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(widget),
    });
    return this.handleResponse<any>(res);
  }

  async deleteWidget(dashboardId: string, widgetId: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/dashboards/${dashboardId}/widgets/${widgetId}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    return this.handleResponse<any>(res);
  }

  async deleteDashboard(id: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/dashboards/${id}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    return this.handleResponse<any>(res);
  }

  // AI Analyst
  async askAiAnalyst(data: { dataset_id: string; question: string; conversation_id?: string }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/ai/chat`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<any>(res);
  }

  async getConversations(datasetId?: string): Promise<any[]> {
    const url = datasetId
      ? `${API_BASE_URL}/ai/conversations?dataset_id=${encodeURIComponent(datasetId)}`
      : `${API_BASE_URL}/ai/conversations`;
    const res = await fetch(url, { headers: this.getHeaders() });
    return this.handleResponse<any[]>(res);
  }

  async getConversationMessages(id: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/ai/conversations/${id}`, { headers: this.getHeaders() });
    return this.handleResponse<any>(res);
  }

  // Predictive Analytics & Anomaly Detection
  async checkForecastEligibility(data: { dataset_id: string; date_column: string; target_column: string }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/analytics/forecast/eligibility`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<any>(res);
  }

  async runForecast(data: { dataset_id: string; date_column: string; target_column: string; method: string; horizon: number }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/analytics/forecast`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<any>(res);
  }

  async runAnomalyDetection(data: { dataset_id: string; target_column: string; method: string; z_threshold?: number; contamination?: number }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/analytics/anomaly`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<any>(res);
  }

  // Reports
  async generateReport(data: { dataset_id: string; dashboard_id?: string; title?: string; format: 'pdf' | 'xlsx' }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/reports/generate`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<any>(res);
  }

  async getReports(workspaceId?: string): Promise<any[]> {
    const url = workspaceId
      ? `${API_BASE_URL}/reports?workspace_id=${encodeURIComponent(workspaceId)}`
      : `${API_BASE_URL}/reports`;
    const res = await fetch(url, { headers: this.getHeaders() });
    return this.handleResponse<any[]>(res);
  }

  async downloadReportFile(reportId: string, filename: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/reports/${reportId}/download`, {
      headers: this.getHeaders(null),
    });
    if (!res.ok) throw new Error('Failed to download report');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  }

  // Public Insights
  async getPublicDatasets(params?: Record<string, string>): Promise<any[]> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    const res = await fetch(`${API_BASE_URL}/public/datasets${qs}`, { headers: this.getHeaders() });
    return this.handleResponse<any[]>(res);
  }

  async getPublicDatasetDetail(id: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/public/datasets/${id}`, { headers: this.getHeaders() });
    return this.handleResponse<any>(res);
  }

  async getPublicDatasetVisualizations(id: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/public/datasets/${id}/visualizations`, { headers: this.getHeaders() });
    return this.handleResponse<any>(res);
  }

  // Community Gallery
  async getGalleryCategories(): Promise<any[]> {
    const res = await fetch(`${API_BASE_URL}/gallery/categories`, { headers: this.getHeaders() });
    return this.handleResponse<any[]>(res);
  }

  async getGallery(params?: Record<string, string>): Promise<any[]> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    const res = await fetch(`${API_BASE_URL}/gallery${qs}`, { headers: this.getHeaders() });
    return this.handleResponse<any[]>(res);
  }

  async getGalleryDetail(publicationId: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/gallery/${publicationId}`, { headers: this.getHeaders() });
    return this.handleResponse<any>(res);
  }

  async publishDashboard(data: { dashboard_id: string; title?: string; description?: string; category_id?: string; visibility: string }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/gallery/publish`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<any>(res);
  }

  async unpublishDashboard(publicationId: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/gallery/${publicationId}/unpublish`, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    return this.handleResponse<any>(res);
  }

  async duplicateGalleryLayout(publicationId: string, data: { target_workspace_id: string; new_title?: string }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/gallery/${publicationId}/duplicate-layout`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    return this.handleResponse<any>(res);
  }
}

export const api = new ApiService();
