import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  Camera,
  Check,
  MapPin,
  Minus,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Settings,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { CategoryItem, InventoryItem } from '../types';
import {
  fbDeleteCategory,
  fbLoadConfig,
  fbSaveCategory,
  fbSaveConfig,
  fbUpdateCategory,
} from '../services/firebase';
import { formatBRL, generateQrDataUrl } from '../utils/helpers';

// ── OPERATOR MODAL ─────────────────────────────────────────────────────────
export const OperatorModal: React.FC<{
  open: boolean;
  initialName: string;
  onClose: () => void;
  onSave: (name: string) => void;
}> = ({ open, initialName, onClose, onSave }) => {
  const [name, setName] = useState(initialName);

  useEffect(() => {
    if (open) setName(initialName);
  }, [open, initialName]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-[90]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
        <div className="px-6 py-4 bg-slate-900 text-white">
          <h3 className="font-bold text-base flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-brand-400" />
            Identificação do Operador
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Seu nome e data/hora são registrados em movimentações e confirmações.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) onSave(name.trim());
          }}
          className="p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Seu Nome *
            </label>
            <input
              type="text"
              required
              maxLength={60}
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: João Silva"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 text-sm hover:bg-slate-100 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition"
            >
              Confirmar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ── ITEM MODAL (CREATE / EDIT) ─────────────────────────────────────────────
