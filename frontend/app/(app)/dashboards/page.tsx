'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import AppShell from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth-context';
import { api, Dataset, DatasetDetail } from '@/lib/api';
import { EChartBox, buildWidgetOption } from '@/components/charts/EChartRenderer';
import {
  BarChart3, Sparkles, Plus, Trash2, Share2, Filter, FileText, Globe2
} from 'lucide-react';

function DashboardsView() {
  const { activeWorkspaceId } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [dashboards, setDashboards] = useState<any[]>([]);
  const [selectedDash, setSelectedDash] = useState<any>(null);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  const [datasetDetail, setDatasetDetail] = useState<DatasetDetail | null>(null);
  const [instruction, setInstruction] = useState('');
  const [generating, setGenerating] = useState(false);

  // Global Dashboard Filters
  const [filterCol, setFilterCol] = useState('');
  const [filterVal, setFilterVal] = useState('');

  // Add Manual Widget Modal
  const [isAddWidgetOpen, setIsAddWidgetOpen] = useState(false);
  const [wType, setWType] = useState<'kpi' | 'bar' | 'line' | 'pie' | 'donut'>('bar');
  const [wTitle, setWTitle] = useState('');
  const [wMetric, setWMetric] = useState('');
  const [wDim, setWDim] = useState('');
  const [wAgg, setWAgg] = useState('SUM');

  // Publish Modal
  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);
  const [pubTitle, setPubTitle] = useState('');
  const [pubDesc, setPubDesc] = useState('');
  const [pubCatId, setPubCatId] = useState('');
  const [pubVisibility, setPubVisibility] = useState('public');

  const loadData = async () => {
    if (!activeWorkspaceId) return;
    const [dsList, dbList, cats] = await Promise.all([
      api.getDatasets(activeWorkspaceId),
      api.getDashboards(activeWorkspaceId),
      api.getGalleryCategories()
    ]);
    setDatasets(dsList);
    setDashboards(dbList);
    setCategories(cats);
    if (cats.length > 0 && !pubCatId) setPubCatId(cats[0].id);

    const paramDs = searchParams.get('dataset');
    if (paramDs) setSelectedDatasetId(paramDs);
    else if (dsList.length > 0 && !selectedDatasetId) setSelectedDatasetId(dsList[0].id);

    if (dbList.length > 0 && !selectedDash) {
      openDashboard(dbList[0].id);
    }
  };

  useEffect(() => { loadData(); }, [activeWorkspaceId]);

  const openDashboard = async (id: string, fCol?: string, fVal?: string) => {
    const params: Record<string, string> = {};
    if (fCol && fVal) {
      params.filter_col = fCol;
      params.filter_val = fVal;
    }
    const detail = await api.getDashboard(id, Object.keys(params).length ? params : undefined);
    setSelectedDash(detail);
    setPubTitle(detail.title);
    setPubDesc(detail.description || '');
    if (detail.dataset_id) {
      api.getDataset(detail.dataset_id).then(setDatasetDetail).catch(() => {});
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !selectedDatasetId) {
      alert('Please upload and select a dataset first in My Workspace.');
      return;
    }
    setGenerating(true);
    try {
      const generated = await api.generateDashboard({
        workspace_id: activeWorkspaceId,
        dataset_id: selectedDatasetId,
        instruction: instruction.trim() || undefined
      });
      await loadData();
      setSelectedDash(generated);
      setInstruction('');
      if (generated.dataset_id) {
        api.getDataset(generated.dataset_id).then(setDatasetDetail).catch(() => {});
      }
    } catch (err: any) {
      alert(err.message || 'Failed to generate dashboard');
    } finally {
      setGenerating(false);
    }
  };

  const handleAddWidget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDash) return;
    try {
      const updated = await api.addWidget(selectedDash.id, {
        widget_type: wType,
        widget_config: { title: wTitle || `Custom ${wType.toUpperCase()}`, metric: wMetric || null, dimension: wDim || null, aggregation: wAgg },
        position_json: { x: 0, y: 0, w: wType === 'kpi' ? 3 : 6, h: 4 }
      });
      setSelectedDash(updated);
      setIsAddWidgetOpen(false);
      setWTitle('');
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteWidget = async (widgetId: string) => {
    if (!selectedDash) return;
    const updated = await api.deleteWidget(selectedDash.id, widgetId);
    setSelectedDash(updated);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDash) return;
    try {
      const res = await api.publishDashboard({
        dashboard_id: selectedDash.id,
        title: pubTitle,
        description: pubDesc,
        category_id: pubCatId || undefined,
        visibility: pubVisibility
      });
      setIsPublishOpen(false);
      alert(`Dashboard published with visibility: ${res.visibility}`);
      openDashboard(selectedDash.id);
    } catch (err: any) {
      alert(err.message || 'Failed to publish');
    }
  };

  return (
    <div className="space-y-6">
      {/* AI Natural Language Generator Bar */}
      <form onSubmit={handleGenerate} className="p-5 rounded-2xl bg-graphite-950 border border-graphite-800 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-warm-50">Context-Aware AI Dashboard Generator</h2>
          </div>
          <select
            value={selectedDatasetId}
            onChange={(e) => setSelectedDatasetId(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-graphite-900 border border-graphite-700 text-xs text-warm-50"
          >
            <option value="">-- Select Dataset --</option>
            {datasets.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.row_count} rows)</option>)}
          </select>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder='Contoh: "Buat dashboard penjualan berdasarkan wilayah, tren bulanan, dan produk terlaris" (atau kosongkan untuk otomatis)'
            className="flex-1 px-4 py-2.5 bg-graphite-900 border border-graphite-700 rounded-xl text-xs text-warm-50 placeholder:text-graphite-500 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={generating || !selectedDatasetId}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-graphite-950 text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>{generating ? 'Generating...' : 'Generate Dashboard'}</span>
          </button>
        </div>
      </form>

      {/* Saved Dashboards Pills */}
      {dashboards.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {dashboards.map((db) => (
            <button
              key={db.id}
              onClick={() => { setFilterCol(''); setFilterVal(''); openDashboard(db.id); }}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap transition-all ${
                selectedDash?.id === db.id
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-graphite-950 border-graphite-800 text-graphite-300 hover:text-warm-50'
              }`}
            >
              {db.title} ({db.widget_count})
            </button>
          ))}
        </div>
      )}

      {/* Active Dashboard Canvas */}
      {!selectedDash ? (
        <div className="p-12 rounded-2xl bg-graphite-950 border border-graphite-800 text-center">
          <BarChart3 className="w-10 h-10 text-indigo-400 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-warm-50 mb-1">No Active Dashboard Selected</h3>
          <p className="text-xs text-graphite-400">Select a dataset above and click Generate Dashboard to build interactive ECharts insights.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-graphite-950 border border-graphite-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-warm-50">{selectedDash.title}</h3>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-graphite-800 text-emerald-400">{selectedDash.visibility}</span>
              </div>
              <p className="text-xs text-graphite-400 mt-0.5">{selectedDash.description}</p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {selectedDash.available_filters?.categories?.length > 0 && (
                <div className="flex items-center gap-1.5 bg-graphite-900 border border-graphite-700 rounded-lg px-2 py-1">
                  <Filter className="w-3.5 h-3.5 text-emerald-400" />
                  <select
                    value={filterCol}
                    onChange={(e) => { setFilterCol(e.target.value); setFilterVal(''); }}
                    className="bg-transparent text-xs text-warm-50 focus:outline-none"
                  >
                    <option value="" className="bg-graphite-900">Filter Column...</option>
                    {selectedDash.available_filters.categories.map((c: any) => (
                      <option key={c.column} value={c.column} className="bg-graphite-900">{c.column}</option>
                    ))}
                  </select>
                  {filterCol && (
                    <select
                      value={filterVal}
                      onChange={(e) => {
                        setFilterVal(e.target.value);
                        openDashboard(selectedDash.id, filterCol, e.target.value);
                      }}
                      className="bg-transparent text-xs text-emerald-400 focus:outline-none"
                    >
                      <option value="" className="bg-graphite-900">All Values</option>
                      {selectedDash.available_filters.categories
                        .find((c: any) => c.column === filterCol)?.values
                        .map((v: string) => <option key={v} value={v} className="bg-graphite-900">{v}</option>)}
                    </select>
                  )}
                </div>
              )}

              <button
                onClick={() => setIsAddWidgetOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-graphite-850 hover:bg-graphite-800 border border-graphite-700 text-xs font-semibold text-warm-50 flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-400" />
                <span>Add Widget</span>
              </button>
              <button
                onClick={() => setIsPublishOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-300 flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Publish</span>
              </button>
              <button
                onClick={() => router.push('/reports')}
                className="px-3 py-1.5 rounded-lg bg-graphite-850 hover:bg-graphite-800 border border-graphite-700 text-xs font-semibold text-warm-50 flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5 text-cyan-400" />
                <span>Export Report</span>
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {selectedDash.widgets.filter((w: any) => w.widget_type === 'kpi').map((w: any) => (
              <div key={w.id} className="p-4 rounded-xl bg-graphite-950 border border-graphite-800 relative group">
                <button
                  onClick={() => handleDeleteWidget(w.id)}
                  className="opacity-0 group-hover:opacity-100 absolute top-2 right-2 text-graphite-500 hover:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <p className="text-[11px] font-medium text-graphite-400 truncate pr-4">{w.widget_config.title}</p>
                <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">
                  {typeof w.data?.value === 'number' ? w.data.value.toLocaleString('id-ID') : (w.data?.value ?? '-')}
                </div>
                <p className="text-[10px] text-graphite-500 mt-1 truncate">{w.widget_config.rationale}</p>
              </div>
            ))}
          </div>

          {/* Interactive ECharts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {selectedDash.widgets
              .filter((w: any) => ['line', 'bar', 'pie', 'donut'].includes(w.widget_type))
              .map((w: any) => (
                <div key={w.id} className="p-5 rounded-2xl bg-graphite-950 border border-graphite-800">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h4 className="text-xs font-bold text-warm-50">{w.widget_config.title}</h4>
                      <p className="text-[10px] text-graphite-400">{w.widget_config.rationale}</p>
                    </div>
                    <button onClick={() => handleDeleteWidget(w.id)} className="text-graphite-500 hover:text-red-400">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <EChartBox option={buildWidgetOption(w.widget_type, w.data)} height={270} />
                </div>
              ))}
          </div>

          {/* Table Widgets */}
          {selectedDash.widgets.filter((w: any) => w.widget_type === 'table').map((w: any) => (
            <div key={w.id} className="p-5 rounded-2xl bg-graphite-950 border border-graphite-800">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold text-warm-50">{w.widget_config.title}</h4>
                <button onClick={() => handleDeleteWidget(w.id)} className="text-graphite-500 hover:text-red-400">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="overflow-x-auto max-h-72 border border-graphite-800 rounded-xl bg-graphite-900">
                <table className="w-full text-left text-xs">
                  <thead className="bg-graphite-950 border-b border-graphite-800 text-graphite-300 font-mono text-[11px]">
                    <tr>{(w.data?.columns || []).map((c: string) => <th key={c} className="p-2.5 whitespace-nowrap">{c}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-graphite-800/60 font-mono text-[11px]">
                    {(w.data?.rows || []).map((r: any, idx: number) => (
                      <tr key={idx}>{(w.data?.columns || []).map((c: string) => <td key={c} className="p-2.5 whitespace-nowrap">{String(r[c] ?? '')}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Manual Widget Modal */}
      {isAddWidgetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-graphite-900 border border-graphite-700 rounded-2xl p-6">
            <h3 className="text-base font-bold text-warm-50 mb-4">Add Manual Widget (FR-027)</h3>
            <form onSubmit={handleAddWidget} className="space-y-3 text-xs">
              <div>
                <label className="text-graphite-300 block mb-1">Chart Type</label>
                <select value={wType} onChange={(e) => setWType(e.target.value as any)} className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-warm-50">
                  <option value="kpi">KPI Card</option>
                  <option value="bar">Bar Chart</option>
                  <option value="line">Line Chart</option>
                  <option value="pie">Pie Chart</option>
                  <option value="donut">Donut Chart</option>
                </select>
              </div>
              <div>
                <label className="text-graphite-300 block mb-1">Widget Title</label>
                <input type="text" required value={wTitle} onChange={(e) => setWTitle(e.target.value)} placeholder="e.g. Revenue per Category" className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-warm-50" />
              </div>
              <div>
                <label className="text-graphite-300 block mb-1">Metric Column (Numeric)</label>
                <select value={wMetric} onChange={(e) => setWMetric(e.target.value)} className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-warm-50">
                  <option value="">Row Count (*)</option>
                  {datasetDetail?.columns.map((c) => <option key={c.id} value={c.column_name}>{c.column_name} ({c.semantic_type})</option>)}
                </select>
              </div>
              {wType !== 'kpi' && (
                <div>
                  <label className="text-graphite-300 block mb-1">Dimension Column</label>
                  <select required value={wDim} onChange={(e) => setWDim(e.target.value)} className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-warm-50">
                    <option value="">-- Select Dimension --</option>
                    {datasetDetail?.columns.map((c) => <option key={c.id} value={c.column_name}>{c.column_name} ({c.semantic_type})</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="text-graphite-300 block mb-1">Aggregation</label>
                <select value={wAgg} onChange={(e) => setWAgg(e.target.value)} className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-warm-50">
                  <option value="SUM">SUM</option>
                  <option value="AVG">AVG</option>
                  <option value="COUNT">COUNT</option>
                  <option value="MAX">MAX</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsAddWidgetOpen(false)} className="px-3 py-2 text-graphite-400">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-emerald-500 text-graphite-950 font-bold rounded-lg">Add to Dashboard</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Publish to Community Gallery Modal */}
      {isPublishOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-graphite-900 border border-graphite-700 rounded-2xl p-6">
            <h3 className="text-base font-bold text-warm-50 mb-1 flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-emerald-400" />
              <span>Publish to Community Gallery</span>
            </h3>
            <p className="text-[11px] text-graphite-400 mb-4">Raw dataset files are NEVER shared; only aggregated visualizations and layout structure are published.</p>
            <form onSubmit={handlePublish} className="space-y-3 text-xs">
              <input type="text" required value={pubTitle} onChange={(e) => setPubTitle(e.target.value)} placeholder="Public Title" className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-warm-50" />
              <textarea rows={3} value={pubDesc} onChange={(e) => setPubDesc(e.target.value)} placeholder="Describe analytical insights..." className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-warm-50 resize-none" />
              <select value={pubCatId} onChange={(e) => setPubCatId(e.target.value)} className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-warm-50">
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={pubVisibility} onChange={(e) => setPubVisibility(e.target.value)} className="w-full px-3 py-2 bg-graphite-950 border border-graphite-700 rounded-lg text-warm-50">
                <option value="public">Public (Visible in Gallery)</option>
                <option value="unlisted">Unlisted (Link Only)</option>
                <option value="private">Private</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsPublishOpen(false)} className="px-3 py-2 text-graphite-400">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-emerald-500 text-graphite-950 font-bold rounded-lg">Confirm Publish</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function DashboardsPage() {
  return (
    <AppShell title="Dashboard Builder" subtitle="Context-aware automated BI & manual ECharts composer">
      <Suspense fallback={<div className="p-8 text-xs text-graphite-400">Loading dashboards...</div>}>
        <DashboardsView />
      </Suspense>
    </AppShell>
  );
}
