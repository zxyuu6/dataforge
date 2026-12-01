'use client';

import React, { useState, useEffect } from 'react';
import AppShell from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth-context';
import { api, Dataset } from '@/lib/api';
import { FileText, Download, FileSpreadsheet, Plus } from 'lucide-react';

export default function ReportsPage() {
  const { activeWorkspaceId } = useAuth();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [dashboards, setDashboards] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [datasetId, setDatasetId] = useState('');
  const [dashboardId, setDashboardId] = useState('');
  const [title, setTitle] = useState('');
  const [generating, setGenerating] = useState<'pdf' | 'xlsx' | null>(null);

  const loadAll = async () => {
    if (!activeWorkspaceId) return;
    const [ds, db, reps] = await Promise.all([
      api.getDatasets(activeWorkspaceId),
      api.getDashboards(activeWorkspaceId),
      api.getReports(activeWorkspaceId)
    ]);
    setDatasets(ds);
    setDashboards(db);
    setReports(reps);
    if (ds.length > 0 && !datasetId) setDatasetId(ds[0].id);
  };

  useEffect(() => { loadAll(); }, [activeWorkspaceId]);

  const handleGenerate = async (format: 'pdf' | 'xlsx') => {
    if (!datasetId) {
      alert('Please select a dataset first.');
      return;
    }
    setGenerating(format);
    try {
      const rep = await api.generateReport({
        dataset_id: datasetId,
        dashboard_id: dashboardId || undefined,
        title: title.trim() || undefined,
        format
      });
      await loadAll();
      await api.downloadReportFile(rep.id, `${rep.title.replace(/\s+/g, '_')}.${format}`);
    } catch (err: any) {
      alert(err.message || 'Failed to generate report');
    } finally {
      setGenerating(null);
    }
  };

  return (
    <AppShell title="Automated Reports" subtitle="Generate verifiable PDF dossiers and Excel audit exports">
      <div className="space-y-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-2xl bg-graphite-950 border border-graphite-800 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-warm-50">Executive Report Generator (FR-046 - FR-049)</h2>
              <p className="text-xs text-graphite-400">All numbers and tables are derived strictly from verified DuckDB/Pandas calculations</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-graphite-300 mb-1">Dataset Source</label>
              <select value={datasetId} onChange={(e) => setDatasetId(e.target.value)} className="w-full px-3 py-2 bg-graphite-900 border border-graphite-700 rounded-xl text-warm-50">
                <option value="">-- Select Dataset --</option>
                {datasets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-graphite-300 mb-1">Attach Dashboard KPIs (Optional)</label>
              <select value={dashboardId} onChange={(e) => setDashboardId(e.target.value)} className="w-full px-3 py-2 bg-graphite-900 border border-graphite-700 rounded-xl text-warm-50">
                <option value="">None (Profile Only)</option>
                {dashboards.map((db) => <option key={db.id} value={db.id}>{db.title}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-graphite-300 mb-1">Report Title (Optional)</label>
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Laporan Eksekutif Q4" className="w-full px-3 py-2 bg-graphite-900 border border-graphite-700 rounded-xl text-warm-50" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-graphite-900 border border-graphite-800 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 text-warm-50 font-semibold text-xs mb-1">
                  <FileText className="w-4 h-4 text-red-400" />
                  <span>PDF Analytical Dossier</span>
                </div>
                <p className="text-[11px] text-graphite-400">Quality summary, KPIs, and semantic schema table.</p>
              </div>
              <button
                onClick={() => handleGenerate('pdf')}
                disabled={!datasetId || generating !== null}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-graphite-950 text-xs font-bold disabled:opacity-40"
              >
                {generating === 'pdf' ? 'Generating...' : 'Export PDF'}
              </button>
            </div>

            <div className="p-4 rounded-xl bg-graphite-900 border border-graphite-800 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 text-warm-50 font-semibold text-xs mb-1">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  <span>Excel Workbook (.xlsx)</span>
                </div>
                <p className="text-[11px] text-graphite-400">Multi-sheet executive summary, column stats, and data.</p>
              </div>
              <button
                onClick={() => handleGenerate('xlsx')}
                disabled={!datasetId || generating !== null}
                className="px-4 py-2 rounded-xl bg-graphite-800 hover:bg-graphite-700 border border-emerald-500/40 text-emerald-400 text-xs font-bold disabled:opacity-40"
              >
                {generating === 'xlsx' ? 'Generating...' : 'Export Excel'}
              </button>
            </div>
          </div>
        </div>

        {/* Report Archive */}
        <div className="p-5 rounded-2xl bg-graphite-950 border border-graphite-800">
          <h3 className="text-xs font-bold uppercase tracking-wider text-warm-50 mb-3">Generated Reports Archive</h3>
          {reports.length === 0 ? (
            <p className="text-xs text-graphite-500 py-6 text-center">No reports exported in this workspace yet.</p>
          ) : (
            <div className="space-y-2">
              {reports.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-graphite-900 border border-graphite-800 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-warm-50">{r.title}</p>
                    <p className="text-[10px] text-graphite-400 font-mono">
                      Format: {r.format.toUpperCase()} · {new Date(r.created_at).toLocaleString()}
                    </p>
                  </div>
                  <button
                    onClick={() => api.downloadReportFile(r.id, `${r.title.replace(/\s+/g, '_')}.${r.format}`)}
                    className="px-3 py-1.5 rounded-lg bg-graphite-850 hover:bg-emerald-500 hover:text-graphite-950 border border-graphite-700 text-xs font-semibold text-warm-50 flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
