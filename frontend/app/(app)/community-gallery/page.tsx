'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { EChartBox, buildWidgetOption } from '@/components/charts/EChartRenderer';
import { Search, Eye, Copy, UserCheck, X, ShieldCheck, Globe2 } from 'lucide-react';

export default function CommunityGalleryPage() {
  const { activeWorkspaceId, user } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [catId, setCatId] = useState('');
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadGallery = async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (search.trim()) params.search = search.trim();
      if (catId) params.category_id = catId;
      const [list, cats] = await Promise.all([api.getGallery(params), api.getGalleryCategories()]);
      setItems(list);
      setCategories(cats);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadGallery(); }, [catId]);

  const handlePreview = async (pubId: string) => {
    try {
      const detail = await api.getGalleryDetail(pubId);
      setPreviewItem(detail);
      loadGallery();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDuplicate = async (pubId: string) => {
    if (!activeWorkspaceId) {
      alert('Please select or create a workspace first.');
      return;
    }
    try {
      const res = await api.duplicateGalleryLayout(pubId, { target_workspace_id: activeWorkspaceId });
      alert(res.message);
      router.push('/dashboards');
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleUnpublish = async (pubId: string) => {
    if (!confirm('Withdraw this dashboard from the public gallery?')) return;
    try {
      await api.unpublishDashboard(pubId);
      setPreviewItem(null);
      loadGallery();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <AppShell title="Community Gallery" subtitle="Discover, preview, and duplicate community dashboard blueprints safely">
      <div className="space-y-6">
        <div className="p-5 rounded-2xl bg-graphite-950 border border-graphite-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <form onSubmit={(e) => { e.preventDefault(); loadGallery(); }} className="relative flex-1 max-w-md flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-graphite-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search community dashboards..."
                className="w-full pl-10 pr-4 py-2 bg-graphite-900 border border-graphite-700 rounded-xl text-xs text-warm-50 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-500 text-graphite-950 text-xs font-bold">Search</button>
          </form>

          <select
            value={catId}
            onChange={(e) => setCatId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-graphite-900 border border-graphite-700 text-xs text-warm-50"
          >
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>

        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 flex-shrink-0" />
          <span>Privacy Guarantee: Duplicating a dashboard copies ONLY its layout and chart blueprint. Creator raw datasets are never exposed or copied.</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-graphite-400 font-mono">Loading gallery...</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center bg-graphite-950 border border-graphite-800 rounded-2xl space-y-2">
            <Globe2 className="w-8 h-8 text-graphite-500 mx-auto" />
            <h3 className="text-sm font-bold text-warm-50">Community Gallery is Waiting for Publications</h3>
            <p className="text-xs text-graphite-400 max-w-md mx-auto">
              Create a dashboard in Dashboard Builder from your uploaded dataset and click "Publish" to showcase it here!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((item) => (
              <div key={item.id} className="p-5 rounded-2xl bg-graphite-950 border border-graphite-800 hover:border-emerald-500/30 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 font-mono border border-cyan-500/20">
                      {item.category}
                    </span>
                    <span className="flex items-center gap-1 text-[10px] text-graphite-400 font-mono">
                      <Eye className="w-3.5 h-3.5" /> {item.view_count}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-warm-50 mb-2">{item.title}</h3>
                  <p className="text-xs text-graphite-400 line-clamp-3 mb-4">{item.description}</p>
                </div>

                <div className="border-t border-graphite-800/80 pt-3 text-[11px] space-y-2 text-graphite-400">
                  <div className="flex justify-between">
                    <span className="flex items-center gap-1.5"><UserCheck className="w-3.5 h-3.5 text-emerald-400" /> {item.creator}</span>
                    <span className="font-mono text-[10px]">{item.widget_count} widgets</span>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => handlePreview(item.id)}
                      className="flex-1 py-2 rounded-xl bg-graphite-900 hover:bg-graphite-800 border border-graphite-700 text-xs font-semibold text-warm-50"
                    >
                      Preview
                    </button>
                    <button
                      onClick={() => handleDuplicate(item.id)}
                      className="flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-xs font-bold text-graphite-950 flex items-center justify-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicate</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {previewItem && (
          <div className="rounded-2xl bg-graphite-950 border border-emerald-500/30 p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-graphite-800 pb-4">
              <div>
                <h3 className="text-base font-bold text-warm-50">{previewItem.title}</h3>
                <p className="text-xs text-graphite-400">By {previewItem.creator} · Source: {previewItem.source_dataset_name} · Views: {previewItem.view_count}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDuplicate(previewItem.id)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 text-graphite-950 text-xs font-bold flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" /> Duplicate Layout
                </button>
                {(user?.role === 'admin' || items.find((i) => i.id === previewItem.id)?.publisher_id === user?.id) && (
                  <button
                    onClick={() => handleUnpublish(previewItem.id)}
                    className="px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 border border-red-500/30 text-xs font-semibold"
                  >
                    Unpublish
                  </button>
                )}
                <button onClick={() => setPreviewItem(null)} className="p-1.5 text-graphite-400 hover:text-warm-50"><X className="w-4 h-4" /></button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {previewItem.widgets
                .filter((w: any) => ['line', 'bar', 'pie', 'donut'].includes(w.widget_type))
                .map((w: any) => (
                  <div key={w.id} className="p-4 rounded-xl bg-graphite-900 border border-graphite-800">
                    <h4 className="text-xs font-bold text-warm-50 mb-2">{w.widget_config.title}</h4>
                    <EChartBox option={buildWidgetOption(w.widget_type, w.data)} height={240} />
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
