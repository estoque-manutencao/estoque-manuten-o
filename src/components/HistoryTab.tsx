import React, { useMemo, useState } from 'react';
import { Download, Inbox, ListChecks, Search, User } from 'lucide-react';
import type { HistoryEntry } from '../types';
import { downloadCSV, formatBRL } from '../utils/helpers';

interface HistoryTabProps {
  history: HistoryEntry[];
  onShowToast: (msg: string, type?: 'success' | 'error') => void;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({ history, onShowToast }) => {
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [technician, setTechnician] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const tech = technician.trim().toLowerCase();
    return history.filter((h) => {
      const matchSearch =
        !q ||
        (h.itemName || '').toLowerCase().includes(q) ||
        (h.os || '').toLowerCase().includes(q) ||
        (h.equipment || '').toLowerCase().includes(q) ||
        (h.reason || '').toLowerCase().includes(q) ||
        (h.technician || '').toLowerCase().includes(q);

      let matchMonth = true;
      if (month) {
        // month is YYYY-MM; h.date may be DD/MM/YYYY HH:mm or YYYY-MM-DD
        const [y, m] = month.split('-');
        const brPrefix = `${m}/${y}`;
        matchMonth =
          (h.date || '').startsWith(month) || (h.date || '').includes(brPrefix);
      }

      const matchType = typeFilter === 'ALL' || h.type === typeFilter;
      const matchTech =
        !tech || (h.technician || '').toLowerCase().includes(tech);

      return matchSearch && matchMonth && matchType && matchTech;
    });
  }, [history, search, month, typeFilter, technician]);

  const totalValue = useMemo(
    () =>
      filtered.reduce((s, h) => s + (h.quantity || 0) * (h.unitPrice || 0), 0),
    [filtered]
  );

  const handleExportCSV = () => {
    const header = [
      'Data',
      'Tipo',
      'Peça',
      'Qtd',
      'Un',
      'Valor',
      'OS',
      'Equipamento',
      'Responsável',
      'Motivo',
    ];
    const rows = history.map((h) => [
      h.date,
      h.type,
      h.itemName,
      h.quantity,
      h.unit || 'un',
      Number((h.quantity || 0) * (h.unitPrice || 0)).toFixed(2),
      h.os || '',
      h.equipment || '',
      h.technician || '',
      h.reason || '',
    ]);
    downloadCSV([header, ...rows], 'historico.csv');
    onShowToast('Histórico CSV exportado!');
  };

  return (
    <section className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <ListChecks className="w-5 h-5 text-brand-600" />
            Histórico de Movimentações
          </h3>
          <div className="flex gap-2 items-center flex-wrap">
            <span className="text-xs text-slate-600 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg tabular-nums">
              {filtered.length} registro(s) · {formatBRL(totalValue)}
            </span>
            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>

        {/* Filtros */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Peça, OS, equipamento..."
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="ALL">Todas as movimentações</option>
            <option value="ENTRADA">Apenas Entradas</option>
            <option value="BAIXA">Apenas Baixas / OS</option>
            <option value="EXCLUSÃO">Apenas Exclusões</option>
          </select>
          <div className="relative">
            <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={technician}
              onChange={(e) => setTechnician(e.target.value)}
              placeholder="Filtrar por responsável..."
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">Data / Hora</th>
                <th className="py-3 px-4">Tipo</th>
                <th className="py-3 px-4">Peça</th>
                <th className="py-3 px-4 text-center">Qtd.</th>
                <th className="py-3 px-4">Valor</th>
                <th className="py-3 px-4">OS / Fornecedor</th>
                <th className="py-3 px-4">Equipamento</th>
                <th className="py-3 px-4">Responsável / Motivo</th>
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center">
                    <Inbox className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-slate-400 text-sm">
                      Nenhuma movimentação encontrada.
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((h) => {
                  const valor = (h.quantity || 0) * (h.unitPrice || 0);
                  const badgeCls =
                    h.type === 'ENTRADA'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : h.type === 'BAIXA'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200';
                  const label =
                    h.type === 'ENTRADA'
                      ? 'ENTRADA'
                      : h.type === 'BAIXA'
                        ? 'BAIXA / OS'
                        : 'EXCLUÍDO';

                  return (
                    <tr key={h.id} className="hover:bg-slate-50 transition">
                      <td className="py-3 px-4 text-slate-500 text-xs font-mono whitespace-nowrap tabular-nums">
                        {h.date || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-xs font-semibold whitespace-nowrap ${badgeCls}`}
                        >
                          {label}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 text-sm">
                        {h.itemName || '—'}
                      </td>
                      <td className="py-3 px-4 text-center tabular-nums">
                        <span className="font-bold text-slate-800">{h.quantity}</span>{' '}
                        <span className="text-xs text-slate-400">{h.unit || 'un'}</span>
                      </td>
                      <td className="py-3 px-4 text-emerald-700 font-semibold text-xs tabular-nums whitespace-nowrap">
                        {formatBRL(valor)}
                      </td>
                      <td className="py-3 px-4 text-slate-700 text-xs">
                        {h.os ? (
                          <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded font-mono font-bold">
                            {h.os}
                          </span>
                        ) : (
                          <span className="text-slate-500">{h.target || '—'}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 text-xs">
                        {h.equipment || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-semibold text-slate-700">
                          {h.technician || '—'}
                        </div>
                        <div className="text-[11px] text-slate-400 italic mt-0.5">
                          {h.reason || '—'}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
