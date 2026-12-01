'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import AppShell from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth-context';
import { api, Dataset, DatasetDetail } from '@/lib/api';
import { EChartBox } from '@/components/charts/EChartRenderer';
import { TrendingUp, AlertTriangle, Play, Info } from 'lucide-react';
import type * as echarts from 'echarts';

function AnalyticsView() {
  const { activeWorkspaceId } = useAuth();
  const searchParams = useSearchParams();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState('');
  const [datasetDetail, setDatasetDetail] = useState<DatasetDetail | null>(null);

  // Forecasting state
  const [dateCol, setDateCol] = useState('');
  const [targetCol, setTargetCol] = useState('');
  const [fcMethod, setFcMethod] = useState('exponential_smoothing');
  const [horizon, setHorizon] = useState(7);
  const [fcResult, setFcResult] = useState<any>(null);
  const [fcError, setFcError] = useState<string | null>(null);
  const [fcLoading, setFcLoading] = useState(false);

  // Anomaly state
  const [anomTargetCol, setAnomTargetCol] = useState('');
  const [anomMethod, setAnomMethod] = useState('iqr');
  const [anomResult, setAnomResult] = useState<any>(null);
  const [anomLoading, setAnomLoading] = useState(false);

  useEffect(() => {
    if (!activeWorkspaceId) return;
    api.getDatasets(activeWorkspaceId).then((list) => {
      setDatasets(list);
      const paramDs = searchParams.get('dataset');
      if (paramDs) setSelectedDatasetId(paramDs);
      else if (list.length > 0 && !selectedDatasetId) setSelectedDatasetId(list[0].id);
    });
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (!selectedDatasetId) return;
    api.getDataset(selectedDatasetId).then((detail) => {
      setDatasetDetail(detail);
      const dCol = detail.columns.find((c) => c.semantic_type === 'Date');
      const nCol = detail.columns.find((c) => ['Currency', 'Quantity', 'Measurement', 'Percentage'].includes(c.semantic_type));
      if (dCol) setDateCol(dCol.column_name);
      if (nCol) {
        setTargetCol(nCol.column_name);
        setAnomTargetCol(nCol.column_name);
      }
      setFcResult(null);
      setAnomResult(null);
      setFcError(null);
    });
  }, [selectedDatasetId]);

  const handleRunForecast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDatasetId || !dateCol || !targetCol) return;
    setFcLoading(true);
    setFcError(null);
    try {
      const res = await api.runForecast({
        dataset_id: selectedDatasetId,
        date_column: dateCol,
        target_column: targetCol,
        method: fcMethod,
        horizon
      });
      setFcResult(res);
    } catch (err: any) {
      setFcError(err.message);
    } finally {
      setFcLoading(false);
    }
  };

  const handleRunAnomaly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDatasetId || !anomTargetCol) return;
    setAnomLoading(true);
    try {
      const res = await api.runAnomalyDetection({
        dataset_id: selectedDatasetId,
        target_column: anomTargetCol,
        method: anomMethod
      });
      setAnomResult(res);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setAnomLoading(false);
    }
  };

  const buildForecastOption = (): echarts.EChartsOption => {
    if (!fcResult) return {};
    const histDates = fcResult.historical.map((h: any) => h.date);
    const fcDates = fcResult.forecast.map((f: any) => f.date);
    const allDates = [...histDates, ...fcDates];
    const histSeries = [...fcResult.historical.map((h: any) => h.actual), ...fcDates.map(() => null)];
    const lastHist = fcResult.historical[fcResult.historical.length - 1]?.actual ?? null;
    const fcSeries = [...histDates.slice(0, -1).map(() => null), lastHist, ...fcResult.forecast.map((f: any) => f.forecast)];
    const upperSeries = [...histDates.slice(0, -1).map(() => null), lastHist, ...fcResult.forecast.map((f: any) => f.upper)];
    const lowerSeries = [...histDates.slice(0, -1).map(() => null), lastHist, ...fcResult.forecast.map((f: any) => f.lower)];

    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', backgroundColor: '#0F1626', borderColor: '#1E2B45', textStyle: { color: '#F8FAFC', fontSize: 11 } },
      legend: { data: ['Historical', 'Forecast', 'Upper CI', 'Lower CI'], textStyle: { color: '#CBD5E1', fontSize: 10 }, bottom: 0 },
      grid: { left: 55, right: 20, top: 20, bottom: 45 },
      xAxis: { type: 'category', data: allDates, axisLabel: { color: '#94A3B8', fontSize: 10 } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: '#1E2B45', type: 'dashed' } }, axisLabel: { color: '#94A3B8', fontSize: 10 } },
      series: [
        { name: 'Historical', type: 'line', data: histSeries, lineStyle: { color: '#06B6D4', width: 2.5 }, itemStyle: { color: '#06B6D4' } },
        { name: 'Forecast', type: 'line', data: fcSeries, lineStyle: { color: '#10B981', width: 2.5, type: 'dashed' }, itemStyle: { color: '#10B981' } },
        { name: 'Upper CI', type: 'line', data: upperSeries, lineStyle: { color: 'rgba(16,185,129,0.3)', width: 1 }, symbol: 'none' },
        { name: 'Lower CI', type: 'line', data: lowerSeries, lineStyle: { color: 'rgba(16,185,129,0.3)', width: 1 }, symbol: 'none' }
      ]
    };
  };

  const buildAnomalyOption = (): echarts.EChartsOption => {
    if (!anomResult) return {};
    const points = anomResult.series || [];
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', backgroundColor: '#0F1626', borderColor: '#1E2B45', textStyle: { color: '#F8FAFC', fontSize: 11 } },
      grid: { left: 55, right: 20, top: 20, bottom: 35 },
      xAxis: { type: 'category', data: points.map((p: any) => `#${p.index}`), axisLabel: { color: '#94A3B8', fontSize: 10 } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: '#1E2B45', type: 'dashed' } }, axisLabel: { color: '#94A3B8', fontSize: 10 } },
      series: [{
        type: 'line',
        data: points.map((p: any) => ({
          value: p.value,
          symbolSize: p.is_anomaly ? 11 : 4,
          itemStyle: { color: p.is_anomaly ? '#EF4444' : '#10B981' }
        })),
        lineStyle: { color: '#334155', width: 1.5 }
      }]
    };
  };

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-2xl bg-graphite-950 border border-graphite-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-warm-50">Predictive Analytics & Anomaly Studio</h2>
          <p className="text-xs text-graphite-400">Run forecasting models and statistical outlier detectors on workspace datasets</p>
        </div>
        <select
          value={selectedDatasetId}
          onChange={(e) => setSelectedDatasetId(e.target.value)}
          className="px-3 py-2 rounded-xl bg-graphite-900 border border-graphite-700 text-xs text-warm-50"
        >
          <option value="">-- Select Dataset --</option>
          {datasets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>

      {/* Forecasting Section */}
      <div className="p-6 rounded-2xl bg-graphite-950 border border-graphite-800 space-y-5">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-emerald-400" />
          <h3 className="text-sm font-bold text-warm-50">Time-Series Forecasting (FR-041 - FR-043)</h3>
        </div>

        <form onSubmit={handleRunForecast} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <select value={dateCol} onChange={(e) => setDateCol(e.target.value)} className="px-3 py-2 bg-graphite-900 border border-graphite-700 rounded-xl text-warm-50">
            <option value="">Date Column...</option>
            {datasetDetail?.columns.map((c) => <option key={c.id} value={c.column_name}>{c.column_name} ({c.semantic_type})</option>)}
          </select>
          <select value={targetCol} onChange={(e) => setTargetCol(e.target.value)} className="px-3 py-2 bg-graphite-900 border border-graphite-700 rounded-xl text-warm-50">
            <option value="">Target Metric...</option>
            {datasetDetail?.columns.map((c) => <option key={c.id} value={c.column_name}>{c.column_name} ({c.semantic_type})</option>)}
          </select>
          <select value={fcMethod} onChange={(e) => setFcMethod(e.target.value)} className="px-3 py-2 bg-graphite-900 border border-graphite-700 rounded-xl text-warm-50">
            <option value="exponential_smoothing">Exponential Smoothing</option>
            <option value="arima">ARIMA(1,1,1)</option>
            <option value="regression">Linear Regression Baseline</option>
            <option value="moving_average">Moving Average Baseline</option>
          </select>
          <input type="number" min={2} max={30} value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} className="px-3 py-2 bg-graphite-900 border border-graphite-700 rounded-xl text-warm-50" placeholder="Horizon" />
          <button type="submit" disabled={fcLoading || !selectedDatasetId} className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-graphite-950 font-bold flex items-center justify-center gap-1.5 disabled:opacity-40">
            <Play className="w-3.5 h-3.5" />
            <span>{fcLoading ? 'Running...' : 'Run Forecast'}</span>
          </button>
        </form>

        {fcError && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">{fcError}</div>
        )}

        {fcResult && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-3 rounded-xl bg-graphite-900 border border-graphite-800">
                <span className="text-graphite-400 text-[10px] block">MODEL</span>
                <span className="text-emerald-400 font-bold">{fcResult.model_info}</span>
              </div>
              <div className="p-3 rounded-xl bg-graphite-900 border border-graphite-800">
                <span className="text-graphite-400 text-[10px] block">MAE</span>
                <span className="text-warm-50 font-bold">{fcResult.metrics.mae}</span>
              </div>
              <div className="p-3 rounded-xl bg-graphite-900 border border-graphite-800">
                <span className="text-graphite-400 text-[10px] block">RMSE</span>
                <span className="text-warm-50 font-bold">{fcResult.metrics.rmse}</span>
              </div>
              <div className="p-3 rounded-xl bg-graphite-900 border border-graphite-800">
                <span className="text-graphite-400 text-[10px] block">MAPE</span>
                <span className="text-cyan-400 font-bold">{fcResult.metrics.mape}%</span>
              </div>
            </div>
            <EChartBox option={buildForecastOption()} height={290} />
          </div>
        )}
      </div>

      {/* Anomaly Detection Section */}
      <div className="p-6 rounded-2xl bg-graphite-950 border border-graphite-800 space-y-5">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-400" />
          <h3 className="text-sm font-bold text-warm-50">Anomaly Detection (FR-044 - FR-045)</h3>
        </div>

        <form onSubmit={handleRunAnomaly} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <select value={anomTargetCol} onChange={(e) => setAnomTargetCol(e.target.value)} className="px-3 py-2 bg-graphite-900 border border-graphite-700 rounded-xl text-warm-50">
            <option value="">Target Metric...</option>
            {datasetDetail?.columns.map((c) => <option key={c.id} value={c.column_name}>{c.column_name} ({c.semantic_type})</option>)}
          </select>
          <select value={anomMethod} onChange={(e) => setAnomMethod(e.target.value)} className="px-3 py-2 bg-graphite-900 border border-graphite-700 rounded-xl text-warm-50">
            <option value="iqr">Interquartile Range (IQR 1.5x)</option>
            <option value="z_score">Z-Score Distribution</option>
            <option value="isolation_forest">Isolation Forest (ML)</option>
          </select>
          <button type="submit" disabled={anomLoading || !selectedDatasetId} className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-graphite-950 font-bold flex items-center justify-center gap-1.5 disabled:opacity-40">
            <Play className="w-3.5 h-3.5" />
            <span>{anomLoading ? 'Scanning...' : 'Detect Anomalies'}</span>
          </button>
        </form>

        {anomResult && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-graphite-900 border border-graphite-800 text-xs flex items-start gap-2 text-graphite-300">
              <Info className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <strong>{anomResult.anomaly_count}</strong> anomali terdeteksi dari {anomResult.total_checked} titik ({anomResult.anomaly_rate_pct}%).{' '}
                <span className="text-graphite-400">{anomResult.note}</span>
              </div>
            </div>
            <EChartBox option={buildAnomalyOption()} height={260} />
            {anomResult.anomalies.length > 0 && (
              <div className="overflow-x-auto max-h-64 border border-graphite-800 rounded-xl bg-graphite-900">
                <table className="w-full text-left text-xs">
                  <thead className="bg-graphite-950 border-b border-graphite-800 text-graphite-300 font-mono text-[11px]">
                    <tr>
                      <th className="p-2.5">Row</th>
                      <th className="p-2.5">Value</th>
                      <th className="p-2.5">Direction</th>
                      <th className="p-2.5">Statistical Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-graphite-800/60 font-mono text-[11px]">
                    {anomResult.anomalies.map((a: any) => (
                      <tr key={a.row_index}>
                        <td className="p-2.5 text-amber-400">#{a.row_index}</td>
                        <td className="p-2.5 font-bold text-warm-50">{a.value.toLocaleString('id-ID')}</td>
                        <td className="p-2.5 text-red-400">{a.direction}</td>
                        <td className="p-2.5 text-graphite-300">{a.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <AppShell title="Predictive Analytics & Anomaly Detection" subtitle="Time-series forecasting and statistical outlier investigation">
      <Suspense fallback={<div className="p-8 text-xs text-graphite-400">Loading analytics studio...</div>}>
        <AnalyticsView />
      </Suspense>
    </AppShell>
  );
}
