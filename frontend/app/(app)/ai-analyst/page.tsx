'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import AppShell from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth-context';
import { api, Dataset } from '@/lib/api';
import { BotMessageSquare, Send, Database, Code2, ShieldCheck, AlertTriangle } from 'lucide-react';

function AiAnalystView() {
  const { activeWorkspaceId } = useAuth();
  const searchParams = useSearchParams();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState('');
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<any[]>([]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!activeWorkspaceId) return;
    api.getDatasets(activeWorkspaceId).then((list) => {
      setDatasets(list);
      const paramDs = searchParams.get('dataset');
      if (paramDs) setSelectedDatasetId(paramDs);
      else if (list.length > 0 && !selectedDatasetId) setSelectedDatasetId(list[0].id);
    });
  }, [activeWorkspaceId]);

  const handleAsk = async (qText?: string) => {
    const query = (qText ?? question).trim();
    if (!query || !selectedDatasetId) return;

    setMessages((prev) => [...prev, { role: 'user', content: query }]);
    if (!qText) setQuestion('');
    setLoading(true);
    try {
      const res = await api.askAiAnalyst({
        dataset_id: selectedDatasetId,
        question: query,
        conversation_id: conversationId
      });
      setConversationId(res.conversation_id);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.answer,
          sufficient_data: res.sufficient_data,
          traceability: res.traceability,
          data: res.data
        }
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Error: ${err.message}`, sufficient_data: false }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Dataset Selector Bar */}
      <div className="p-4 rounded-2xl bg-graphite-950 border border-graphite-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <BotMessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-warm-50">Verifiable AI Data Analyst</h2>
            <p className="text-[11px] text-graphite-400">Read-only DuckDB SQL execution with full evidence traceability</p>
          </div>
        </div>
        <select
          value={selectedDatasetId}
          onChange={(e) => {
            setSelectedDatasetId(e.target.value);
            setConversationId(undefined);
            setMessages([]);
          }}
          className="px-3 py-2 rounded-xl bg-graphite-900 border border-graphite-700 text-xs text-warm-50"
        >
          <option value="">-- Select Active Dataset --</option>
          {datasets.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.row_count} rows)</option>)}
        </select>
      </div>

      {/* Chat Thread */}
      <div className="rounded-2xl bg-graphite-950 border border-graphite-800 p-5 min-h-[420px] flex flex-col justify-between space-y-4">
        <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1">
          {messages.length === 0 && (
            <div className="py-10 text-center space-y-4">
              <p className="text-xs text-graphite-400 max-w-md mx-auto">
                Ajukan pertanyaan bisnis atau statistik dalam bahasa alami. Jawaban dihitung langsung dari data aktual menggunakan query DuckDB read-only.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-xl mx-auto text-left text-xs">
                {[
                  'Berapa total nilai dan rata-rata pada metrik utama?',
                  'Kategori atau wilayah mana yang nilainya tertinggi?',
                  'Bagaimana tren perkembangan data dari waktu ke waktu?',
                  'Berapa gaji karyawan di perusahaan ini?'
                ].map((prompt) => (
                  <button
                    key={prompt}
                    disabled={!selectedDatasetId}
                    onClick={() => handleAsk(prompt)}
                    className="p-3 rounded-xl bg-graphite-900 hover:bg-graphite-850 border border-graphite-800 text-graphite-300 hover:text-emerald-400 text-left transition-colors disabled:opacity-40"
                  >
                    "{prompt}"
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[90%] rounded-2xl p-4 text-xs space-y-3 ${
                  m.role === 'user'
                    ? 'bg-emerald-500/15 border border-emerald-500/30 text-warm-50'
                    : 'bg-graphite-900 border border-graphite-800 text-graphite-200'
                }`}
              >
                {m.role === 'assistant' && m.sufficient_data === false && (
                  <div className="flex items-center gap-1.5 text-amber-400 font-semibold text-[11px]">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Insufficient Data / Schema Boundary</span>
                  </div>
                )}
                <p className="leading-relaxed whitespace-pre-wrap">{m.content}</p>

                {m.traceability && (
                  <div className="pt-3 border-t border-graphite-800 space-y-2">
                    <div className="flex flex-wrap gap-2 text-[10px] font-mono text-graphite-400">
                      <span className="px-2 py-0.5 rounded bg-graphite-950 border border-graphite-800 flex items-center gap-1">
                        <Database className="w-3 h-3 text-emerald-400" /> {m.traceability.dataset}
                      </span>
                      {m.traceability.columns_used?.length > 0 && (
                        <span className="px-2 py-0.5 rounded bg-graphite-950 border border-graphite-800">
                          Kolom: {m.traceability.columns_used.join(', ')}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-graphite-950 border border-graphite-800">
                        Periode: {m.traceability.period}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-graphite-950 border border-graphite-800 text-emerald-400">
                        {m.traceability.execution_time_ms} ms
                      </span>
                    </div>
                    {m.traceability.sql_query && (
                      <div className="p-2.5 rounded-lg bg-graphite-950 border border-graphite-800 font-mono text-[10px] text-cyan-300 overflow-x-auto flex items-start gap-2">
                        <Code2 className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-emerald-400" />
                        <span>{m.traceability.sql_query}</span>
                      </div>
                    )}
                  </div>
                )}

                {m.data && m.data.length > 0 && (
                  <div className="overflow-x-auto max-h-48 border border-graphite-800 rounded-lg bg-graphite-950">
                    <table className="w-full text-left font-mono text-[10px]">
                      <thead className="bg-graphite-900 border-b border-graphite-800 text-graphite-300">
                        <tr>{Object.keys(m.data[0]).map((k) => <th key={k} className="p-2">{k}</th>)}</tr>
                      </thead>
                      <tbody className="divide-y divide-graphite-800/60">
                        {m.data.slice(0, 10).map((row: any, rIdx: number) => (
                          <tr key={rIdx}>
                            {Object.keys(m.data[0]).map((k) => <td key={k} className="p-2">{String(row[k] ?? '')}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && <div className="text-xs font-mono text-emerald-400 animate-pulse">Executing validated DuckDB query...</div>}
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); handleAsk(); }}
          className="relative pt-2 border-t border-graphite-800"
        >
          <input
            type="text"
            value={question}
            disabled={!selectedDatasetId || loading}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={selectedDatasetId ? 'Tanyakan analisis data Anda (Bahasa Indonesia / English)...' : 'Select or upload a dataset first...'}
            className="w-full pl-4 pr-24 py-3 bg-graphite-900 border border-graphite-700 rounded-xl text-xs text-warm-50 focus:outline-none focus:border-emerald-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!selectedDatasetId || !question.trim() || loading}
            className="absolute right-2 bottom-1.5 px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-graphite-950 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export default function AiAnalystPage() {
  return (
    <AppShell title="AI Data Analyst" subtitle="Verifiable natural-language query interface powered by DuckDB">
      <Suspense fallback={<div className="p-8 text-xs text-graphite-400">Loading AI Analyst...</div>}>
        <AiAnalystView />
      </Suspense>
    </AppShell>
  );
}
