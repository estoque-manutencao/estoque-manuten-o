import React, { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Boxes,
  CalendarClock,
  CheckCircle2,
  DollarSign,
  Layers,
  Receipt,
} from 'lucide-react';
import type {
  CategoryItem,
  HistoryEntry,
  InventoryItem,
  MaintenanceTask,
  TabId,
} from '../types';
import { formatBRL, formatISODateBR, getTodayISO } from '../utils/helpers';

interface DashboardTabProps {
  items: InventoryItem[];
  categories: CategoryItem[];
  history: HistoryEntry[];
  maintenanceTasks: MaintenanceTask[];
  onSwitchTab: (tab: TabId) => void;
}

type PeriodFilter = 'all' | 'week' | 'month' | 'year';

export const DashboardTab: React.FC<DashboardTabProps> = ({
  items,
  categories,
  history,
  maintenanceTasks,
  onSwitchTab,
}) => {
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  const todayISO = getTodayISO();

  const { totalValuation, lowStockItems, periodSpent, catMap } = useMemo(() => {
    const now = new Date();
    const filteredHistory = history.filter((h) => {
      if (period === 'all') return true;
      const d = new Date(h.date);
      if (Number.isNaN(d.getTime())) return true;
      if (period === 'week') {
        const w = new Date(now);
        w.setDate(now.getDate() - 7);
        return d >= w;
      }
      if (period === 'month') {
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      }
      if (period === 'year') {
        return d.getFullYear() === now.getFullYear();
      }
      return true;
    });

    const totalVal = items.reduce(
      (s, i) => s + (i.quantity || 0) * (i.price || 0),
      0
    );
    const lowStock = items.filter((i) => (i.quantity || 0) <= (i.minStock || 0));
    const spent = filteredHistory
      .filter((h) => h.type === 'ENTRADA')
      .reduce((s, h) => s + (h.quantity || 0) * (h.unitPrice || 0), 0);

    const map: Record<string, number> = {};
    categories.forEach((c) => {
      map[c.name] = 0;
    });
    items.forEach((i) => {
      const key = i.category || 'Outros';
      map[key] = (map[key] || 0) + (i.quantity || 0) * (i.price || 0);
    });

    return {
      totalValuation: totalVal,
      lowStockItems: lowStock,
      periodSpent: spent,
      catMap: map,
    };
  }, [items, categories, history, period]);

  const agendaPulse = useMemo(() => {
    const overdue = maintenanceTasks.filter(
      (t) => t.status === 'PENDENTE' && t.date < todayISO
    );
    const today = maintenanceTasks.filter(
      (t) => t.status === 'PENDENTE' && t.date === todayISO
    );
    return { overdue, today };
  }, [maintenanceTasks, todayISO]);

  useEffect(() => {
    if (!canvasRef.current) return;
    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const labels = Object.keys(catMap).filter((k) => catMap[k] > 0);
    const values = labels.map((k) => catMap[k]);

    chartRef.current = new Chart(canvasRef.current, {
      type: 'doughnut',
      data: {
        labels: labels.length ? labels : ['Sem dados'],
        datasets: [
          {
            data: values.length ? values : [1],
            backgroundColor: [
              '#0284c7',
              '#10b981',
              '#f59e0b',
              '#6366f1',
              '#ec4899',
              '#8b5cf6',
              '#64748b',
            ],
            borderWidth: 2,
            borderColor: '#ffffff',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'right', labels: { font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) =>
                ` R$ ${Number(ctx.raw).toLocaleString('pt-BR', {
                  minimumFractionDigits: 2,
                })}`,
            },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
    };
  }, [catMap]);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-slate-600">Período:</span>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodFilter)}
            className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="all">Todo o período</option>
            <option value="week">Última semana</option>
            <option value="month">Este mês</option>
            <option value="year">Este ano</option>
          </select>
        </div>

        {(agendaPulse.overdue.length > 0 || agendaPulse.today.length > 0) && (
          <button
            type="button"
            onClick={() => onSwitchTab('agenda')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-amber-300 hover:bg-amber-50 text-xs font-semibold text-slate-800 transition whitespace-nowrap"
          >
            <CalendarClock className="w-4 h-4 text-amber-600" />
            <span className="tabular-nums">
              Agenda: {agendaPulse.today.length} para hoje · {agendaPulse.overdue.length}{' '}
              atrasada(s)
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-3">
          <div className="w-11 h-11 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0">
            <Boxes className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Itens</p>
            <h3 className="text-2xl font-bold text-slate-900 tabular-nums">
              {items.length}
            </h3>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-3">
          <div className="w-11 h-11 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Valor Estoque</p>
            <h3 className="text-base font-bold text-emerald-700 truncate tabular-nums">
              {formatBRL(totalValuation)}
            </h3>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-3">
          <div className="w-11 h-11 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Críticos</p>
            <h3 className="text-2xl font-bold text-rose-600 tabular-nums">
              {lowStockItems.length}
            </h3>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-3">
          <div className="w-11 h-11 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Categorias</p>
            <h3 className="text-2xl font-bold text-indigo-600 tabular-nums">
              {categories.length}
            </h3>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-3 col-span-2 lg:col-span-1">
          <div className="w-11 h-11 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Gasto Período</p>
            <h3 className="text-base font-bold text-amber-700 truncate tabular-nums">
              {formatBRL(periodSpent)}
            </h3>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Alertas */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
              <Bell className="w-4 h-4 text-rose-500" />
              Alertas Críticos
            </h3>
            <button
              type="button"
              onClick={() => onSwitchTab('restock')}
              className="text-xs text-rose-700 hover:underline font-semibold"
            >
              Ver Reposição →
            </button>
          </div>
          <div className="space-y-2 flex-1 overflow-y-auto max-h-64 custom-scrollbar">
            {lowStockItems.length === 0 ? (
              <div className="text-xs text-slate-400 text-center py-8">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                Todos os itens em nível seguro!
              </div>
            ) : (
              lowStockItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSwitchTab('inventory')}
                  className="w-full text-left flex items-center justify-between p-3 bg-rose-50/70 border border-rose-200 rounded-xl hover:bg-rose-100/60 transition"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-xs text-slate-800 truncate">
                      {item.name}
                    </p>
                    <span className="text-[11px] text-slate-500">
                      {item.location || '—'}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-md whitespace-nowrap tabular-nums">
                    {item.quantity} {item.unit || 'un'} / Mín: {item.minStock}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Gráfico */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 lg:col-span-2 flex flex-col">
          <h3 className="font-bold text-slate-900 mb-4 text-sm">
            Distribuição por Categoria
          </h3>
          <div className="relative flex-1 min-h-[240px]">
            <canvas ref={canvasRef} />
          </div>
        </div>
      </div>

      {/* Próximas Preventivas da Agenda */}
      <div className="bg-white p-5 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-brand-600" />
            Próximas Manutenções da Agenda
          </h3>
          <button
            type="button"
            onClick={() => onSwitchTab('agenda')}
            className="text-xs text-brand-700 hover:underline font-semibold"
          >
            Abrir Agenda Completa →
          </button>
        </div>

        {maintenanceTasks.filter((t) => t.status === 'PENDENTE').length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            Nenhuma preventiva pendente cadastrada. Acesse a aba Agenda para programar suas manutenções.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {maintenanceTasks
              .filter((t) => t.status === 'PENDENTE')
              .slice(0, 3)
              .map((t) => {
                const isOver = t.date < todayISO;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSwitchTab('agenda')}
                    className={`text-left p-3 rounded-xl border transition ${
                      isOver
                        ? 'bg-rose-50/50 border-rose-200 hover:bg-rose-50'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                      <span className={isOver ? 'text-rose-700 font-bold' : 'text-slate-600'}>
                        {formatISODateBR(t.date)}
                      </span>
                      <span className={isOver ? 'text-rose-700 font-semibold' : 'text-amber-700 font-semibold'}>
                        {isOver ? 'Atrasada' : t.date === todayISO ? 'Hoje' : 'Pendente'}
                      </span>
                    </div>
                    <p className="font-bold text-sm text-slate-900 mt-1 truncate">
                      {t.title}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {t.equipment || 'Geral'} ·{' '}
                      {t.type === 'PREVENTIVA' ? 'Preventiva' : 'Esporádica'}
                    </p>
                  </button>
                );
              })}
          </div>
        )}
      </div>
    </section>
  );
};
