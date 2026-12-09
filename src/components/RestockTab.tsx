import React, { useMemo } from 'react';
import { CheckCircle2, Plus, Printer, ShoppingCart } from 'lucide-react';
import type { InventoryItem } from '../types';
import { formatBRL } from '../utils/helpers';

interface RestockTabProps {
  items: InventoryItem[];
  onOpenMovement: (item: InventoryItem, type: 'ENTRADA' | 'BAIXA') => void;
}

export const RestockTab: React.FC<RestockTabProps> = ({ items, onOpenMovement }) => {
  const { critical, totalCost } = useMemo(() => {
    const crit = items.filter((i) => (i.quantity || 0) <= (i.minStock || 0));
    const cost = crit.reduce((s, item) => {
      const sug = Math.max((item.minStock || 0) * 2 - (item.quantity || 0), 1);
      return s + sug * (item.price || 0);
    }, 0);
    return { critical: crit, totalCost: cost };
  }, [items]);

  return (
    <section className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="font-bold text-slate-900 text-lg flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-rose-600" />
              Lista de Reposição
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              <span className="font-bold text-rose-600">{critical.length}</span> itens
              críticos · Custo estimado:{' '}
              <span className="font-bold text-slate-800">{formatBRL(totalCost)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Imprimir Relatório
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-rose-50 border-b border-rose-100 text-xs font-semibold text-rose-800">
                <th className="py-3 px-4">Peça</th>
                <th className="py-3 px-4">Fornecedores</th>
                <th className="py-3 px-4 text-center">Atual</th>
                <th className="py-3 px-4 text-center">Mínimo</th>
                <th className="py-3 px-4 text-center">Sugestão</th>
                <th className="py-3 px-4 text-right">Custo Est.</th>
                <th className="py-3 px-4 text-center">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {critical.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                    <p className="text-slate-500 text-sm">
                      Todos os itens estão em níveis seguros!
                    </p>
                  </td>
                </tr>
              ) : (
                critical.map((item) => {
                  const suggested = Math.max(
                    (item.minStock || 0) * 2 - (item.quantity || 0),
                    1
                  );
                  const cost = suggested * (item.price || 0);
                  const suppliers = Array.isArray(item.suppliers)
                    ? item.suppliers
                    : item.supplier
                      ? [item.supplier]
                      : [];
                  return (
                    <tr key={item.id} className="hover:bg-slate-50 transition">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{item.name}</div>
                        <div className="text-xs text-slate-400 font-mono">
                          SKU: {item.sku || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {suppliers.length ? suppliers.join(', ') : 'Não informado'}
                      </td>
                      <td className="py-3 px-4 text-center tabular-nums">
                        <span className="font-bold text-rose-600 text-base">
                          {item.quantity}
                        </span>{' '}
                        <span className="text-xs text-slate-400">
                          {item.unit || 'un'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center text-slate-600 text-sm tabular-nums">
                        {item.minStock} {item.unit || 'un'}
                      </td>
                      <td className="py-3 px-4 text-center tabular-nums">
                        <span className="px-2.5 py-1 bg-brand-50 text-brand-700 font-bold rounded-lg border border-brand-200 text-xs">
                          + {suggested} {item.unit || 'un'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-800 tabular-nums">
                        {formatBRL(cost)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => onOpenMovement(item, 'ENTRADA')}
                          className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 transition inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Registrar Entrada
                        </button>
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
