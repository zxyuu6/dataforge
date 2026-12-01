'use client';

import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';

interface EChartBoxProps {
  option: echarts.EChartsOption;
  height?: number;
}

export function EChartBox({ option, height = 280 }: EChartBoxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    if (!chartRef.current) {
      chartRef.current = echarts.init(containerRef.current, undefined, { renderer: 'canvas' });
    }
    chartRef.current.setOption(option, true);

    const observer = new ResizeObserver(() => {
      chartRef.current?.resize();
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
    };
  }, [option]);

  useEffect(() => {
    return () => {
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  return <div ref={containerRef} style={{ width: '100%', height: `${height}px` }} />;
}

const PALETTE = ['#10B981', '#06B6D4', '#6366F1', '#F59E0B', '#EC4899', '#8B5CF6', '#14B8A6', '#F97316'];

export function buildWidgetOption(widgetType: string, data: any): echarts.EChartsOption {
  const categories = data?.categories || [];
  const values = data?.values || [];

  if (widgetType === 'line') {
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', backgroundColor: '#0F1626', borderColor: '#1E2B45', textStyle: { color: '#F8FAFC', fontSize: 12 } },
      grid: { left: 48, right: 20, top: 24, bottom: 42 },
      xAxis: {
        type: 'category',
        data: categories,
        axisLine: { lineStyle: { color: '#334155' } },
        axisLabel: { color: '#94A3B8', fontSize: 10, rotate: categories.length > 8 ? 25 : 0 }
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#1E2B45', type: 'dashed' } },
        axisLabel: { color: '#94A3B8', fontSize: 10 }
      },
      series: [{
        type: 'line',
        data: values,
        smooth: true,
        symbolSize: 6,
        lineStyle: { width: 2.5, color: '#10B981' },
        itemStyle: { color: '#34D399' },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(16, 185, 129, 0.32)' },
            { offset: 1, color: 'rgba(16, 185, 129, 0.01)' }
          ])
        }
      }]
    };
  }

  if (widgetType === 'pie' || widgetType === 'donut') {
    const seriesData = categories.map((cat: string, idx: number) => ({
      name: cat,
      value: values[idx] ?? 0
    }));
    return {
      backgroundColor: 'transparent',
      color: PALETTE,
      tooltip: { trigger: 'item', backgroundColor: '#0F1626', borderColor: '#1E2B45', textStyle: { color: '#F8FAFC', fontSize: 12 } },
      legend: { bottom: 0, textStyle: { color: '#CBD5E1', fontSize: 10 } },
      series: [{
        type: 'pie',
        radius: widgetType === 'donut' ? ['44%', '70%'] : '68%',
        center: ['50%', '44%'],
        itemStyle: { borderRadius: 4, borderColor: '#06090F', borderWidth: 2 },
        label: { color: '#CBD5E1', fontSize: 10, formatter: '{b}: {d}%' },
        data: seriesData
      }]
    };
  }

  // Default: Bar Chart
  return {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: '#0F1626', borderColor: '#1E2B45', textStyle: { color: '#F8FAFC', fontSize: 12 } },
    grid: { left: 52, right: 20, top: 20, bottom: 48 },
    xAxis: {
      type: 'category',
      data: categories,
      axisLine: { lineStyle: { color: '#334155' } },
      axisLabel: { color: '#94A3B8', fontSize: 10, rotate: categories.length > 5 ? 20 : 0 }
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#1E2B45', type: 'dashed' } },
      axisLabel: { color: '#94A3B8', fontSize: 10 }
    },
    series: [{
      type: 'bar',
      data: values.map((v: number, i: number) => ({ value: v, itemStyle: { color: PALETTE[i % PALETTE.length], borderRadius: [4, 4, 0, 0] } })),
      barMaxWidth: 42
    }]
  };
}