export const ItemModal: React.FC<{
  open: boolean;
  editingItem: InventoryItem | null;
  categories: CategoryItem[];
  onClose: () => void;
  onSave: (item: InventoryItem, isNew: boolean) => Promise<void>;
  onShowToast: (msg: string, type?: 'success' | 'error') => void;
}> = ({ open, editingItem, categories, onClose, onSave, onShowToast }) => {
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('');
  const [unit, setUnit] = useState('un');
  const [price, setPrice] = useState(0);
  const [corridor, setCorridor] = useState('');
  const [shelf, setShelf] = useState('');
  const [level, setLevel] = useState('');
  const [bin, setBin] = useState('');
  const [quantity, setQuantity] = useState(0);
  const [minStock, setMinStock] = useState(0);
  const [suppliers, setSuppliers] = useState<string[]>([]);
  const [supplierDraft, setSupplierDraft] = useState('');
  const [datasheet, setDatasheet] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [arrivalDate, setArrivalDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');

  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setName(editingItem.name || '');
      setSku(editingItem.sku || '');
      setCategory(editingItem.category || '');
      setUnit(editingItem.unit || 'un');
      setPrice(editingItem.price || 0);
      const parts = (editingItem.location || '').split('/').map((p) => p.trim());
      setCorridor(parts[0] || '');
      setShelf(parts[1] || '');
      setLevel(parts[2] || '');
      setBin(parts[3] || '');
      setQuantity(editingItem.quantity ?? 0);
      setMinStock(editingItem.minStock ?? 0);
      setSuppliers(
        Array.isArray(editingItem.suppliers)
          ? editingItem.suppliers
          : editingItem.supplier
            ? [editingItem.supplier]
            : []
      );
      setDatasheet(editingItem.datasheet || '');
      setPurchaseDate(editingItem.purchaseDate || '');
      setArrivalDate(editingItem.arrivalDate || '');
      setExpiryDate(editingItem.expiryDate || '');
      setNotes(editingItem.notes || '');
    } else {
      setName('');
      setSku('');
      setCategory('');
      setUnit('un');
      setPrice(0);
      setCorridor('');
      setShelf('');
      setLevel('');
      setBin('');
      setQuantity(0);
      setMinStock(0);
      setSuppliers([]);
      setDatasheet('');
      setPurchaseDate('');
      setArrivalDate('');
      setExpiryDate('');
      setNotes('');
    }
    setSupplierDraft('');
  }, [open, editingItem]);

  if (!open) return null;

  const handleAddSupplier = () => {
    const val = supplierDraft.trim();
    if (!val) return;
    if (!suppliers.some((s) => s.toLowerCase() === val.toLowerCase())) {
      setSuppliers((prev) => [...prev, val]);
    }
    setSupplierDraft('');
  };

  const handleQuickCategorySave = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = quickCatName.trim();
    if (!val) return;
    const existing = categories.find(
      (c) => c.name.toLowerCase() === val.toLowerCase()
    );
    if (existing) {
      setCategory(existing.name);
      setQuickCatOpen(false);
      setQuickCatName('');
      return;
    }
    try {
      await fbSaveCategory(val);
      setCategory(val);
      setQuickCatOpen(false);
      setQuickCatName('');
      onShowToast(`Categoria "${val}" criada!`);
    } catch {
      onShowToast('Erro ao criar categoria.', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isNew = !editingItem;
    const id = editingItem?.id || `item-${Date.now()}`;
    const location =
      [corridor, shelf, level, bin]
        .map((x) => x.trim())
        .filter(Boolean)
        .join(' / ') || 'Almoxarifado Geral';

    const item: InventoryItem = {
      id,
      name: name.trim(),
      sku: sku.trim(),
      category,
      unit,
      location,
      quantity: Number(quantity) || 0,
      minStock: Number(minStock) || 0,
      price: Number(price) || 0,
      suppliers,
      supplier: suppliers[0] || '',
      datasheet: datasheet.trim(),
      purchaseDate,
      arrivalDate,
      expiryDate,
      notes: notes.trim(),
      photo: editingItem?.photo || '',
      qrCode: editingItem?.qrCode || '',
    };

    await onSave(item, isNew);
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl flex flex-col max-h-[92vh] overflow-hidden">
        <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <h3 className="font-bold text-base">
            {editingItem
              ? `Editar: ${editingItem.name}`
              : 'Cadastrar Nova Peça / Material'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-6 space-y-4 overflow-y-auto custom-scrollbar flex-1"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nome da Peça *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Contator Tripolar 32A 220V"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Código / SKU *
              </label>
              <input
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Ex: ELE-CNT-32A"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Categoria *
              </label>
              <div className="flex gap-2">
                <select
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="flex-1 px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 min-w-0"
                >
                  <option value="">Selecionar...</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setQuickCatOpen(true)}
                  className="px-3 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-semibold transition shrink-0 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nova
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Unidade *
              </label>
              <select
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="un">Unidade (un)</option>
                <option value="m">Metros (m)</option>
                <option value="kg">Quilogramas (kg)</option>
                <option value="L">Litros (L)</option>
                <option value="cx">Caixa (cx)</option>
                <option value="kt">Kit (kt)</option>
                <option value="pr">Par (pr)</option>
                <option value="pç">Peça (pç)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Preço Unitário (R$) *
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-2">
              <MapPin className="w-3.5 h-3.5 text-brand-600" />
              Endereçamento Logístico
            </label>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <span className="text-[11px] text-slate-500 block mb-1">Corredor</span>
                <input
                  type="text"
                  value={corridor}
                  onChange={(e) => setCorridor(e.target.value)}
                  placeholder="Ex: Corr. 01"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block mb-1">Estante</span>
                <input
                  type="text"
                  value={shelf}
                  onChange={(e) => setShelf(e.target.value)}
                  placeholder="Ex: Est. B"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block mb-1">Prateleira</span>
                <input
                  type="text"
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  placeholder="Ex: Prat. 3"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block mb-1">
                  Caixa / Gaveta
                </span>
                <input
                  type="text"
                  value={bin}
                  onChange={(e) => setBin(e.target.value)}
                  placeholder="Ex: Cx. 12"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quantidade {editingItem ? 'Atual' : 'Inicial'} *
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Estoque Mínimo *
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={minStock}
                onChange={(e) => setMinStock(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Fornecedores
            </label>
            {suppliers.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {suppliers.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1 bg-slate-100 border border-slate-300 px-2 py-1 rounded-lg text-xs text-slate-700"
                  >
                    {s}
                    <button
                      type="button"
                      onClick={() =>
                        setSuppliers((prev) => prev.filter((x) => x !== s))
                      }
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={supplierDraft}
                onChange={(e) => setSupplierDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSupplier();
                  }
                }}
                placeholder="Nome do fornecedor..."
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm"
              />
              <button
                type="button"
                onClick={handleAddSupplier}
                className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-semibold"
              >
                + Adicionar
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Link Manual / PDF
            </label>
            <input
              type="url"
              value={datasheet}
              onChange={(e) => setDatasheet(e.target.value)}
              placeholder="https://exemplo.com/manual.pdf"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Data da Compra
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Data de Chegada
              </label>
              <input
                type="date"
                value={arrivalDate}
                onChange={(e) => setArrivalDate(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Validade (lubrif., filtros)
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Observações Técnicas
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Especificações, compatibilidade, modelo equivalente..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm resize-none"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-600 font-medium text-sm hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm"
            >
              Salvar
            </button>
          </div>
        </form>

        {/* Sub-modal Categoria Rápida */}
        {quickCatOpen && (
          <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-[60]">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-900 text-white flex justify-between items-center">
                <h4 className="font-bold text-sm">Nova Categoria</h4>
                <button
                  type="button"
                  onClick={() => setQuickCatOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleQuickCategorySave} className="p-5 space-y-4">
                <input
                  type="text"
                  required
                  autoFocus
                  value={quickCatName}
                  onChange={(e) => setQuickCatName(e.target.value)}
                  placeholder="Ex: Elétrico, Hidráulico..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickCatOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold"
                  >
                    Criar e Selecionar
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ── MOVEMENT MODAL ─────────────────────────────────────────────────────────
export const MovementModal: React.FC<{
  open: boolean;
  item: InventoryItem | null;
  type: 'ENTRADA' | 'BAIXA';
  operatorName: string;
  onClose: () => void;
  onConfirm: (payload: {
    item: InventoryItem;
    type: 'ENTRADA' | 'BAIXA';
    qty: number;
    os: string;
    equipment: string;
    target: string;
    reason: string;
    technician: string;
  }) => Promise<void>;
}> = ({ open, item, type, operatorName, onClose, onConfirm }) => {
  const [qty, setQty] = useState(1);
  const [technician, setTechnician] = useState(operatorName);
  const [os, setOs] = useState('');
  const [equipment, setEquipment] = useState('');
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) {
      setQty(1);
      setTechnician(operatorName || '');
      setOs('');
      setEquipment('');
      setTarget('');
      setReason('');
    }
  }, [open, operatorName, item]);

  if (!open || !item) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
        <div
          className={`px-6 py-4 text-white flex justify-between items-center ${
            type === 'ENTRADA' ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          <h3 className="font-bold text-base">
            {type === 'ENTRADA'
              ? 'Dar Entrada no Estoque'
              : 'Dar Baixa / Ordem de Serviço'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm({
              item,
              type,
              qty,
              os: os.trim(),
              equipment: equipment.trim(),
              target: target.trim(),
              reason: reason.trim(),
              technician: technician.trim(),
            });
          }}
          className="p-6 space-y-4"
        >
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <p className="text-xs text-slate-400">Peça selecionada</p>
            <h4 className="font-bold text-slate-900 text-base">{item.name}</h4>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              Disponível:{' '}
              <span className="font-bold text-brand-700">
                {item.quantity} {item.unit || 'un'}
              </span>
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Quantidade *
            </label>
            <input
              type="number"
              min={1}
              max={type === 'BAIXA' ? item.quantity : undefined}
              required
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Responsável pela Operação *
            </label>
            <input
              type="text"
              required
              value={technician}
              onChange={(e) => setTechnician(e.target.value)}
              placeholder="Seu nome completo"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
            />
          </div>

          {type === 'BAIXA' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nº da OS *
                </label>
                <input
                  type="text"
                  required
                  value={os}
                  onChange={(e) => setOs(e.target.value)}
                  placeholder="Ex: OS-2026-889"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Equipamento / Destino *
                </label>
                <input
                  type="text"
                  required
                  value={equipment}
                  onChange={(e) => setEquipment(e.target.value)}
                  placeholder="Ex: Chiller 02"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Fornecedor / Nº NF
              </label>
              <input
                type="text"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="Ex: NF-55421 — Schneider Brasil"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Motivo / Observação
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex: Manutenção preventiva semestral"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`px-5 py-2 rounded-xl text-white font-semibold text-sm ${
                type === 'ENTRADA'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {type === 'ENTRADA' ? 'Confirmar Entrada' : 'Confirmar Baixa'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ── QR MODAL ───────────────────────────────────────────────────────────────
export const QrModal: React.FC<{
  item: InventoryItem | null;
  onClose: () => void;
}> = ({ item, onClose }) => {
  const [qrSrc, setQrSrc] = useState('');

  useEffect(() => {
    if (!item) return;
    if (item.qrCode) {
      setQrSrc(item.qrCode);
    } else {
      generateQrDataUrl(item.sku || item.id).then(setQrSrc);
    }
  }, [item]);

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-xs text-center p-6 space-y-4">
        <div className="print-only-qr p-5 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col items-center gap-3">
          <h4 className="font-bold text-slate-900 text-sm leading-tight">
            {item.name}
          </h4>
          {qrSrc && (
            <img
              src={qrSrc}
              alt={`QR ${item.sku}`}
              className="w-36 h-36 object-contain bg-white p-2 rounded-lg border border-slate-200"
            />
          )}
          <p className="text-xs font-mono text-slate-600">
            SKU: {item.sku || item.id}
          </p>
          <p className="text-[11px] text-slate-500">LOC: {item.location || '—'}</p>
        </div>
        <div className="flex gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 border border-slate-300 text-slate-600 text-xs rounded-xl hover:bg-slate-100"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

// ── SCANNER MODAL ──────────────────────────────────────────────────────────
export const ScannerModal: React.FC<{
  open: boolean;
  items: InventoryItem[];
  onClose: () => void;
  onMovement: (item: InventoryItem, type: 'ENTRADA' | 'BAIXA') => void;
  onEdit: (item: InventoryItem) => void;
}> = ({ open, items, onClose, onMovement, onEdit }) => {
  const [foundItem, setFoundItem] = useState<InventoryItem | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    if (!open) return;
    setFoundItem(null);
    setNotFoundCode(null);

    const timer = setTimeout(() => {
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode('modal-qr-reader');
      }
      scannerRef.current
        .start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decoded) => {
            const match = items.find(
              (i) =>
                (i.sku && i.sku.toLowerCase() === decoded.toLowerCase()) ||
                i.id === decoded
            );
            if (match) {
              setFoundItem(match);
              setNotFoundCode(null);
              scannerRef.current?.pause();
            } else {
              setFoundItem(null);
              setNotFoundCode(decoded);
            }
          },
          () => {}
        )
        .catch(() => {});
    }, 120);

    return () => {
      clearTimeout(timer);
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [open, items]);

  if (!open) return null;

  const handleScanAgain = () => {
    setFoundItem(null);
    setNotFoundCode(null);
    try {
      scannerRef.current?.resume();
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md flex flex-col max-h-[92vh] overflow-hidden">
        <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <Camera className="w-4 h-4 text-emerald-400" />
            Scanner de QR Code
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto custom-scrollbar">
          <p className="text-xs text-slate-500 text-center">
            Aproxime a câmera do QR Code da etiqueta da peça.
          </p>
          <div
            id="modal-qr-reader"
            className="overflow-hidden rounded-xl border border-slate-300 bg-slate-900 min-h-[220px]"
          />

          {notFoundCode && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-center">
              <AlertCircle className="w-6 h-6 text-amber-600 mx-auto mb-1" />
              <p className="text-sm font-bold text-amber-900">
                Código não encontrado!
              </p>
              <p className="text-xs font-mono text-amber-700 mt-1">{notFoundCode}</p>
            </div>
          )}

          {foundItem && (
            <div className="space-y-3 border-t border-slate-200 pt-3">
              <div>
                <h4 className="font-bold text-slate-900 text-base">
                  {foundItem.name}
                </h4>
                <p className="text-xs text-slate-500 font-mono">
                  {foundItem.sku || foundItem.id} · {foundItem.location || '—'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div>
                  <span className="text-slate-400">Quantidade:</span>{' '}
                  <strong>
                    {foundItem.quantity} {foundItem.unit || 'un'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Preço:</span>{' '}
                  <strong>{formatBRL(foundItem.price || 0)}</strong>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onMovement(foundItem, 'BAIXA');
                  }}
                  className="flex-1 py-2 bg-rose-600 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1"
                >
                  <Minus className="w-3.5 h-3.5" />
                  Dar Baixa
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onMovement(foundItem, 'ENTRADA');
                  }}
                  className="flex-1 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Dar Entrada
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(foundItem);
                  }}
                  className="px-3 py-2 bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={handleScanAgain}
                className="w-full py-2 bg-brand-600 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Escanear Outra Peça
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ── CATEGORY MANAGER MODAL ─────────────────────────────────────────────────
export const CategoryManagerModal: React.FC<{
  open: boolean;
  categories: CategoryItem[];
  items: InventoryItem[];
  onClose: () => void;
  onShowToast: (msg: string, type?: 'success' | 'error') => void;
}> = ({ open, categories, items, onClose, onShowToast }) => {
  const [newCat, setNewCat] = useState('');

  if (!open) return null;

  const handleAdd = async () => {
    const val = newCat.trim();
    if (!val) {
      onShowToast('Digite o nome da categoria!', 'error');
      return;
    }
    if (categories.some((c) => c.name.toLowerCase() === val.toLowerCase())) {
      onShowToast('Esta categoria já existe!', 'error');
      return;
    }
    try {
      await fbSaveCategory(val);
      setNewCat('');
      onShowToast(`Categoria "${val}" adicionada!`);
    } catch {
      onShowToast('Erro ao salvar categoria.', 'error');
    }
  };

  const handleRename = async (cat: CategoryItem) => {
    const next = window.prompt('Novo nome da categoria:', cat.name);
    if (!next || next.trim() === cat.name) return;
    const trimmed = next.trim();
    if (
      categories.some(
        (c) => c.id !== cat.id && c.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      onShowToast('Já existe uma categoria com esse nome!', 'error');
      return;
    }
    const affectedIds = items
      .filter((i) => i.category === cat.name)
      .map((i) => i.id);
    await fbUpdateCategory(cat.id, cat.name, trimmed, affectedIds);
    onShowToast('Categoria renomeada!');
  };

  const handleDelete = async (cat: CategoryItem) => {
    if (items.some((i) => i.category === cat.name)) {
      onShowToast(
        `Categoria "${cat.name}" está em uso! Altere os itens primeiro.`,
        'error'
      );
      return;
    }
    if (!window.confirm(`Excluir a categoria "${cat.name}"?`)) return;
    await fbDeleteCategory(cat.id);
    onShowToast('Categoria removida.');
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center">
          <h3 className="font-bold text-base flex items-center gap-2">
            <Tag className="w-4 h-4 text-brand-400" />
            Gerenciar Categorias
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAdd();
                }
              }}
              placeholder="Nome da nova categoria..."
              className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
            />
            <button
              type="button"
              onClick={handleAdd}
              className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm rounded-xl flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              Adicionar
            </button>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <p className="text-xs font-semibold text-slate-400 mb-3">
              Categorias Cadastradas
            </p>
            <ul className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar pr-1">
              {categories.length === 0 ? (
                <li className="text-center text-slate-400 text-xs py-6">
                  Nenhuma categoria cadastrada.
                </li>
              ) : (
                categories.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  >
                    <span className="font-medium text-slate-700">{c.name}</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => handleRename(c)}
                        className="text-blue-500 hover:text-blue-700 p-1.5 rounded-lg hover:bg-blue-50"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        className="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

// ── CONFIG MODAL ───────────────────────────────────────────────────────────
export const ConfigModal: React.FC<{
  open: boolean;
  appName: string;
  onClose: () => void;
  onUpdateAppName: (name: string) => void;
  onShowToast: (msg: string, type?: 'success' | 'error') => void;
}> = ({ open, appName, onClose, onUpdateAppName, onShowToast }) => {
  const [nameInput, setNameInput] = useState(appName);
  const [emailInput, setEmailInput] = useState('');

  useEffect(() => {
    if (!open) return;
    setNameInput(appName);
    fbLoadConfig('adminEmail').then((v) => {
      if (v) setEmailInput(v);
    });
  }, [open, appName]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameInput.trim()) {
      onUpdateAppName(nameInput.trim());
      await fbSaveConfig('appName', nameInput.trim());
    }
    if (emailInput.trim()) {
      await fbSaveConfig('adminEmail', emailInput.trim());
    }
    onClose();
    onShowToast('Configurações salvas!');
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
        <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center">
          <h3 className="font-bold text-base flex items-center gap-2">
            <Settings className="w-4 h-4 text-brand-400" />
            Configurações
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nome do Aplicativo
            </label>
            <input
              type="text"
              required
              maxLength={40}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              E-mail para Alertas
            </label>
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="gestor@empresa.com"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ── PHOTO MODAL ────────────────────────────────────────────────────────────
export const PhotoModal: React.FC<{
  item: InventoryItem | null;
  onClose: () => void;
}> = ({ item, onClose }) => {
  if (!item?.photo) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
        <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center">
          <h3 className="font-bold text-sm truncate flex-1">{item.name}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white ml-3"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 flex flex-col items-center gap-4">
          <img
            src={item.photo}
            alt={item.name}
            referrerPolicy="no-referrer"
            className="w-full max-h-72 object-contain rounded-xl border border-slate-200 bg-slate-50"
          />
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 border border-slate-300 text-slate-600 text-sm rounded-xl hover:bg-slate-100"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
