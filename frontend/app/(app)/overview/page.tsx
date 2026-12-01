'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth-context';
import { api, Workspace, Dataset } from '@/lib/api';
import {
  Database, BarChart3, BotMessageSquare, UploadCloud, Sparkles, ArrowRight,
  FolderGit2, Activity, ShieldCheck, FileText
} from 'lucide-react';

export default function OverviewPage() {
  const { user, activeWorkspaceId } = useAuth();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [dashboards, setDashboards] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const router = useRouter();

  useEffect(() => {
    api.getWorkspaces().then(setWorkspaces).catch(() => {});
    api.getDatasets(activeWorkspaceId || undefined).then(setDatasets).catch(() => {});
    api.getDashboards(activeWorkspaceId || undefined).then(setDashboards).catch(() => {});
    api.getReports(activeWorkspaceId || undefined).then(setReports).catch(() => {});
  }, [activeWorkspaceId]);

  const totalDatasets = workspaces.reduce((acc, ws) => acc + ws.dataset_count, 0);
  const totalDashboards = workspaces.reduce((acc, ws) => acc + ws.dashboard_count, 0);
  const avgQuality = datasets.length > 0
    ? (datasets.reduce((acc, d) => acc + (d.quality_score || 100), 0) / datasets.length).toFixed(1)
    : '100.0';

  return (
    <AppShell title="Executive Overview" subtitle="Real-time multi-workspace telemetry and intelligence pipeline">
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-graphite-950 via-graphite-900 to-graphite-850 border border-graphite-800 p-6 shadow-xl">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-mono uppercase tracking-wider mb-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Data Intelligence Node Active
              </div>
              <h2 className="text-xl md:text-2xl font-bold text-warm-50 tracking-tight">
                Welcome back, {user?.name || 'Analyst'}
              </h2>
              <p className="text-xs text-graphite-400 max-w-xl mt-1 leading-relaxed">
                DATAFORGE AI is active with <span className="text-emerald-400 font-semibold">{workspaces.length} isolated workspace(s)</span>,
                DuckDB OLAP query engine, and verifiable AI analytical modules.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => router.push('/workspace?action=upload')}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-graphite-950 text-xs font-bold flex items-center gap-2 shadow-lg shadow-emerald-500/20"
              >
                <UploadCloud className="w-4 h-4 stroke-[2.5]" />
                <span>Upload Dataset</span>
              </button>
              <button
                onClick={() => router.push('/ai-analyst')}
                className="px-4 py-2 rounded-xl bg-graphite-800 hover:bg-graphite-700 text-warm-50 border border-graphite-700 text-xs font-semibold flex items-center gap-2"
              >
                <BotMessageSquare className="w-4 h-4 text-emerald-400" />
                <span>Ask AI Analyst</span>
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-graphite-950 border border-graphite-800">
            <div className="flex items-center justify-between text-graphite-400 mb-2">
              <span className="text-xs font-medium">Workspaces</span>
              <FolderGit2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-bold font-mono text-warm-50">{workspaces.length}</div>
            <p className="text-[10px] text-graphite-400 mt-1 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-400" /> Strict tenant isolation
            </p>
          </div>
          <div className="p-4 rounded-xl bg-graphite-950 border border-graphite-800">
            <div className="flex items-center justify-between text-graphite-400 mb-2">
              <span className="text-xs font-medium">Ingested Datasets</span>
              <Database className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="text-2xl font-bold font-mono text-warm-50">{totalDatasets}</div>
            <p className="text-[10px] text-graphite-400 mt-1">CSV, XLSX, JSON & Parquet</p>
          </div>
          <div className="p-4 rounded-xl bg-graphite-950 border border-graphite-800">
            <div className="flex items-center justify-between text-graphite-400 mb-2">
              <span className="text-xs font-medium">Active Dashboards</span>
              <BarChart3 className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="text-2xl font-bold font-mono text-warm-50">{totalDashboards}</div>
            <p className="text-[10px] text-graphite-400 mt-1">Context-aware & manual</p>
          </div>
          <div className="p-4 rounded-xl bg-graphite-950 border border-graphite-800">
            <div className="flex items-center justify-between text-graphite-400 mb-2">
              <span className="text-xs font-medium">Data Health Index</span>
              <Activity className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-bold font-mono text-emerald-400">{avgQuality}%</div>
            <p className="text-[10px] text-graphite-400 mt-1">{reports.length} generated reports</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div onClick={() => router.push('/workspace?action=upload')} className="cursor-pointer group p-5 rounded-xl bg-graphite-950 border border-graphite-800 hover:border-emerald-500/40 transition-all">
            <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-3">
              <UploadCloud className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-warm-50 mb-1 flex items-center justify-between">
              <span>Universal Dataset Upload</span>
              <ArrowRight className="w-4 h-4 text-graphite-500 group-hover:text-emerald-400" />
            </h3>
            <p className="text-xs text-graphite-400">Upload CSV, Excel, or JSON with automated profiling and semantic classification.</p>
          </div>

          <div onClick={() => router.push('/dashboards')} className="cursor-pointer group p-5 rounded-xl bg-graphite-950 border border-graphite-800 hover:border-indigo-500/40 transition-all">
            <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400 mb-3">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-warm-50 mb-1 flex items-center justify-between">
              <span>AI Dashboard Builder</span>
              <ArrowRight className="w-4 h-4 text-graphite-500 group-hover:text-indigo-400" />
            </h3>
            <p className="text-xs text-graphite-400">Generate context-aware ECharts dashboards from dataset schemas or Indonesian/English prompts.</p>
          </div>

          <div onClick={() => router.push('/public-insights')} className="cursor-pointer group p-5 rounded-xl bg-graphite-950 border border-graphite-800 hover:border-cyan-500/40 transition-all">
            <div className="w-10 h-10 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 mb-3">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-warm-50 mb-1 flex items-center justify-between">
              <span>Public Insights Catalog</span>
              <ArrowRight className="w-4 h-4 text-graphite-500 group-hover:text-cyan-400" />
            </h3>
            <p className="text-xs text-graphite-400">Explore curated national datasets from BPS and Portal Satu Data Indonesia.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl bg-graphite-950 border border-graphite-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-warm-50 flex items-center gap-2">
                <Database className="w-4 h-4 text-cyan-400" /> Recent Datasets
              </h3>
              <button onClick={() => router.push('/workspace')} className="text-xs text-emerald-400 hover:underline">View All</button>
            </div>
            {datasets.length === 0 ? (
              <p className="text-xs text-graphite-500 py-6 text-center">No datasets in active workspace yet.</p>
            ) : (
              <div className="space-y-2">
                {datasets.slice(0, 4).map((d) => (
                  <div key={d.id} onClick={() => router.push('/workspace')} className="p-3 rounded-lg bg-graphite-900 border border-graphite-800 hover:border-emerald-500/30 cursor-pointer flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-warm-50">{d.name}</p>
                      <p className="text-[10px] text-graphite-400 font-mono">{d.row_count} rows · {d.column_count} cols · {d.format.toUpperCase()}</p>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400">{d.quality_score}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-graphite-950 border border-graphite-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-warm-50 flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-400" /> Recent Dashboards & Reports
              </h3>
              <button onClick={() => router.push('/dashboards')} className="text-xs text-emerald-400 hover:underline">Open Builder</button>
            </div>
            {dashboards.length === 0 && reports.length === 0 ? (
              <p className="text-xs text-graphite-500 py-6 text-center">Generate your first AI dashboard or PDF/Excel report.</p>
            ) : (
              <div className="space-y-2">
                {dashboards.slice(0, 3).map((db) => (
                  <div key={db.id} onClick={() => router.push('/dashboards')} className="p-3 rounded-lg bg-graphite-900 border border-graphite-800 hover:border-indigo-500/30 cursor-pointer flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-warm-50">{db.title}</p>
                      <p className="text-[10px] text-graphite-400 font-mono">{db.widget_count} widgets · {db.visibility}</p>
                    </div>
                    <BarChart3 className="w-4 h-4 text-indigo-400" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
