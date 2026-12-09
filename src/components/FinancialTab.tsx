import React, { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import type { HistoryEntry, InventoryItem } from '../types';

interface FinancialTabProps {
  items: InventoryItem[];
  history: HistoryEntry[];
}

export const FinancialTab: React.FC<FinancialTabProps> = ({ items, history }) => {
  const catCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const totCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const catChartRef = useRef<Chart | null>(null);
  const totChartRef = useRef<Chart | null>(null);

  useEffect(() => {
    if (!catCanvasRef.current || !totCanvasRef.current) return;

    const monthSet = new Set<string>();
    const catMonMap: Record<string, Record<string, number>> = {};

    history
      .filter((h) => h.type === 'ENTRADA')
      .forEach((h) => {
        // Handle both YYYY-MM-DD and DD/MM/YYYY HH:mm strings
        let month = '';
        const raw = h.date || '';
        if (/^\d{4}-\d{2}/.test(raw)) {
          month = raw.slice(0, 7);
        } else if (/^\d{2}\/\d{2}\/\d{4}/.test(raw)) {
          const parts = raw.slice(0, 10).split('/');
          month = `${parts[2]}-${parts[1]}`;
        }
        if (!month) return;

        monthSet.add(month);
        const item = items.find((i) => i.name === h.itemName);
        const cat = item?.category || 'Outros';
        if (!catMonMap[cat]) catMonMap[cat] = {};
        catMonMap[cat][month] =
          (catMonMap[cat][month] || 0) + (h.quantity || 0) * (h.unitPrice || 0);
      });

    const months = [...monthSet].sort();
    const colors = [
      '#0284c7',
      '#10b981',
      '#f59e0b',
      '#6366f1',
      '#ec4899',
      '#8b5cf6',
      '#64748b',
    ];
    const datasets = Object.keys(catMonMap).map((cat, i) => ({
      label: cat,
      data: months.map((m) => catMonMap[cat][m] || 0),
      backgroundColor: colors[i % colors.length],
    }));

    let acc = 0;
    const totalLine = months.map((m) => {
      acc += Object.values(catMonMap).reduce((s, c) => s + (c[m] || 0), 0);
      return acc;
    });

    catChartRef.current?.destroy();
    totChartRef.current?.destroy();

    catChartRef.current = new Chart(catCanvasRef.current, {
      type: 'bar',
      data: {
        labels: months.length ? months : ['Sem dados'],
        datasets: datasets.length ? datasets : [{ label: 'Sem dados', data: [0] }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { font: { size: 11 } } } },
        scales: {
          x: { stacked: true, ticks: { color: '#64748b' }, grid: { color: '#f1f5f9' } },
          y: {
            stacked: true,
            ticks: {
              color: '#64748b',
              callback: (v) => `R$ ${Number(v).toLocaleString('pt-BR')}`,
            },
            grid: { color: '#f1f5f9' },
          },
        },
      },
    });

    totChartRef.current = new Chart(totCanvasRef.current, {
      type: 'line',
      data: {
        labels: months.length ? months : ['Sem dados'],
        datasets: [
          {
            label: 'Investimento Acumulado (R$)',
            data: totalLine.length ? totalLine : [0],
            borderColor: '#0284c7',
            backgroundColor: 'rgba(2,132,199,0.1)',
            fill: true,
            tension: 0.3,
            pointRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { ticks: { color: '#64748b' }, grid: { color: '#f1f5f9' } },
          y: {
            ticks: {
              color: '#64748b',
              callback: (v) => `R$ ${Number(v).toLocaleString('pt-BR')}`,
            },
            grid: { color: '#f1f5f9' },
          },
        },
      },
    });

    return () => {
      catChartRef.current?.destroy();
      totChartRef.current?.destroy();
    };
  }, [items, history]);

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col">
        <h3 className="font-bold text-slate-900 text-sm mb-0.5">
          Gastos Mensais por Categoria (R$)
        </h3>
        <p className="text-xs text-slate-400 mb-4">Baseado nos registros de entradas.</p>
        <div className="relative flex-1 min-h-[300px]">
          <canvas ref={catCanvasRef} />
        </div>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col">
        <h3 className="font-bold text-slate-900 text-sm mb-0.5">
          Investimento Acumulado (R$)
        </h3>
        <p className="text-xs text-slate-400 mb-4">Total acumulado de aquisições.</p>
        <div className="relative flex-1 min-h-[300px]">
          <canvas ref={totCanvasRef} />
        </div>
      </div>
    </section>
  );
};
