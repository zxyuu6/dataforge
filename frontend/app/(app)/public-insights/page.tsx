'use client';

import React, { useState, useEffect } from 'react';
import AppShell from '@/components/layout/AppShell';
import { api } from '@/lib/api';
import { EChartBox, buildWidgetOption } from '@/components/charts/EChartRenderer';
import { Search, ExternalLink, X, Globe2, ShieldCheck } from 'lucide-react';

export default function PublicInsightsPage() {
  const [datasets, setDatasets] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [selectedDetail, setSelectedDetail] = useState<any>(null);
  const [visualizations, setVisualizations] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadCatalog = async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (search.trim()) params.search = search.trim();
      if (category) params.category = category;
      const list = await api.getPublicDatasets(params);
      setDatasets(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadCatalog(); }, [category]);

  const handleOpenDetail = async (id: string) => {
    try {
      const [detail, viz] = await Promise.all([
        api.getPublicDatasetDetail(id),
        api.getPublicDatasetVisualizations(id)
      ]);
      setSelectedDetail(detail);
      setVisualizations(viz);
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <AppShell title="Public Insights" subtitle="Explore curated Indonesian open data from BPS and Portal Satu Data Indonesia">
      <div className="space-y-6">
        <div className="p-5 rounded-2xl bg-graphite-950 border border-graphite-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <form onSubmit={(e) => { e.preventDefault(); loadCatalog(); }} className="relative flex-1 max-w-md flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-graphite-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search public datasets (inflasi, stunting, pendidikan)..."
                className="w-full pl-10 pr-4 py-2 bg-graphite-900 border border-graphite-700 rounded-xl text-xs text-warm-50 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-500 text-graphite-950 text-xs font-bold">Search</button>
          </form>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-xl bg-graphite-900 border border-graphite-700 text-xs text-warm-50"
          >
            <option value="">All Categories</option>
            <option value="Ekonomi">Ekonomi</option>
            <option value="Kesehatan agregat">Kesehatan agregat</option>
            <option value="Pendidikan">Pendidikan</option>
            <option value="Komoditas">Komoditas</option>
          </select>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-graphite-400 font-mono">Loading curated public datasets...</div>
        ) : datasets.length === 0 ? (
          <div className="p-10 text-center text-xs text-graphite-500 bg-graphite-950 border border-graphite-800 rounded-2xl">
            No matching public datasets found.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {datasets.map((ds) => (
              <div key={ds.id} className="p-5 rounded-2xl bg-graphite-950 border border-graphite-800 hover:border-emerald-500/30 flex flex-col justify-between transition-all">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-mono font-semibold border border-emerald-500/20">
                      {ds.category}
                    </span>
                    <span className="text-[10px] text-graphite-400 font-mono">{ds.row_count.toLocaleString()} rows</span>
                  </div>
                  <h3 className="text-sm font-bold text-warm-50 mb-2">{ds.name}</h3>
                  <p className="text-xs text-graphite-400 line-clamp-3 mb-4 leading-relaxed">{ds.description}</p>
                </div>

                <div className="border-t border-graphite-800/80 pt-3 text-[11px] space-y-1.5 text-graphite-400">
                  <div className="flex justify-between"><span>Source:</span><span className="text-warm-50 font-medium">{ds.source?.name}</span></div>
                  <div className="flex justify-between"><span>Region / Period:</span><span className="font-mono text-[10px]">{ds.region} · {ds.period}</span></div>
                  <div className="flex justify-between"><span>License:</span><span className="font-mono text-[10px]">{ds.source?.license_name}</span></div>
                  <div className="pt-2">
                    <button
                      onClick={() => handleOpenDetail(ds.id)}
                      className="w-full py-2 rounded-xl bg-graphite-900 hover:bg-emerald-500 hover:text-graphite-950 border border-graphite-700 text-xs font-semibold text-warm-50 flex items-center justify-center gap-1.5 transition-all"
                    >
                      <span>Explore Interactive Insights</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Interactive Public Dataset Explorer */}
        {selectedDetail && visualizations && (
          <div className="rounded-2xl bg-graphite-950 border border-emerald-500/30 p-6 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-graphite-800 pb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Globe2 className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-base font-bold text-warm-50">{selectedDetail.name}</h3>
                </div>
                <p className="text-xs text-graphite-400">{selectedDetail.description}</p>
                <div className="flex flex-wrap gap-3 mt-2 text-[11px] font-mono text-graphite-300">
                  <span>Source: <a href={selectedDetail.source?.source_url} target="_blank" rel="noreferrer" className="text-emerald-400 underline">{selectedDetail.source?.name}</a></span>
                  <span>License: {selectedDetail.source?.license_name}</span>
                  <span>Frequency: {selectedDetail.update_frequency}</span>
                </div>
              </div>
              <button onClick={() => { setSelectedDetail(null); setVisualizations(null); }} className="p-1.5 text-graphite-400 hover:text-warm-50">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {visualizations.widgets
                .filter((w: any) => ['line', 'bar', 'pie', 'donut'].includes(w.widget_type))
                .map((w: any) => (
                  <div key={w.id} className="p-4 rounded-xl bg-graphite-900 border border-graphite-800">
                    <h4 className="text-xs font-bold text-warm-50 mb-2">{w.widget_config.title}</h4>
                    <EChartBox option={buildWidgetOption(w.widget_type, w.data)} height={250} />
                  </div>
                ))}
            </div>

            <div className="overflow-x-auto max-h-64 border border-graphite-800 rounded-xl bg-graphite-900">
              <table className="w-full text-left text-xs">
                <thead className="bg-graphite-950 border-b border-graphite-800 font-mono text-[11px] text-graphite-300">
                  <tr>{selectedDetail.preview.columns.map((c: string) => <th key={c} className="p-2.5">{c}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-graphite-800/60 font-mono text-[11px]">
                  {selectedDetail.preview.rows.map((r: any, i: number) => (
                    <tr key={i}>{selectedDetail.preview.columns.map((c: string) => <td key={c} className="p-2.5 whitespace-nowrap">{String(r[c] ?? '')}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
