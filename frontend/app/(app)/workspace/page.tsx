'use client';

import React, { useState, useEffect, Suspense, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import AppShell from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth-context';
import { api, Workspace, Dataset, DatasetDetail, DatasetPreview } from '@/lib/api';
import {
  FolderGit2, Database, BarChart3, Plus, Trash2, Edit2, UploadCloud,
  FileSpreadsheet, AlertCircle, ShieldCheck, Eye, Check, BotMessageSquare, TrendingUp
} from 'lucide-react';

function WorkspaceView() {
  const { activeWorkspaceId, setActiveWorkspaceId } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [activeTab, setActiveTab] = useState<'datasets' | 'settings'>('datasets');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const [selectedDataset, setSelectedDataset] = useState<DatasetDetail | null>(null);
  const [datasetPreview, setDatasetPreview] = useState<DatasetPreview | null>(null);
  const [datasetProfile, setDatasetProfile] = useState<any>(null);
  const [inspectorTab, setInspectorTab] = useState<'preview' | 'profile' | 'schema' | 'cleaning'>('preview');

  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadName, setUploadName] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [nameInput, setNameInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const [cleaningConfig, setCleaningConfig] = useState({
    remove_duplicates: true,
    missing_values: { drop_rows: false, numeric_impute: 'mean', categorical_impute: 'mode' },
    normalize_currency: true,
    normalize_dates: true
  });
  const [cleaningPreview, setCleaningPreview] = useState<any>(null);
  const [cleanLoading, setCleanLoading] = useState(false);

  const fetchWorkspaces = async () => {
    try {
      const data = await api.getWorkspaces();
      setWorkspaces(data);
      if (data.length > 0 && !activeWorkspaceId) {
        setActiveWorkspaceId(data[0].id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchDatasets = async () => {
    if (!activeWorkspaceId) return;
    try {
      const data = await api.getDatasets(activeWorkspaceId);
      setDatasets(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => { fetchWorkspaces(); }, []);
  useEffect(() => { if (activeWorkspaceId) fetchDatasets(); }, [activeWorkspaceId]);
  useEffect(() => { if (searchParams.get('action') === 'upload') setIsUploadOpen(true); }, [searchParams]);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0];

  const handleOpenDataset = async (ds: Dataset) => {
    setCleaningPreview(null);
    try {
      const [detail, preview, prof] = await Promise.all([
        api.getDataset(ds.id),
        api.getDatasetPreview(ds.id, 50),
        api.getDatasetProfile(ds.id)
      ]);
      setSelectedDataset(detail);
      setDatasetPreview(preview);
      setDatasetProfile(prof);
    } catch (err: any) {
      alert(err.message || 'Failed to load dataset details');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setUploadFile(file);
      setUploadName(file.name.replace(/\.[^/.]+$/, ''));
      setUploadError(null);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile || !activeWorkspaceId) {
      setUploadError('Please select a CSV, XLSX, or JSON file');
      return;
    }
    setIsUploading(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('workspace_id', activeWorkspaceId);
      if (uploadName.trim()) formData.append('name', uploadName.trim());

      const res = await api.uploadDataset(formData);
      setIsUploadOpen(false);
      setUploadFile(null);
      setUploadName('');
      await fetchDatasets();
      await fetchWorkspaces();
      handleOpenDataset(res);
    } catch (err: any) {
      setUploadError(err.message || 'Failed to upload dataset');
    } finally {
      setIsUploading(false);
    }
  };

  const handleUpdateColumnSemantic = async (columnId: string, newSemanticType: string) => {
    if (!selectedDataset) return;
    try {
      await api.updateColumn(selectedDataset.id, columnId, { semantic_type: newSemanticType });
      const detail = await api.getDataset(selectedDataset.id);
      setSelectedDataset(detail);
    } catch (err: any) {
      alert(err.message || 'Failed to update semantic type');
    }
  };

  const handlePreviewCleaning = async () => {
    if (!selectedDataset) return;
    setCleanLoading(true);
    try {
      const preview = await api.previewCleaning(selectedDataset.id, cleaningConfig);
      setCleaningPreview(preview);
    } catch (err: any) {
      alert(err.message || 'Failed to preview cleaning');
    } finally {
      setCleanLoading(false);
    }
  };

  const handleApplyCleaning = async () => {
    if (!selectedDataset) return;
    if (!confirm('Approve cleaning? Original raw file remains untouched in private storage.')) return;
    setCleanLoading(true);
    try {
      const res = await api.applyCleaning(selectedDataset.id, cleaningConfig);
      alert(res.message);
      await fetchDatasets();
      handleOpenDataset(selectedDataset);
    } catch (err: any) {
      alert(err.message || 'Failed to apply cleaning');
    } finally {
      setCleanLoading(false);
    }
  };

  const handleDeleteDataset = async (datasetId: string, datasetName: string) => {
    if (!confirm(`Delete dataset '${datasetName}' permanently?`)) return;
    try {
      await api.deleteDataset(datasetId);
      if (selectedDataset?.id === datasetId) setSelectedDataset(null);
      await fetchDatasets();
      await fetchWorkspaces();
    } catch (err: any) {
      alert(err.message || 'Failed to delete dataset');
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    setActionLoading(true);
    try {
      const created = await api.createWorkspace({ name: nameInput, description: descInput });
      await fetchWorkspaces();
      setActiveWorkspaceId(created.id);
      setIsCreateOpen(false);
      setNameInput('');
      setDescInput('');
    } catch (err: any) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || !nameInput.trim()) return;
    setActionLoading(true);
    try {
      await api.updateWorkspace(activeWorkspace.id, { name: nameInput, description: descInput });
      await fetchWorkspaces();
      setIsEditOpen(false);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!activeWorkspace) return;
    if (!confirm(`Delete workspace '${activeWorkspace.name}' and all assets?`)) return;
    setActionLoading(true);
    try {
      await api.deleteWorkspace(activeWorkspace.id);
      setActiveWorkspaceId(null);
      await fetchWorkspaces();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-2xl bg-graphite-950 border border-graphite-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <FolderGit2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-warm-50">{activeWorkspace ? activeWorkspace.name : 'Workspace'}</h2>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-mono border border-emerald-500/20">
                Tenant-Isolated
              </span>
            </div>
            <p className="text-xs text-graphite-400 mt-0.5">{activeWorkspace?.description || 'Private data intelligence workspace.'}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => {
              if (activeWorkspace) {
                setNameInput(activeWorkspace.name);
                setDescInput(activeWorkspace.description || '');
                setIsEditOpen(true);
              }
            }}
            className="px-3 py-1.5 rounded-lg bg-graphite-850 hover:bg-graphite-800 border border-graphite-700 text-xs font-medium text-warm-50 flex items-center gap-1.5"
          >
            <Edit2 className="w-3.5 h-3.5 text-graphite-400" />
            <span>Rename</span>
          </button>
          <button
            onClick={() => { setNameInput(''); setDescInput(''); setIsCreateOpen(true); }}
            className="px-3 py-1.5 rounded-lg bg-graphite-850 hover:bg-graphite-800 border border-graphite-700 text-xs font-medium text-warm-50 flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400" />
            <span>New Workspace</span>
          </button>
          <button
            onClick={() => setIsUploadOpen(true)}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-graphite-950 text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-500/20"
          >
            <UploadCloud className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Upload Dataset</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-graphite-800 pb-1">
        <button
          onClick={() => setActiveTab('datasets')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center gap-2 ${
            activeTab === 'datasets' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'text-graphite-400 hover:text-warm-50'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>Ingested Datasets ({datasets.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('settings')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center gap-2 ${
            activeTab === 'settings' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'text-graphite-400 hover:text-warm-50'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Isolation & Governance</span>
        </button>
      </div>

      {activeTab === 'datasets' && (
        <div className="space-y-6">
          {datasets.length === 0 ? (
            <div className="rounded-2xl bg-graphite-950 border border-graphite-800 p-12 text-center">
              <div className="max-w-md mx-auto">
                <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mx-auto mb-4">
                  <UploadCloud className="w-8 h-8" />
                </div>
                <h3 className="text-base font-bold text-warm-50 mb-1">No Datasets Uploaded Yet</h3>
                <p className="text-xs text-graphite-400 leading-relaxed mb-6">
                  Upload your CSV, XLSX, or JSON file. DATAFORGE AI automatically profiles columns, checks missing/duplicate cells, and classifies semantic types.
                </p>
                <button
                  onClick={() => setIsUploadOpen(true)}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-graphite-950 text-xs font-bold inline-flex items-center gap-2"
                >
                  <UploadCloud className="w-4 h-4 stroke-[2.5]" />
                  <span>Upload Dataset</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {datasets.map((ds) => (
                <div
                  key={ds.id}
                  onClick={() => handleOpenDataset(ds)}
                  className={`p-4 rounded-xl bg-graphite-950 border cursor-pointer transition-all ${
                    selectedDataset?.id === ds.id ? 'border-emerald-500/60 bg-graphite-900' : 'border-graphite-800 hover:border-emerald-500/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-bold border border-emerald-500/20">
                      {ds.format}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-emerald-400 font-bold">Quality: {ds.quality_score}%</span>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDeleteDataset(ds.id, ds.name); }}
                        className="p-1 text-graphite-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <h3 className="text-sm font-bold text-warm-50 truncate">{ds.name}</h3>
                  <p className="text-[11px] text-graphite-400 font-mono mt-0.5 truncate">{ds.original_filename} ({(ds.file_size / 1024).toFixed(1)} KB)</p>
                  <div className="flex items-center justify-between text-xs text-graphite-300 font-mono mt-4 pt-3 border-t border-graphite-800">
                    <span><strong className="text-emerald-400">{ds.row_count.toLocaleString()}</strong> rows</span>
                    <span><strong className="text-cyan-400">{ds.column_count}</strong> cols</span>
                    <span className="text-[10px] text-graphite-500">{new Date(ds.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectedDataset && (
            <div className="rounded-2xl bg-graphite-950 border border-graphite-700/80 p-6 shadow-2xl space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-graphite-800">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-warm-50">{selectedDataset.name}</h3>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono">
                      {datasetPreview?.is_cleaned ? 'Cleansed Parquet Active' : 'Raw Storage Active'}
                    </span>
                  </div>
                  <p className="text-xs text-graphite-400 font-mono mt-0.5">
                    {selectedDataset.row_count} rows · {selectedDataset.column_count} cols · Quality: {selectedDataset.quality_score}%
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => router.push(`/ai-analyst?dataset=${selectedDataset.id}`)}
                    className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <BotMessageSquare className="w-3.5 h-3.5" />
                    <span>Ask AI Analyst</span>
                  </button>
                  <button
                    onClick={() => router.push(`/analytics?dataset=${selectedDataset.id}`)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Forecast & Anomaly</span>
                  </button>
                  <button
                    onClick={() => router.push(`/dashboards?dataset=${selectedDataset.id}`)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-graphite-950 text-xs font-bold flex items-center gap-1.5"
                  >
                    <BarChart3 className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Auto Dashboard</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-4 border-b border-graphite-800 pb-2 overflow-x-auto">
                {[
                  { id: 'preview', label: `Data Preview (${datasetPreview?.rows.length || 0})` },
                  { id: 'profile', label: 'Statistical Profile' },
                  { id: 'schema', label: `Semantic Classification (${selectedDataset.columns.length})` },
                  { id: 'cleaning', label: 'Data Cleaning & Approval' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setInspectorTab(tab.id as any)}
                    className={`text-xs font-semibold pb-1 border-b-2 whitespace-nowrap ${
                      inspectorTab === tab.id ? 'border-emerald-400 text-emerald-400' : 'border-transparent text-graphite-400 hover:text-warm-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {inspectorTab === 'preview' && datasetPreview && (
                <div className="overflow-x-auto max-h-96 border border-graphite-800 rounded-xl bg-graphite-900">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-graphite-950 sticky top-0 border-b border-graphite-800 text-graphite-300 font-mono text-[11px]">
                      <tr>
                        {datasetPreview.columns.map((col) => (
                          <th key={col} className="p-2.5 font-semibold whitespace-nowrap">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-graphite-800/60 font-mono text-[11px] text-graphite-200">
                      {datasetPreview.rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-graphite-850/80">
                          {datasetPreview.columns.map((col) => (
                            <td key={col} className="p-2.5 whitespace-nowrap">{String(row[col] ?? '')}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {inspectorTab === 'profile' && datasetProfile && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                    <div className="p-3 rounded-xl bg-graphite-900 border border-graphite-800">
                      <span className="text-graphite-400 block text-[10px]">MISSING CELLS</span>
                      <span className="text-base font-bold text-warm-50">{datasetProfile.summary.missing_cells}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-graphite-900 border border-graphite-800">
                      <span className="text-graphite-400 block text-[10px]">DUPLICATE ROWS</span>
                      <span className="text-base font-bold text-amber-400">{datasetProfile.summary.duplicate_count} ({datasetProfile.summary.duplicate_percentage}%)</span>
                    </div>
                    <div className="p-3 rounded-xl bg-graphite-900 border border-graphite-800">
                      <span className="text-graphite-400 block text-[10px]">QUALITY SCORE</span>
                      <span className="text-base font-bold text-emerald-400">{datasetProfile.summary.quality_score}%</span>
                    </div>
                    <div className="p-3 rounded-xl bg-graphite-900 border border-graphite-800">
                      <span className="text-graphite-400 block text-[10px]">DIMENSIONS</span>
                      <span className="text-base font-bold text-cyan-400">{datasetProfile.summary.row_count} × {datasetProfile.summary.column_count}</span>
                    </div>
                  </div>
                  <div className="overflow-x-auto border border-graphite-800 rounded-xl bg-graphite-900">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-graphite-950 border-b border-graphite-800 font-mono text-[11px] text-graphite-300">
                        <tr>
                          <th className="p-2.5">Column</th>
                          <th className="p-2.5">Semantic</th>
                          <th className="p-2.5">Nulls</th>
                          <th className="p-2.5">Unique</th>
                          <th className="p-2.5">Min / Mean / Median / Max</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-graphite-800/60 font-mono text-[11px]">
                        {datasetProfile.columns.map((c: any) => (
                          <tr key={c.name}>
                            <td className="p-2.5 font-bold text-warm-50">{c.name}</td>
                            <td className="p-2.5 text-emerald-400">{c.semantic_type}</td>
                            <td className="p-2.5">{c.null_count} ({c.null_percentage}%)</td>
                            <td className="p-2.5">{c.unique_count}</td>
                            <td className="p-2.5 text-graphite-300">
                              {c.stats && Object.keys(c.stats).length > 0
                                ? `${c.stats.min} / ${c.stats.mean} / ${c.stats.median} / ${c.stats.max}`
                                : c.top_values?.slice(0, 2).map((t: any) => `${t.value} (${t.count})`).join(', ') || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {inspectorTab === 'schema' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto">
                  {selectedDataset.columns.map((col) => (
                    <div key={col.id} className="p-3 rounded-xl bg-graphite-900 border border-graphite-800 flex items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-warm-50">{col.column_name}</span>
                          <span className="text-[10px] text-graphite-500 font-mono">({col.physical_type})</span>
                        </div>
                        <p className="text-[11px] text-graphite-400 mt-0.5">{col.description}</p>
                      </div>
                      <select
                        value={col.semantic_type}
                        onChange={(e) => handleUpdateColumnSemantic(col.id, e.target.value)}
                        className="px-2.5 py-1 bg-graphite-950 border border-graphite-700 rounded-lg text-xs font-mono text-emerald-400"
                      >
                        {['Date', 'Category', 'Geography', 'Quantity', 'Currency', 'Percentage', 'Identifier', 'Text', 'Boolean', 'Measurement'].map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}

              {inspectorTab === 'cleaning' && (
                <div className="p-4 rounded-xl bg-graphite-900 border border-graphite-800 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-graphite-950 border border-graphite-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cleaningConfig.remove_duplicates}
                        onChange={(e) => setCleaningConfig({ ...cleaningConfig, remove_duplicates: e.target.checked })}
                      />
                      <span>Remove Duplicate Rows</span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-graphite-950 border border-graphite-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cleaningConfig.normalize_currency}
                        onChange={(e) => setCleaningConfig({ ...cleaningConfig, normalize_currency: e.target.checked })}
                      />
                      <span>Normalize Currency Formats</span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-graphite-950 border border-graphite-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cleaningConfig.normalize_dates}
                        onChange={(e) => setCleaningConfig({ ...cleaningConfig, normalize_dates: e.target.checked })}
                      />
                      <span>Standardize Date Formats</span>
                    </label>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={handlePreviewCleaning}
                      disabled={cleanLoading}
                      className="px-4 py-2 rounded-xl bg-graphite-800 hover:bg-graphite-700 text-emerald-400 border border-emerald-500/30 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{cleanLoading ? 'Simulating...' : 'Preview Cleaning Diff'}</span>
                    </button>
                    {cleaningPreview && (
                      <button
                        onClick={handleApplyCleaning}
                        disabled={cleanLoading}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-graphite-950 text-xs font-bold flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Approve & Save Cleaned Copy</span>
                      </button>
                    )}
                  </div>

                  {cleaningPreview && (
                    <div className="p-4 rounded-xl bg-graphite-950 border border-graphite-700 space-y-2 text-xs">
                      <ul className="list-disc list-inside text-graphite-300 space-y-1">
                        {cleaningPreview.actions_taken.map((a: string, i: number) => <li key={i}>{a}</li>)}
                      </ul>
                      <div className="grid grid-cols-3 gap-3 pt-2 border-t border-graphite-800 font-mono">
                        <div>Rows: <strong>{cleaningPreview.metrics_before.row_count} → {cleaningPreview.metrics_after.row_count}</strong></div>
                        <div>Missing: <strong className="text-emerald-400">{cleaningPreview.metrics_before.missing_cells} → {cleaningPreview.metrics_after.missing_cells}</strong></div>
                        <div>Duplicates: <strong className="text-emerald-400">{cleaningPreview.metrics_before.duplicate_rows} → {cleaningPreview.metrics_after.duplicate_rows}</strong></div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="rounded-2xl bg-graphite-950 border border-graphite-800 p-6 space-y-4 max-w-2xl">
          <h3 className="text-sm font-bold text-warm-50">Workspace Isolation & Governance</h3>
          <div className="p-4 rounded-xl bg-graphite-900 border border-graphite-800 text-xs text-graphite-300 space-y-2">
            <div className="flex justify-between"><span className="text-graphite-400">Workspace ID</span><span className="font-mono">{activeWorkspace?.id}</span></div>
            <div className="flex justify-between"><span className="text-graphite-400">Owner User ID</span><span className="font-mono">{activeWorkspace?.user_id}</span></div>
            <div className="flex justify-between"><span className="text-graphite-400">Isolation Policy</span><span className="text-emerald-400 font-semibold">Strict Tenant-Scoped</span></div>
          </div>
          <div className="pt-4 border-t border-graphite-800 flex justify-between items-center">
            <div>
              <h4 className="text-xs font-bold text-red-400">Danger Zone</h4>
              <p className="text-[11px] text-graphite-400">Permanently delete this workspace and all contained datasets.</p>
            </div>
            <button onClick={handleDeleteWorkspace} disabled={actionLoading} className="px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 border border-red-500/30 text-xs font-semibold flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Workspace</span>
            </button>
          </div>
        </div>
      )}

      {isUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-graphite-900 border border-graphite-700 rounded-3xl shadow-2xl p-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-base font-bold text-warm-50 flex items-center gap-2">
                <UploadCloud className="w-5 h-5 text-emerald-400" />
                <span>Upload Dataset</span>
              </h3>
              <button onClick={() => setIsUploadOpen(false)} className="text-graphite-400 hover:text-warm-50 text-xs">✕</button>
            </div>
            <p className="text-xs text-graphite-400 mb-5">Workspace: <strong className="text-emerald-400">{activeWorkspace?.name}</strong></p>

            {uploadError && (
              <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-graphite-700 hover:border-emerald-500/60 rounded-2xl p-8 text-center bg-graphite-950/70 cursor-pointer"
              >
                <input type="file" ref={fileInputRef} onChange={handleFileChange} accept=".csv,.xlsx,.json" className="hidden" />
                <FileSpreadsheet className="w-12 h-12 text-emerald-400/80 mx-auto mb-3" />
                {uploadFile ? (
                  <div>
                    <p className="text-xs font-bold text-emerald-400">{uploadFile.name}</p>
                    <p className="text-[11px] text-graphite-400 font-mono">{(uploadFile.size / 1024).toFixed(1)} KB</p>
                  </div>
                ) : (
                  <div>
                    <p className="text-xs font-bold text-warm-50 mb-1">Click to select CSV, XLSX, or JSON file</p>
                    <p className="text-[11px] text-graphite-500">Max 50MB. Profiling & semantic analysis runs automatically.</p>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-graphite-300 mb-1">Dataset Name</label>
                <input
                  type="text"
                  placeholder="e.g. Penjualan Retail 2024"
                  value={uploadName}
                  onChange={(e) => setUploadName(e.target.value)}
                  className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-xl text-xs text-warm-50 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsUploadOpen(false)} className="px-3 py-2 text-xs text-graphite-400">Cancel</button>
                <button type="submit" disabled={isUploading || !uploadFile} className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-graphite-950 text-xs font-bold disabled:opacity-50">
                  {isUploading ? 'Ingesting & Profiling...' : 'Upload & Analyze'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-graphite-900 border border-graphite-700 rounded-2xl p-6">
            <h3 className="text-base font-bold text-warm-50 mb-4">Edit Workspace</h3>
            <form onSubmit={handleUpdateWorkspace} className="space-y-4">
              <input type="text" required value={nameInput} onChange={(e) => setNameInput(e.target.value)} className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-xs text-warm-50" />
              <textarea rows={3} value={descInput} onChange={(e) => setDescInput(e.target.value)} className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-xs text-warm-50 resize-none" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsEditOpen(false)} className="px-3 py-2 text-xs text-graphite-400">Cancel</button>
                <button type="submit" disabled={actionLoading} className="px-4 py-2 bg-emerald-500 text-graphite-950 text-xs font-semibold rounded-lg">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-graphite-900 border border-graphite-700 rounded-2xl p-6">
            <h3 className="text-base font-bold text-warm-50 mb-4">Create New Workspace</h3>
            <form onSubmit={handleCreateWorkspace} className="space-y-4">
              <input type="text" required placeholder="Workspace Name" value={nameInput} onChange={(e) => setNameInput(e.target.value)} className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-xs text-warm-50" />
              <textarea rows={3} placeholder="Description" value={descInput} onChange={(e) => setDescInput(e.target.value)} className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-xs text-warm-50 resize-none" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsCreateOpen(false)} className="px-3 py-2 text-xs text-graphite-400">Cancel</button>
                <button type="submit" disabled={actionLoading} className="px-4 py-2 bg-emerald-500 text-graphite-950 text-xs font-semibold rounded-lg">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <AppShell title="My Workspace" subtitle="Upload datasets, inspect profiles, edit semantic types, and prepare clean data">
      <Suspense fallback={<div className="p-8 text-xs text-graphite-400">Loading workspace...</div>}>
        <WorkspaceView />
      </Suspense>
    </AppShell>
  );
}
