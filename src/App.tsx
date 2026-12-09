import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Boxes,
  CalendarDays,
  Camera,
  ChevronDown,
  Download,
  FileSpreadsheet,
  History,
  Menu,
  PieChart,
  Plus,
  Printer,
  RotateCcw,
  Settings,
  ShoppingCart,
  Tag,
  UserCircle,
  Warehouse,
  X,
} from 'lucide-react';
import type {
  CategoryItem,
  HistoryEntry,
  InventoryItem,
  MaintenanceTask,
  MovementPrefill,
  TabId,
  UndoEntry,
} from './types';
import {
  fbDeleteHistory,
  fbDeleteItem,
  fbLoadConfig,
  fbSaveHistory,
  fbSaveItem,
  fbUpdateItemQr,
  subscribeCategories,
  subscribeHistory,
  subscribeItems,
  subscribeMaintenanceTasks,
} from './services/firebase';
import { downloadCSV, formatDateTimeBR, generateQrDataUrl } from './utils/helpers';
import { DashboardTab } from './components/DashboardTab';
import { InventoryTab } from './components/InventoryTab';
import { MovementsTab } from './components/MovementsTab';
import { AgendaTab } from './components/AgendaTab';
import { RestockTab } from './components/RestockTab';
import { FinancialTab } from './components/FinancialTab';
import { HistoryTab } from './components/HistoryTab';
import {
  CategoryManagerModal,
  ConfigModal,
  ItemModal,
  MovementModal,
  OperatorModal,
  PhotoModal,
  QrModal,
  ScannerModal,
} from './components/Modals';

