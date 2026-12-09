import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  ArrowUpDown,
  Camera,
  Check,
  CheckCircle2,
  MinusCircle,
  PlusCircle,
  QrCode,
  Search,
  Square,
  X,
} from 'lucide-react';
import type { InventoryItem, MovementPrefill } from '../types';
import { formatBRL, formatDateTimeBR } from '../utils/helpers';
import { fbSaveHistory, fbSaveItem } from '../services/firebase';

interface MovementsTabProps {
  items: InventoryItem[];
  operatorName: string;
  prefill?: MovementPrefill | null;
  onClearPrefill?: () => void;
  onUpdateOperator: (name: string) => void;
  onShowQr: (item: InventoryItem) => void;
  onShowToast: (msg: string, type?: 'success' | 'error') => void;
  onMovementRecorded: (itemId: string, prevQty: number, logId: string) => void;
}

export const MovementsTab: React.FC<MovementsTabProps> = ({
  items,
  operatorName,
  prefill,
  onClearPrefill,
  onUpdateOperator,
  onShowQr,
  onShowToast,
  onMovementRecorded,
}) => {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeForm, setActiveForm] = useState<'NONE' | 'BAIXA' | 'ENTRADA'>('NONE');
  const [scannerActive, setScannerActive] = useState(false);

  // Baixa state
  const [baixaQty, setBaixaQty] = useState(1);
  const [baixaOs, setBaixaOs] = useState(prefill?.os || '');
  const [baixaEquip, setBaixaEquip] = useState(prefill?.equipment || '');
  const [baixaTech, setBaixaTech] = useState(operatorName || '');
  const [baixaReason, setBaixaReason] = useState(prefill?.reason || '');
  const [baixaSubmitting, setBaixaSubmitting] = useState(false);

  // Entrada state
  const [entradaQty, setEntradaQty] = useState(1);
  const [entradaSupplierSel, setEntradaSupplierSel] = useState('');
  const [entradaSupplierCustom, setEntradaSupplierCustom] = useState('');
  const [entradaNf, setEntradaNf] = useState('');
  const [entradaTech, setEntradaTech] = useState(operatorName || '');
  const [entradaReason, setEntradaReason] = useState('');
  const [entradaSubmitting, setEntradaSubmitting] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    if (prefill) {
      setBaixaOs(prefill.os || '');
      setBaixaEquip(prefill.equipment || '');
      setBaixaReason(prefill.reason || '');
    }
  }, [prefill]);

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) || null,
    [items, selectedId]
  );

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || (selectedItem && q === selectedItem.name.toLowerCase())) return [];
    return items.filter(
      (i) =>
        (i.name || '').toLowerCase().includes(q) ||
        (i.sku || '').toLowerCase().includes(q) ||
        (i.location || '').toLowerCase().includes(q) ||
        (i.supplier || '').toLowerCase().includes(q) ||
        (Array.isArray(i.suppliers) &&
          i.suppliers.some((s) => s.toLowerCase().includes(q)))
    );
  }, [items, search, selectedItem]);

  const stopScanner = async () => {
    if (scannerRef.current && scannerActive) {
      try {
        await scannerRef.current.stop();
      } catch {
        // ignore
      }
    }
    setScannerActive(false);
  };

  const toggleScanner = async () => {
    if (scannerActive) {
      await stopScanner();
      return;
    }
    setScannerActive(true);
    setTimeout(async () => {
      try {
        if (!scannerRef.current) {
          scannerRef.current = new Html5Qrcode('mov-reader-react');
        }
        await scannerRef.current.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            const found = items.find(
              (i) =>
                (i.sku && i.sku.toLowerCase() === decodedText.toLowerCase()) ||
                i.id === decodedText
            );
            if (found) {
              stopScanner();
              handleSelectItem(found);
              onShowToast(`Peça encontrada: ${found.name}`);
            } else {
              onShowToast(`Código não encontrado: ${decodedText}`, 'error');
            }
          },
          () => {}
        );
      } catch {
        onShowToast('Não foi possível acessar a câmera.', 'error');
        setScannerActive(false);
      }
    }, 100);
  };

  const handleSelectItem = (item: InventoryItem) => {
    setSelectedId(item.id);
    setSearch(item.name);
    setActiveForm(prefill ? 'BAIXA' : 'NONE');
    setBaixaQty(1);
    setBaixaTech(operatorName || '');
    setEntradaQty(1);
    setEntradaTech(operatorName || '');
  };

  const handleClearSelection = () => {
    setSelectedId(null);
    setSearch('');
    setActiveForm('NONE');
    stopScanner();
    onClearPrefill?.();
  };

  const handleConfirmBaixa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;

    if (baixaQty <= 0) {
      onShowToast('Informe a quantidade!', 'error');
      return;
    }
    if (baixaQty > selectedItem.quantity) {
      onShowToast(
        `Estoque insuficiente! Disponível: ${selectedItem.quantity} ${
          selectedItem.unit || 'un'
        }`,
        'error'
      );
      return;
    }
    if (!baixaOs.trim() || !baixaEquip.trim() || !baixaTech.trim()) {
      onShowToast('Preencha OS, equipamento e responsável!', 'error');
      return;
    }

    setBaixaSubmitting(true);
    try {
      const prevQty = selectedItem.quantity;
      const updated: InventoryItem = {
        ...selectedItem,
        quantity: prevQty - baixaQty,
      };
      const logId = await fbSaveHistory({
        date: formatDateTimeBR(new Date()),
        type: 'BAIXA',
        itemName: selectedItem.name,
        unit: selectedItem.unit || 'un',
        quantity: baixaQty,
        unitPrice: selectedItem.price || 0,
        os: baixaOs.trim(),
        equipment: baixaEquip.trim(),
        target: '',
        technician: baixaTech.trim(),
        reason: baixaReason.trim() || '—',
      });
      await fbSaveItem(updated);
      onUpdateOperator(baixaTech.trim());
      onMovementRecorded(selectedItem.id, prevQty, logId);
      setActiveForm('NONE');
      onClearPrefill?.();
      onShowToast(
        `Baixa de ${baixaQty} ${selectedItem.unit || 'un'} registrada! OS: ${baixaOs.trim()}`
      );
    } catch {
      onShowToast('Erro ao registrar baixa. Tente novamente.', 'error');
    } finally {
      setBaixaSubmitting(false);
    }
  };

  const handleConfirmEntrada = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;

    if (entradaQty <= 0) {
      onShowToast('Informe a quantidade!', 'error');
      return;
    }
    if (!entradaTech.trim()) {
      onShowToast('Informe o responsável!', 'error');
      return;
    }

    setEntradaSubmitting(true);
    try {
      const prevQty = selectedItem.quantity;
      const supplier =
        entradaSupplierSel === '__outro__'
          ? entradaSupplierCustom.trim()
          : entradaSupplierSel;

      const updatedSuppliers = Array.isArray(selectedItem.suppliers)
        ? [...selectedItem.suppliers]
        : [];
      if (supplier && !updatedSuppliers.includes(supplier)) {
        updatedSuppliers.push(supplier);
      }

      const updated: InventoryItem = {
        ...selectedItem,
        quantity: prevQty + entradaQty,
        suppliers: updatedSuppliers,
        supplier: updatedSuppliers[0] || selectedItem.supplier || '',
      };

      const logId = await fbSaveHistory({
        date: formatDateTimeBR(new Date()),
        type: 'ENTRADA',
        itemName: selectedItem.name,
        unit: selectedItem.unit || 'un',
        quantity: entradaQty,
        unitPrice: selectedItem.price || 0,
        os: '',
        equipment: '',
        target: supplier
          ? `${entradaNf ? entradaNf + ' — ' : ''}${supplier}`
          : entradaNf || '—',
        technician: entradaTech.trim(),
        reason: entradaReason.trim() || '—',
      });

      await fbSaveItem(updated);
      onUpdateOperator(entradaTech.trim());
      onMovementRecorded(selectedItem.id, prevQty, logId);
      setActiveForm('NONE');
      onShowToast(`Entrada de ${entradaQty} ${selectedItem.unit || 'un'} registrada!`);
    } catch {
      onShowToast('Erro ao registrar entrada. Tente novamente.', 'error');
    } finally {
      setEntradaSubmitting(false);
    }
  };

  const suppliersForSelected = useMemo(() => {
    if (!selectedItem) return [];
    if (Array.isArray(selectedItem.suppliers) && selectedItem.suppliers.length) {
      return selectedItem.suppliers;
    }
    return selectedItem.supplier ? [selectedItem.supplier] : [];
  }, [selectedItem]);

  return (
    <section className="max-w-2xl mx-auto space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
          <ArrowUpDown className="w-4 h-4 text-amber-500" />
          Movimentações Rápidas
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Escaneie o QR Code da etiqueta ou busque por nome, SKU, local ou fornecedor.
        </p>
        {prefill && (prefill.os || prefill.equipment) && (
          <div className="mt-3 p-2.5 rounded-lg bg-brand-50 border border-brand-200 text-xs text-brand-900 flex items-center justify-between gap-2">
            <span>
              Vínculo da Agenda ativo:{' '}
              <strong>{prefill.equipment || prefill.os}</strong>
            </span>
            <button
              type="button"
              onClick={() => onClearPrefill?.()}
              className="text-brand-700 hover:underline font-semibold"
            >
              Limpar
            </button>
          </div>
        )}
      </div>

      {/* Scanner + Busca */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <button
          type="button"
          onClick={toggleScanner}
          className={`w-full flex items-center justify-center gap-2 py-3 text-white font-semibold rounded-xl transition text-sm ${
            scannerActive
              ? 'bg-slate-700 hover:bg-slate-800'
              : 'bg-slate-900 hover:bg-slate-800'
          }`}
        >
          {scannerActive ? (
            <>
              <Square className="w-4 h-4 text-rose-400" />
              Parar Scanner
            </>
          ) : (
            <>
              <Camera className="w-4 h-4" />
              Escanear QR Code da Etiqueta
            </>
          )}
        </button>

        {scannerActive && (
          <div
            id="mov-reader-react"
            className="overflow-hidden rounded-xl border-2 border-brand-300 bg-slate-900 min-h-[240px]"
          />
        )}

        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-slate-200" />
          <span className="text-xs text-slate-400 font-medium">
            ou busque manualmente
          </span>
          <div className="flex-1 h-px bg-slate-200" />
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (selectedId) setSelectedId(null);
            }}
            placeholder="Nome, SKU, localização, fornecedor..."
            className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          {(search || selectedItem) && (
            <button
              type="button"
              onClick={handleClearSelection}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
              title="Limpar"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {search.trim() && !selectedItem && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden max-h-72 overflow-y-auto custom-scrollbar divide-y divide-slate-100">
            {searchResults.length === 0 ? (
              <div className="p-4 text-center text-slate-400 text-sm">
                Nenhum item encontrado para &ldquo;{search}&rdquo;
              </div>
            ) : (
              searchResults.map((item) => {
                const isOut = item.quantity === 0;
                const isLow = item.quantity <= item.minStock;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectItem(item)}
                    className="w-full text-left flex items-center justify-between gap-3 px-4 py-3 hover:bg-brand-50 transition"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 text-sm truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        {item.sku || '—'} · {item.location || '—'}
                      </p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <span
                        className={`text-xs font-semibold ${
                          isOut
                            ? 'text-rose-700'
                            : isLow
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {isOut ? 'Esgotado' : isLow ? 'Baixo' : 'OK'}
                      </span>
                      <div className="text-xs font-bold text-slate-800">
                        {item.quantity} {item.unit || 'un'}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Estado Vazio */}
      {!selectedItem && (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
          <QrCode className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="font-bold text-slate-700 text-base">Nenhum item selecionado</p>
          <p className="text-slate-400 text-sm mt-1">
            Escaneie a etiqueta QR Code ou use o campo de busca acima para encontrar uma peça.
          </p>
        </div>
      )}

      {/* Item Selecionado */}
      {selectedItem && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-slate-600 text-xs flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Item Selecionado
            </h4>
            <button
              type="button"
              onClick={handleClearSelection}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Trocar item
            </button>
          </div>

          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-lg leading-tight">
                {selectedItem.name}
              </h3>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                {selectedItem.sku || selectedItem.id} · {selectedItem.location || '—'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onShowQr(selectedItem)}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0"
              title="Ver QR Code"
            >
              <QrCode className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs border-y border-slate-100 py-3 tabular-nums">
            <div>
              <span className="text-slate-400 block">Disponível</span>
              <span className="font-bold text-slate-900 text-base">
                {selectedItem.quantity} {selectedItem.unit || 'un'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Estoque Mínimo</span>
              <span className="font-semibold text-slate-700 text-sm">
                {selectedItem.minStock} {selectedItem.unit || 'un'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Valor Unitário</span>
              <span className="font-semibold text-emerald-700 text-sm">
                {formatBRL(selectedItem.price || 0)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={selectedItem.quantity === 0}
              onClick={() => setActiveForm('BAIXA')}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-sm transition ${
                selectedItem.quantity === 0
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'bg-rose-600 hover:bg-rose-700 text-white'
              }`}
            >
              <MinusCircle className="w-4 h-4" />
              Dar Baixa / OS
            </button>
            <button
              type="button"
              onClick={() => setActiveForm('ENTRADA')}
              className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition"
            >
              <PlusCircle className="w-4 h-4" />
              Dar Entrada
            </button>
          </div>
        </div>
      )}

      {/* Formulário de Baixa */}
      {selectedItem && activeForm === 'BAIXA' && (
        <form
          onSubmit={handleConfirmBaixa}
          className="bg-white rounded-xl border border-rose-200 overflow-hidden"
        >
          <div className="bg-rose-600 px-5 py-3 text-white">
            <h4 className="font-bold text-sm">Dar Baixa / Ordem de Serviço</h4>
            <p className="text-rose-100 text-xs">
              Máximo disponível: {selectedItem.quantity} {selectedItem.unit || 'un'}
            </p>
          </div>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantidade *
                </label>
                <input
                  type="number"
                  min={1}
                  max={selectedItem.quantity}
                  required
                  value={baixaQty}
                  onChange={(e) => setBaixaQty(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nº da OS *
                </label>
                <input
                  type="text"
                  required
                  value={baixaOs}
                  onChange={(e) => setBaixaOs(e.target.value)}
                  placeholder="Ex: OS-2026-889"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Equipamento *
                </label>
                <input
                  type="text"
                  required
                  value={baixaEquip}
                  onChange={(e) => setBaixaEquip(e.target.value)}
                  placeholder="Ex: Chiller 02"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Responsável *
                </label>
                <input
                  type="text"
                  required
                  value={baixaTech}
                  onChange={(e) => setBaixaTech(e.target.value)}
                  placeholder="Seu nome completo"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observação / Motivo
                </label>
                <input
                  type="text"
                  value={baixaReason}
                  onChange={(e) => setBaixaReason(e.target.value)}
                  placeholder="Substituição preventiva..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setActiveForm('NONE')}
                className="flex-1 py-2.5 border border-slate-300 text-slate-600 font-medium text-sm rounded-xl hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={baixaSubmitting}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                {baixaSubmitting ? 'Registrando...' : 'Confirmar Baixa'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Formulário de Entrada */}
      {selectedItem && activeForm === 'ENTRADA' && (
        <form
          onSubmit={handleConfirmEntrada}
          className="bg-white rounded-xl border border-emerald-200 overflow-hidden"
        >
          <div className="bg-emerald-600 px-5 py-3 text-white">
            <h4 className="font-bold text-sm">Dar Entrada / Reposição</h4>
            <p className="text-emerald-100 text-xs">
              Registra recebimento de material no estoque
            </p>
          </div>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantidade Recebida *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={entradaQty}
                  onChange={(e) => setEntradaQty(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nota Fiscal / Referência
                </label>
                <input
                  type="text"
                  value={entradaNf}
                  onChange={(e) => setEntradaNf(e.target.value)}
                  placeholder="Ex: NF-55421"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Fornecedor
              </label>
              <select
                value={entradaSupplierSel}
                onChange={(e) => setEntradaSupplierSel(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm mb-2"
              >
                <option value="">Selecionar fornecedor existente...</option>
                {suppliersForSelected.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
                <option value="__outro__">+ Outro fornecedor</option>
              </select>
              {entradaSupplierSel === '__outro__' && (
                <input
                  type="text"
                  value={entradaSupplierCustom}
                  onChange={(e) => setEntradaSupplierCustom(e.target.value)}
                  placeholder="Nome do novo fornecedor..."
                  className="w-full px-3 py-2 bg-slate-50 border border-emerald-300 rounded-xl text-sm"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Responsável *
                </label>
                <input
                  type="text"
                  required
                  value={entradaTech}
                  onChange={(e) => setEntradaTech(e.target.value)}
                  placeholder="Seu nome completo"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observação
                </label>
                <input
                  type="text"
                  value={entradaReason}
                  onChange={(e) => setEntradaReason(e.target.value)}
                  placeholder="Compra programada..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setActiveForm('NONE')}
                className="flex-1 py-2.5 border border-slate-300 text-slate-600 font-medium text-sm rounded-xl hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={entradaSubmitting}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                {entradaSubmitting ? 'Registrando...' : 'Confirmar Entrada'}
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
};
