import React, { useMemo, useState } from 'react';
import {
  Camera,
  FileText,
  MapPin,
  Minus,
  PackageOpen,
  Pencil,
  Plus,
  QrCode,
  Search,
  Trash2,
} from 'lucide-react';
import type { CategoryItem, InventoryItem } from '../types';
import { compressImageFile, formatBRL } from '../utils/helpers';
import { fbSaveItemPhoto } from '../services/firebase';

interface InventoryTabProps {
  items: InventoryItem[];
  categories: CategoryItem[];
  onOpenNewItem: () => void;
  onEditItem: (item: InventoryItem) => void;
  onDeleteItem: (item: InventoryItem) => void;
  onOpenMovement: (item: InventoryItem, type: 'ENTRADA' | 'BAIXA') => void;
  onShowQr: (item: InventoryItem) => void;
  onShowPhoto: (item: InventoryItem) => void;
  onShowToast: (msg: string, type?: 'success' | 'error') => void;
}

type StatusFilter = 'ALL' | 'OK' | 'LOW' | 'OUT';

export const InventoryTab: React.FC<InventoryTabProps> = ({
  items,
  categories,
  onOpenNewItem,
  onEditItem,
  onDeleteItem,
  onOpenMovement,
  onShowQr,
  onShowPhoto,
  onShowToast,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchSearch =
        !q ||
        (item.name || '').toLowerCase().includes(q) ||
        (item.sku || '').toLowerCase().includes(q) ||
        (item.location || '').toLowerCase().includes(q) ||
        (item.supplier || '').toLowerCase().includes(q) ||
        (Array.isArray(item.suppliers) &&
          item.suppliers.some((s) => s.toLowerCase().includes(q)));

      const matchCat = catFilter === 'ALL' || item.category === catFilter;

      let matchStatus = true;
      if (statusFilter === 'LOW') {
        matchStatus = item.quantity <= item.minStock && item.quantity > 0;
      } else if (statusFilter === 'OUT') {
        matchStatus = item.quantity === 0;
      } else if (statusFilter === 'OK') {
        matchStatus = item.quantity > item.minStock;
      }

      return matchSearch && matchCat && matchStatus;
    });
  }, [items, search, catFilter, statusFilter]);

  const handleUploadPhoto = (item: InventoryItem) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const base64 = await compressImageFile(file, 600);
        await fbSaveItemPhoto(item.id, base64);
        onShowToast('Foto salva!');
      } catch {
        onShowToast('Erro ao enviar foto.', 'error');
      }
    };
    input.click();
  };

  return (
    <section className="space-y-4">
      {/* Filtros */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, SKU, local ou fornecedor..."
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="ALL">Todas as Categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="ALL">Todos os Status</option>
            <option value="OK">Estoque Normal</option>
            <option value="LOW">Estoque Baixo</option>
            <option value="OUT">Sem Estoque</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setCatFilter('ALL')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
              catFilter === 'ALL'
                ? 'bg-brand-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Todas
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatFilter(c.name)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                catFilter === c.name
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <PackageOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-600 font-semibold">Nenhum item encontrado.</p>
            <p className="text-slate-400 text-xs mt-1">
              Cadastre uma nova peça ou ajuste os filtros.
            </p>
            <button
              type="button"
              onClick={onOpenNewItem}
              className="mt-4 px-5 py-2.5 bg-brand-600 text-white rounded-xl text-sm font-medium hover:bg-brand-700 transition inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Nova Peça
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-3">Peça / SKU</th>
                  <th className="py-3 px-3">Categoria</th>
                  <th className="py-3 px-3">Localização</th>
                  <th className="py-3 px-3 text-center">Qtd / Status</th>
                  <th className="py-3 px-3 text-right">Preço / Total</th>
                  <th className="py-3 px-3">Fornecedor</th>
                  <th className="py-3 px-3 text-center">QR</th>
                  <th className="py-3 px-3 text-center">PDF</th>
                  <th className="py-3 px-3 text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="text-sm divide-y divide-slate-100">
                {filtered.map((item) => {
                  const isOut = item.quantity === 0;
                  const isLow = item.quantity <= item.minStock;
                  const rowBg = isOut
                    ? 'bg-rose-50/50 hover:bg-rose-50'
                    : isLow
                      ? 'bg-amber-50/40 hover:bg-amber-50/70'
                      : 'hover:bg-slate-50';

                  let expiryNote: { text: string; cls: string } | null = null;
                  if (item.expiryDate) {
                    const days = Math.ceil(
                      (new Date(item.expiryDate).getTime() - Date.now()) / 86400000
                    );
                    if (days <= 0) {
                      expiryNote = { text: 'Vencido', cls: 'text-rose-700 font-bold' };
                    } else if (days <= 30) {
                      expiryNote = {
                        text: `Vence ${days}d`,
                        cls: 'text-amber-700 font-bold',
                      };
                    }
                  }

                  const suppDisplay =
                    Array.isArray(item.suppliers) && item.suppliers.length
                      ? item.suppliers[0] +
                        (item.suppliers.length > 1
                          ? ` +${item.suppliers.length - 1}`
                          : '')
                      : item.supplier || '—';

                  return (
                    <tr key={item.id} className={`${rowBg} transition`}>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          {item.photo ? (
                            <img
                              src={item.photo}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              onClick={() => onShowPhoto(item)}
                              className="w-10 h-10 rounded-lg object-cover border border-slate-200 cursor-pointer shrink-0"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleUploadPhoto(item)}
                              title="Adicionar foto"
                              className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 shrink-0 hover:bg-slate-200 transition"
                            >
                              <Camera className="w-4 h-4" />
                            </button>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 text-sm leading-tight">
                              {item.name}
                            </div>
                            <div className="text-xs text-slate-500 font-mono mt-0.5">
                              SKU: {item.sku || 'N/A'}
                            </div>
                            {item.notes && (
                              <div className="text-xs text-slate-400 italic truncate max-w-[200px]">
                                {item.notes}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-xs text-slate-700 whitespace-nowrap">
                        {item.category || '—'}
                      </td>

                      <td className="py-3 px-3 text-slate-600 text-xs font-mono whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {item.location || '—'}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-center tabular-nums">
                        <div className="font-bold text-slate-900 text-base">
                          {item.quantity}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            {item.unit || 'un'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Mín: {item.minStock}
                        </div>
                        <div className="text-[11px] font-semibold mt-0.5">
                          {isOut ? (
                            <span className="text-rose-700">Esgotado</span>
                          ) : isLow ? (
                            <span className="text-amber-700">Baixo</span>
                          ) : (
                            <span className="text-emerald-700">Normal</span>
                          )}
                          {expiryNote && (
                            <span className={`ml-1.5 ${expiryNote.cls}`}>
                              · {expiryNote.text}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-800 text-sm">
                          {formatBRL(item.price || 0)}
                        </div>
                        <div className="text-xs text-slate-500">
                          Total: {formatBRL((item.quantity || 0) * (item.price || 0))}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-xs text-slate-600">{suppDisplay}</td>

                      <td className="py-3 px-3 text-center">
                        {item.qrCode ? (
                          <button
                            type="button"
                            onClick={() => onShowQr(item)}
                            title="Ver / Imprimir QR Code"
                            className="inline-flex items-center justify-center"
                          >
                            <img
                              src={item.qrCode}
                              alt={`QR ${item.sku}`}
                              className="w-8 h-8 rounded border border-slate-200 hover:scale-110 transition"
                            />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onShowQr(item)}
                            title="Gerar QR Code"
                            className="p-1.5 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 transition"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                        )}
                      </td>

                      <td className="py-3 px-3 text-center">
                        {item.datasheet ? (
                          <a
                            href={item.datasheet}
                            target="_blank"
                            rel="noreferrer"
                            title="Abrir Manual/PDF"
                            className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition inline-flex"
                          >
                            <FileText className="w-4 h-4" />
                          </a>
                        ) : (
                          <span className="text-slate-300 text-xs">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenMovement(item, 'ENTRADA')}
                            title="Dar Entrada"
                            className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenMovement(item, 'BAIXA')}
                            title="Dar Baixa / OS"
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 transition"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            title="Editar"
                            className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-brand-50 hover:text-brand-600 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item)}
                            title="Excluir"
                            className="p-1.5 rounded-lg bg-slate-100 text-rose-500 hover:bg-rose-50 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