const TAB_TITLES: Record<TabId, string> = {
  dashboard: 'Dashboard & Indicadores',
  inventory: 'Gestão do Estoque de Peças',
  movements: 'Movimentações — Baixa & Entrada Rápida',
  agenda: 'Agenda',
  restock: 'Sugestão de Reposição',
  financial: 'Análise Financeira & Custos',
  history: 'Histórico de Movimentações e OS',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firestore synced state
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [maintenanceTasks, setMaintenanceTasks] = useState<MaintenanceTask[]>([]);
  const [dbStatus, setDbStatus] = useState<'connecting' | 'connected' | 'error'>(
    'connecting'
  );

  // App config & operator
  const [appName, setAppName] = useState('StockMaster Pro');
  const [operatorName, setOperatorName] = useState(
    () => localStorage.getItem('operatorName') || ''
  );
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);

  // Movement prefill when jumping from Agenda
  const [movementPrefill, setMovementPrefill] = useState<MovementPrefill | null>(
    null
  );

  // Modals
  const [operatorModalOpen, setOperatorModalOpen] = useState(false);
  const operatorCallbackRef = useRef<((name: string) => void) | null>(null);

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  const [movementModal, setMovementModal] = useState<{
    open: boolean;
    item: InventoryItem | null;
    type: 'ENTRADA' | 'BAIXA';
  }>({ open: false, item: null, type: 'ENTRADA' });

  const [qrItem, setQrItem] = useState<InventoryItem | null>(null);
  const [photoItem, setPhotoItem] = useState<InventoryItem | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Toast
  const [toast, setToast] = useState<{
    msg: string;
    type: 'success' | 'error';
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  };

  // Subscribe to Firestore
  useEffect(() => {
    let loadedAny = false;
    const markConnected = () => {
      if (!loadedAny) {
        loadedAny = true;
        setDbStatus('connected');
      }
    };
    const handleErr = () => setDbStatus('error');

    const unsubItems = subscribeItems((data) => {
      markConnected();
      setItems(data);
    }, handleErr);
    const unsubHist = subscribeHistory((data) => {
      markConnected();
      setHistory(data);
    }, handleErr);
    const unsubCats = subscribeCategories((data) => {
      markConnected();
      setCategories(data);
    }, handleErr);
    const unsubTasks = subscribeMaintenanceTasks((data) => {
      markConnected();
      setMaintenanceTasks(data);
    }, handleErr);

    fbLoadConfig('appName')
      .then((name) => {
        if (name) {
          setAppName(name);
          document.title = `${name} — Estoque e Agenda de Manutenção`;
        }
      })
      .catch(() => {});

    return () => {
      unsubItems();
      unsubHist();
      unsubCats();
      unsubTasks();
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        setItemModalOpen(false);
        setMovementModal((m) => ({ ...m, open: false }));
        setQrItem(null);
        setPhotoItem(null);
        setScannerOpen(false);
        setCategoryModalOpen(false);
        setConfigModalOpen(false);
        setOperatorModalOpen(false);
        setExportMenuOpen(false);
      } else if (e.key === 'n' || e.key === 'N') {
        setEditingItem(null);
        setItemModalOpen(true);
      } else if (e.key === 'd' || e.key === 'D') setActiveTab('dashboard');
      else if (e.key === 'e' || e.key === 'E') setActiveTab('inventory');
      else if (e.key === 'm' || e.key === 'M') setActiveTab('movements');
      else if (e.key === 'a' || e.key === 'A') setActiveTab('agenda');
      else if (e.key === 'r' || e.key === 'R') setActiveTab('restock');
      else if (e.key === 'f' || e.key === 'F') setActiveTab('financial');
      else if (e.key === 'h' || e.key === 'H') setActiveTab('history');
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const updateOperator = (name: string) => {
    setOperatorName(name);
    localStorage.setItem('operatorName', name);
  };

  const requireOperator = (cb: (name: string) => void) => {
    if (operatorName) {
      cb(operatorName);
    } else {
      operatorCallbackRef.current = cb;
      setOperatorModalOpen(true);
    }
  };

  const handleSaveItem = async (item: InventoryItem, isNew: boolean) => {
    requireOperator(async (opName) => {
      try {
        if (isNew && item.quantity > 0) {
          await fbSaveHistory({
            date: formatDateTimeBR(new Date()),
            type: 'ENTRADA',
            itemName: item.name,
            unit: item.unit,
            quantity: item.quantity,
            unitPrice: item.price,
            os: '',
            equipment: '',
            target: item.suppliers?.[0] || 'Cadastro inicial',
            technician: opName,
            reason: 'Saldo inicial ao cadastrar',
          });
        }
        await fbSaveItem(item);
        setItemModalOpen(false);

        const qr = await generateQrDataUrl(item.sku || item.id);
        if (qr) {
          item.qrCode = qr;
          await fbUpdateItemQr(item.id, qr);
        }

        if (isNew) {
          showToast('Peça cadastrada! QR Code gerado.');
          setQrItem(item);
        } else {
          showToast('Peça atualizada!');
        }
      } catch {
        showToast('Erro ao salvar peça.', 'error');
      }
    });
  };

  const handleDeleteItem = (item: InventoryItem) => {
    if (!window.confirm(`Excluir "${item.name}"? Esta ação não pode ser desfeita.`)) {
      return;
    }
    requireOperator(async (opName) => {
      try {
        await fbSaveHistory({
          date: formatDateTimeBR(new Date()),
          type: 'EXCLUSÃO',
          itemName: item.name,
          unit: item.unit || 'un',
          quantity: item.quantity,
          unitPrice: item.price || 0,
          os: '',
          equipment: '',
          target: '',
          technician: opName,
          reason: 'Item excluído do sistema',
        });
        await fbDeleteItem(item.id);
        showToast('Item removido.');
      } catch {
        showToast('Erro ao excluir item.', 'error');
      }
    });
  };

  const handleConfirmModalMovement = async (payload: {
    item: InventoryItem;
    type: 'ENTRADA' | 'BAIXA';
    qty: number;
    os: string;
    equipment: string;
    target: string;
    reason: string;
    technician: string;
  }) => {
    const { item, type, qty, os, equipment, target, reason, technician } = payload;
    if (qty <= 0) {
      showToast('Informe uma quantidade válida!', 'error');
      return;
    }
    if (type === 'BAIXA' && qty > item.quantity) {
      showToast(
        `Estoque insuficiente! Disponível: ${item.quantity} ${item.unit || 'un'}`,
        'error'
      );
      return;
    }

    const prevQty = item.quantity;
    const nextQty = type === 'ENTRADA' ? prevQty + qty : prevQty - qty;
    try {
      const logId = await fbSaveHistory({
        date: formatDateTimeBR(new Date()),
        type,
        itemName: item.name,
        unit: item.unit || 'un',
        quantity: qty,
        unitPrice: item.price || 0,
        os: type === 'BAIXA' ? os : '',
        equipment: type === 'BAIXA' ? equipment : '',
        target: type === 'ENTRADA' ? target : '',
        technician,
        reason: reason || '—',
      });
      await fbSaveItem({ ...item, quantity: nextQty });
      updateOperator(technician);
      setUndoStack((prev) => [
        ...prev,
        { type: 'movement', itemId: item.id, prevQty, logId },
      ]);
      setMovementModal((m) => ({ ...m, open: false }));
      showToast(
        type === 'ENTRADA'
          ? `Entrada de ${qty} ${item.unit || 'un'} registrada!`
          : `Baixa de ${qty} ${item.unit || 'un'} registrada!`
      );
    } catch {
      showToast('Erro ao registrar movimentação.', 'error');
    }
  };

  const handleUndo = async () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((prev) => prev.slice(0, -1));
    const targetItem = items.find((i) => i.id === last.itemId);
    if (targetItem) {
      await fbSaveItem({ ...targetItem, quantity: last.prevQty });
    }
    if (last.logId) {
      await fbDeleteHistory(last.logId);
    }
    showToast('Última movimentação desfeita!');
  };

  const handleExportStockCSV = () => {
    const header = [
      'Nome',
      'SKU',
      'Categoria',
      'Localização',
      'Qtd',
      'Un',
      'Preço Un',
      'Valor Total',
      'Fornecedores',
      'Validade',
      'Notas',
    ];
    const rows = items.map((i) => [
      i.name,
      i.sku,
      i.category,
      i.location,
      i.quantity,
      i.unit || 'un',
      Number(i.price || 0).toFixed(2),
      Number((i.quantity || 0) * (i.price || 0)).toFixed(2),
      Array.isArray(i.suppliers) ? i.suppliers.join(' | ') : i.supplier || '',
      i.expiryDate || '',
      i.notes || '',
    ]);
    downloadCSV([header, ...rows], 'estoque.csv');
    showToast('Estoque CSV exportado!');
    setExportMenuOpen(false);
  };

  const handleExportHistoryCSV = () => {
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
    showToast('Histórico CSV exportado!');
    setExportMenuOpen(false);
  };

  const pendingTodayOrOverdueCount = maintenanceTasks.filter((t) => {
    if (t.status !== 'PENDENTE') return false;
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;
    return t.date <= today;
  }).length;

  const navItems: {
    id: TabId;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <PieChart className="w-4 h-4" /> },
    { id: 'inventory', label: 'Estoque', icon: <Warehouse className="w-4 h-4" /> },
    {
      id: 'agenda',
      label: 'Agenda',
      icon: <CalendarDays className="w-4 h-4" />,
      badge: pendingTodayOrOverdueCount > 0 ? pendingTodayOrOverdueCount : undefined,
    },
    {
      id: 'movements',
      label: 'Movimentações',
      icon: <ArrowUpDown className="w-4 h-4" />,
    },
    {
      id: 'restock',
      label: 'Reposição',
      icon: <ShoppingCart className="w-4 h-4" />,
    },
    {
      id: 'financial',
      label: 'Financeiro',
      icon: <FileSpreadsheet className="w-4 h-4" />,
    },
    {
      id: 'history',
      label: 'Histórico & OS',
      icon: <History className="w-4 h-4" />,
    },
  ];

  return (
    <div className="min-h-screen md:h-screen flex flex-col md:flex-row bg-slate-100 text-slate-800 overflow-hidden">
      {/* ── SIDEBAR DESKTOP ── */}
      <aside className="hidden md:flex md:w-64 bg-slate-900 text-slate-300 flex-col shrink-0 z-20 h-full no-print">
        <div className="p-5 flex items-center gap-3 border-b border-slate-800">
          <div className="p-2 bg-brand-600 rounded-xl text-white shrink-0">
            <Boxes className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="font-bold text-white text-base leading-tight truncate">
              {appName}
            </h1>
            <span className="text-[11px] text-brand-400 font-medium">
              Manutenção Industrial
            </span>
          </div>
          <button
            type="button"
            onClick={() => setConfigModalOpen(true)}
            title="Configurações"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition shrink-0"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        {/* Operador */}
        <div className="px-4 py-3 border-b border-slate-800 bg-slate-950/40">
          <button
            type="button"
            onClick={() => {
              operatorCallbackRef.current = null;
              setOperatorModalOpen(true);
            }}
            className="text-xs text-slate-300 hover:text-white transition w-full text-left flex items-center gap-2"
          >
            <UserCircle className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="truncate font-medium">
              {operatorName || 'Identificar-se'}
            </span>
          </button>
        </div>

        {/* Navegação */}
        <nav className="p-3 space-y-1 flex-1 overflow-y-auto custom-scrollbar">
          {navItems.map((nav) => {
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-xl transition whitespace-nowrap ${
                  active
                    ? 'bg-brand-600 text-white'
                    : 'hover:bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {nav.icon}
                  <span>{nav.label}</span>
                </span>
                {nav.badge !== undefined && (
                  <span
                    className={`text-xs font-bold tabular-nums px-1.5 py-0.5 rounded ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {nav.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-slate-800 space-y-1">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-xl hover:bg-slate-800 text-emerald-400 hover:text-white transition whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              <span>Scanner QR Code</span>
            </button>
            <button
              type="button"
              onClick={() => setCategoryModalOpen(true)}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white transition whitespace-nowrap"
            >
              <Tag className="w-4 h-4" />
              <span>Categorias</span>
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-800 bg-slate-950/40 flex items-center justify-between text-xs">
          <span className="text-slate-500">Firebase</span>
          <span
            className={`font-medium ${
              dbStatus === 'connected'
                ? 'text-emerald-400'
                : dbStatus === 'error'
                  ? 'text-rose-400'
                  : 'text-amber-400'
            }`}
          >
            {dbStatus === 'connected'
              ? 'Conectado'
              : dbStatus === 'error'
                ? 'Erro'
                : 'Conectando...'}
          </span>
        </div>
      </aside>

      {/* ── DRAWER MOBILE ── */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 h-full bg-slate-900 text-slate-200 flex flex-col p-4 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="font-bold text-white">{appName}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-1 flex-1 overflow-y-auto">
              {navItems.map((nav) => (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(nav.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                    activeTab === nav.id
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {nav.icon}
                    {nav.label}
                  </span>
                  {nav.badge !== undefined && (
                    <span className="text-xs font-bold tabular-nums">
                      {nav.badge}
                    </span>
                  )}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setScannerOpen(true);
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-emerald-400 hover:bg-slate-800"
              >
                <Camera className="w-4 h-4" />
                Scanner QR
              </button>
              <button
                type="button"
                onClick={() => {
                  setCategoryModalOpen(true);
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                <Tag className="w-4 h-4" />
                Categorias
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MAIN WORKSPACE ── */}
      <main className="flex-1 flex flex-col overflow-hidden h-screen md:h-full">
        {/* Header */}
        <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3 shrink-0 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-base md:text-lg font-bold text-slate-900 truncate">
              {TAB_TITLES[activeTab]}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {undoStack.length > 0 && (
              <button
                type="button"
                onClick={handleUndo}
                className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 px-3 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Desfazer</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-3 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ler QR</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Exportar</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {exportMenuOpen && (
                <div className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1.5 min-w-[170px]">
                  <button
                    type="button"
                    onClick={handleExportStockCSV}
                    className="w-full text-left px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-600" />
                    Estoque CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleExportHistoryCSV}
                    className="w-full text-left px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5 text-blue-600" />
                    Histórico CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      window.print();
                    }}
                    className="w-full text-left px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Printer className="w-3.5 h-3.5 text-rose-600" />
                    Imprimir PDF
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setItemModalOpen(true);
              }}
              className="flex items-center gap-1.5 bg-brand-600 hover:bg-brand-700 text-white px-3.5 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Nova Peça</span>
            </button>
          </div>
        </header>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 md:p-5 custom-scrollbar pb-24 md:pb-6">
          {activeTab === 'dashboard' && (
            <DashboardTab
              items={items}
              categories={categories}
              history={history}
              maintenanceTasks={maintenanceTasks}
              onSwitchTab={setActiveTab}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryTab
              items={items}
              categories={categories}
              onOpenNewItem={() => {
                setEditingItem(null);
                setItemModalOpen(true);
              }}
              onEditItem={(item) => {
                setEditingItem(item);
                setItemModalOpen(true);
              }}
              onDeleteItem={handleDeleteItem}
              onOpenMovement={(item, type) =>
                setMovementModal({ open: true, item, type })
              }
              onShowQr={(item) => setQrItem(item)}
              onShowPhoto={(item) => setPhotoItem(item)}
              onShowToast={showToast}
            />
          )}

          {activeTab === 'agenda' && (
            <AgendaTab
              tasks={maintenanceTasks}
              operatorName={operatorName}
              onRequireOperator={requireOperator}
              onShowToast={showToast}
              onJumpToMovement={(prefill) => {
                setMovementPrefill(prefill);
                setActiveTab('movements');
              }}
            />
          )}

          {activeTab === 'movements' && (
            <MovementsTab
              items={items}
              operatorName={operatorName}
              prefill={movementPrefill}
              onClearPrefill={() => setMovementPrefill(null)}
              onUpdateOperator={updateOperator}
              onShowQr={(item) => setQrItem(item)}
              onShowToast={showToast}
              onMovementRecorded={(itemId, prevQty, logId) =>
                setUndoStack((prev) => [
                  ...prev,
                  { type: 'movement', itemId, prevQty, logId },
                ])
              }
            />
          )}

          {activeTab === 'restock' && (
            <RestockTab
              items={items}
              onOpenMovement={(item, type) =>
                setMovementModal({ open: true, item, type })
              }
            />
          )}

          {activeTab === 'financial' && (
            <FinancialTab items={items} history={history} />
          )}

          {activeTab === 'history' && (
            <HistoryTab history={history} onShowToast={showToast} />
          )}
        </div>
      </main>

      {/* ── BOTTOM NAV MOBILE (compacta <= 15% altura) ── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 flex z-30 no-print">
        {(
          [
            { id: 'dashboard', label: 'Início', icon: <PieChart className="w-4 h-4" /> },
            { id: 'inventory', label: 'Estoque', icon: <Warehouse className="w-4 h-4" /> },
            { id: 'agenda', label: 'Agenda', icon: <CalendarDays className="w-4 h-4" /> },
            {
              id: 'movements',
              label: 'Moviment.',
              icon: <ArrowUpDown className="w-4 h-4" />,
            },
          ] as { id: TabId; label: string; icon: React.ReactNode }[]
        ).map((btn) => (
          <button
            key={btn.id}
            type="button"
            onClick={() => setActiveTab(btn.id)}
            className={`flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-[10px] font-semibold ${
              activeTab === btn.id ? 'text-brand-400' : 'text-slate-400'
            }`}
          >
            {btn.icon}
            <span>{btn.label}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-[10px] font-semibold text-slate-400"
        >
          <Menu className="w-4 h-4" />
          <span>Menu</span>
        </button>
      </nav>

      {/* ── MODAIS ── */}
      <OperatorModal
        open={operatorModalOpen}
        initialName={operatorName}
        onClose={() => {
          setOperatorModalOpen(false);
          operatorCallbackRef.current = null;
        }}
        onSave={(name) => {
          updateOperator(name);
          setOperatorModalOpen(false);
          if (operatorCallbackRef.current) {
            const cb = operatorCallbackRef.current;
            operatorCallbackRef.current = null;
            cb(name);
          }
        }}
      />

      <ItemModal
        open={itemModalOpen}
        editingItem={editingItem}
        categories={categories}
        onClose={() => setItemModalOpen(false)}
        onSave={handleSaveItem}
        onShowToast={showToast}
      />

      <MovementModal
        open={movementModal.open}
        item={movementModal.item}
        type={movementModal.type}
        operatorName={operatorName}
        onClose={() => setMovementModal((m) => ({ ...m, open: false }))}
        onConfirm={handleConfirmModalMovement}
      />

      <QrModal item={qrItem} onClose={() => setQrItem(null)} />

      <PhotoModal item={photoItem} onClose={() => setPhotoItem(null)} />

      <ScannerModal
        open={scannerOpen}
        items={items}
        onClose={() => setScannerOpen(false)}
        onMovement={(item, type) =>
          setMovementModal({ open: true, item, type })
        }
        onEdit={(item) => {
          setEditingItem(item);
          setItemModalOpen(true);
        }}
      />

      <CategoryManagerModal
        open={categoryModalOpen}
        categories={categories}
        items={items}
        onClose={() => setCategoryModalOpen(false)}
        onShowToast={showToast}
      />

      <ConfigModal
        open={configModalOpen}
        appName={appName}
        onClose={() => setConfigModalOpen(false)}
        onUpdateAppName={(name) => {
          setAppName(name);
          document.title = `${name} — Estoque e Agenda de Manutenção`;
        }}
        onShowToast={showToast}
      />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-16 md:bottom-6 right-4 md:right-6 z-[999] px-4 py-3 rounded-xl text-xs md:text-sm font-semibold shadow-lg text-white ${
            toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
