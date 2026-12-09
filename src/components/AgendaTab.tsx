import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  PackageMinus,
  Pencil,
  Plus,
  Printer,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  MaintenancePriority,
  MaintenanceRecurrence,
  MaintenanceStatus,
  MaintenanceTask,
  MaintenanceTaskType,
  MovementPrefill,
} from '../types';
import {
  addMonthsToISO,
  diffDaysFromToday,
  downloadCSV,
  formatDateTimeBR,
  formatISODateBR,
  getTodayISO,
  toISODate,
} from '../utils/helpers';
import {
  fbDeleteMaintenanceTask,
  fbSaveMaintenanceTask,
  fbSaveMaintenanceTasksBatch,
  fbUpdateMaintenanceTask,
} from '../services/firebase';

interface AgendaTabProps {
  tasks: MaintenanceTask[];
  operatorName: string;
  onRequireOperator: (cb: (name: string) => void) => void;
  onShowToast: (msg: string, type?: 'success' | 'error') => void;
  onJumpToMovement: (prefill: MovementPrefill) => void;
}

type StatusFilter =
  | 'ALL'
  | 'PENDENTE'
  | 'ATRASADO'
  | 'REALIZADO'
  | 'HOJE'
  | 'PROXIMOS_7';

type TypeFilter = 'ALL' | MaintenanceTaskType;
type DateScope = 'CALENDAR_MONTH' | 'ALL_DATES' | 'CUSTOM_RANGE';
type SortOption = 'DATE_ASC' | 'DATE_DESC' | 'PRIORITY' | 'TITLE_ASC';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const RECURRENCE_LABELS: Record<MaintenanceRecurrence, string> = {
  UNICA: 'Única',
  MENSAL: 'Mensal',
  TRIMESTRAL: 'Trimestral',
  SEMESTRAL: 'Semestral',
  ANUAL: 'Anual',
};

const RECURRENCE_MONTHS: Record<MaintenanceRecurrence, number> = {
  UNICA: 0,
  MENSAL: 1,
  TRIMESTRAL: 3,
  SEMESTRAL: 6,
  ANUAL: 12,
};

const PRIORITY_LABELS: Record<MaintenancePriority, string> = {
  NORMAL: 'Normal',
  ALTA: 'Alta',
  CRITICA: 'Crítica',
};

export const AgendaTab: React.FC<AgendaTabProps> = ({
  tasks,
  operatorName,
  onRequireOperator,
  onShowToast,
  onJumpToMovement,
}) => {
  const todayISO = getTodayISO();
  const now = new Date();

  const [viewYear, setViewYear] = useState<number>(now.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(now.getMonth()); // 0..11
  const [selectedDayISO, setSelectedDayISO] = useState<string>(todayISO);

  // Filters for list below calendar
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [dateScope, setDateScope] = useState<DateScope>('CALENDAR_MONTH');
  const [customStart, setCustomStart] = useState<string>(todayISO);
  const [customEnd, setCustomEnd] = useState<string>(addMonthsToISO(todayISO, 1));
  const [sortBy, setSortBy] = useState<SortOption>('DATE_ASC');

  // Modal state
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingTask, setEditingTask] = useState<MaintenanceTask | null>(null);
  const [formTitle, setFormTitle] = useState<string>('');
  const [formEquipment, setFormEquipment] = useState<string>('');
  const [formType, setFormType] = useState<MaintenanceTaskType>('PREVENTIVA');
  const [formRecurrence, setFormRecurrence] = useState<MaintenanceRecurrence>('ANUAL');
  const [formDate, setFormDate] = useState<string>(todayISO);
  const [formPriority, setFormPriority] = useState<MaintenancePriority>('NORMAL');
  const [formResponsible, setFormResponsible] = useState<string>(operatorName || '');
  const [formOsNumber, setFormOsNumber] = useState<string>('');
  const [formStatus, setFormStatus] = useState<MaintenanceStatus>('PENDENTE');
  const [formNotes, setFormNotes] = useState<string>('');
  const [generateOccurrences, setGenerateOccurrences] = useState<number>(1);
  const [extraDates, setExtraDates] = useState<string[]>([]);
  const [extraDateDraft, setExtraDateDraft] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const monthKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  // Helper: derived overdue state
  const isTaskOverdue = (t: MaintenanceTask) =>
    t.status === 'PENDENTE' && t.date < todayISO;

  // Map tasks by date YYYY-MM-DD
  const tasksByDate = useMemo(() => {
    const map: Record<string, MaintenanceTask[]> = {};
    tasks.forEach((t) => {
      if (!t.date) return;
      if (!map[t.date]) map[t.date] = [];
      map[t.date].push(t);
    });
    return map;
  }, [tasks]);

  // Daily & Month Overview KPIs
  const metrics = useMemo(() => {
    const todayTasks = tasks.filter((t) => t.date === todayISO);
    const todayPending = todayTasks.filter((t) => t.status === 'PENDENTE');
    const overdue = tasks.filter((t) => t.status === 'PENDENTE' && t.date < todayISO);
    const next7 = tasks.filter((t) => {
      if (t.status !== 'PENDENTE') return false;
      const diff = diffDaysFromToday(t.date);
      return diff >= 0 && diff <= 7;
    });

    const monthTasks = tasks.filter((t) => (t.date || '').startsWith(monthKey));
    const monthPending = monthTasks.filter((t) => t.status === 'PENDENTE');
    const monthDone = monthTasks.filter((t) => t.status === 'REALIZADO');
    const monthRate =
      monthTasks.length > 0
        ? Math.round((monthDone.length / monthTasks.length) * 100)
        : 0;

    return {
      todayTasks,
      todayPending,
      overdue,
      next7,
      monthTasks,
      monthPending,
      monthDone,
      monthRate,
    };
  }, [tasks, todayISO, monthKey]);

  // Urgent daily focus list (overdue + today pending)
  const urgentDailyTasks = useMemo(() => {
    return [...metrics.overdue, ...metrics.todayPending].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
  }, [metrics.overdue, metrics.todayPending]);

  // Build calendar cells for current viewMonth & viewYear (6 rows x 7 cols = 42 cells)
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDayOfMonth.getDay(); // 0=Sun..6=Sat
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

    const cells: {
      iso: string;
      dayNum: number;
      inCurrentMonth: boolean;
    }[] = [];

    // Leading days from previous month
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const dateObj = new Date(viewYear, viewMonth - 1, d);
      cells.push({
        iso: toISODate(dateObj),
        dayNum: d,
        inCurrentMonth: false,
      });
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(viewYear, viewMonth, d);
      cells.push({
        iso: toISODate(dateObj),
        dayNum: d,
        inCurrentMonth: true,
      });
    }

    // Trailing days to complete 35 or 42 grid
    const totalCells = cells.length <= 35 ? 35 : 42;
    let nextDay = 1;
    while (cells.length < totalCells) {
      const dateObj = new Date(viewYear, viewMonth + 1, nextDay);
      cells.push({
        iso: toISODate(dateObj),
        dayNum: nextDay,
        inCurrentMonth: false,
      });
      nextDay++;
    }

    return cells;
  }, [viewYear, viewMonth]);

  // Selected day tasks
  const selectedDayTasks = useMemo(() => {
    return (tasksByDate[selectedDayISO] || []).slice().sort((a, b) => {
      if (a.status !== b.status) return a.status === 'PENDENTE' ? -1 : 1;
      return a.title.localeCompare(b.title);
    });
  }, [tasksByDate, selectedDayISO]);

  // Filtered list below the calendar
  const filteredTasks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const list = tasks.filter((t) => {
      // Search
      const matchSearch =
        !q ||
        (t.title || '').toLowerCase().includes(q) ||
        (t.equipment || '').toLowerCase().includes(q) ||
        (t.responsible || '').toLowerCase().includes(q) ||
        (t.osNumber || '').toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q);

      if (!matchSearch) return false;

      // Type filter
      if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;

      // Status filter
      if (statusFilter === 'PENDENTE' && t.status !== 'PENDENTE') return false;
      if (statusFilter === 'REALIZADO' && t.status !== 'REALIZADO') return false;
      if (statusFilter === 'ATRASADO' && !isTaskOverdue(t)) return false;
      if (statusFilter === 'HOJE' && t.date !== todayISO) return false;
      if (statusFilter === 'PROXIMOS_7') {
        const diff = diffDaysFromToday(t.date);
        if (diff < 0 || diff > 7) return false;
      }

      // Date scope filter (skip month scope when user explicitly picks HOJE / PROXIMOS_7 / ATRASADO if they want cross-month visibility, OR keep scope consistent when ALL/PENDENTE/REALIZADO)
      if (
        dateScope === 'CALENDAR_MONTH' &&
        statusFilter !== 'HOJE' &&
        statusFilter !== 'PROXIMOS_7' &&
        statusFilter !== 'ATRASADO'
      ) {
        if (!(t.date || '').startsWith(monthKey)) return false;
      } else if (dateScope === 'CUSTOM_RANGE') {
        if (customStart && t.date < customStart) return false;
        if (customEnd && t.date > customEnd) return false;
      }

      return true;
    });

    // Sorting
    const prioWeight: Record<MaintenancePriority, number> = {
      CRITICA: 3,
      ALTA: 2,
      NORMAL: 1,
    };

    return list.sort((a, b) => {
      if (sortBy === 'DATE_ASC') return (a.date || '').localeCompare(b.date || '');
      if (sortBy === 'DATE_DESC') return (b.date || '').localeCompare(a.date || '');
      if (sortBy === 'TITLE_ASC') return (a.title || '').localeCompare(b.title || '');
      if (sortBy === 'PRIORITY') {
        const aOver = isTaskOverdue(a) ? 1 : 0;
        const bOver = isTaskOverdue(b) ? 1 : 0;
        if (aOver !== bOver) return bOver - aOver;
        if (a.status !== b.status) return a.status === 'PENDENTE' ? -1 : 1;
        const pw = (prioWeight[b.priority] || 1) - (prioWeight[a.priority] || 1);
        if (pw !== 0) return pw;
        return (a.date || '').localeCompare(b.date || '');
      }
      return 0;
    });
  }, [
    tasks,
    searchTerm,
    typeFilter,
    statusFilter,
    dateScope,
    monthKey,
    customStart,
    customEnd,
    sortBy,
    todayISO,
  ]);

  // Dynamic totals for the filtered list ("totalizando totais por ordem e status")
  const listTotals = useMemo(() => {
    const total = filteredTasks.length;
    const pending = filteredTasks.filter((t) => t.status === 'PENDENTE').length;
    const overdue = filteredTasks.filter((t) => isTaskOverdue(t)).length;
    const done = filteredTasks.filter((t) => t.status === 'REALIZADO').length;
    const preventivas = filteredTasks.filter((t) => t.type === 'PREVENTIVA').length;
    const esporadicas = filteredTasks.filter((t) => t.type === 'ESPORADICA').length;
    const completionPct = total > 0 ? Math.round((done / total) * 100) : 0;

    return {
      total,
      pending,
      overdue,
      done,
      preventivas,
      esporadicas,
      completionPct,
    };
  }, [filteredTasks, todayISO]);

  // Month Navigation
  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const t = new Date();
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedDayISO(todayISO);
  };

  const handleSelectCalendarDay = (iso: string) => {
    setSelectedDayISO(iso);
    const [y, m] = iso.split('-').map(Number);
    if (y !== viewYear || m - 1 !== viewMonth) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
  };

  // Open Create / Edit Modal
  const openNewTaskModal = (prefillDate?: string) => {
    setEditingTask(null);
    setFormTitle('');
    setFormEquipment('');
    setFormType('PREVENTIVA');
    setFormRecurrence('ANUAL');
    setFormDate(prefillDate || selectedDayISO || todayISO);
    setFormPriority('NORMAL');
    setFormResponsible(operatorName || '');
    setFormOsNumber('');
    setFormStatus('PENDENTE');
    setFormNotes('');
    setGenerateOccurrences(1);
    setExtraDates([]);
    setExtraDateDraft('');
    setModalOpen(true);
  };

  const openEditTaskModal = (task: MaintenanceTask) => {
    setEditingTask(task);
    setFormTitle(task.title || '');
    setFormEquipment(task.equipment || '');
    setFormType(task.type || 'PREVENTIVA');
    setFormRecurrence(task.recurrence || 'UNICA');
    setFormDate(task.date || todayISO);
    setFormPriority(task.priority || 'NORMAL');
    setFormResponsible(task.responsible || '');
    setFormOsNumber(task.osNumber || '');
    setFormStatus(task.status || 'PENDENTE');
    setFormNotes(task.notes || '');
    setGenerateOccurrences(1);
    setExtraDates([]);
    setExtraDateDraft('');
    setModalOpen(true);
  };

  const handleAddExtraDate = () => {
    if (!extraDateDraft) return;
    if (extraDateDraft === formDate || extraDates.includes(extraDateDraft)) {
      onShowToast('Esta data já está incluída.', 'error');
      return;
    }
    setExtraDates((prev) => [...prev, extraDateDraft].sort());
    setExtraDateDraft('');
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = formTitle.trim();
    if (!title) {
      onShowToast('Informe o nome da atividade!', 'error');
      return;
    }
    if (!formDate) {
      onShowToast('Informe a data da atividade!', 'error');
      return;
    }

    onRequireOperator(async (opName) => {
      setSubmitting(true);
      try {
        if (editingTask) {
          const patch: Partial<Omit<MaintenanceTask, 'id'>> = {
            title,
            equipment: formEquipment.trim(),
            type: formType,
            recurrence: formRecurrence,
            date: formDate,
            priority: formPriority,
            responsible: formResponsible.trim() || opName,
            osNumber: formOsNumber.trim(),
            status: formStatus,
            notes: formNotes.trim(),
          };
          if (formStatus === 'REALIZADO' && editingTask.status !== 'REALIZADO') {
            patch.completedAt = formatDateTimeBR(new Date());
            patch.completedBy = opName;
          } else if (formStatus === 'PENDENTE') {
            patch.completedAt = '';
            patch.completedBy = '';
          }
          await fbUpdateMaintenanceTask(editingTask.id, patch);
          onShowToast('Atividade atualizada!');
        } else {
          // Build list of dates to create
          const dateSet = new Set<string>([formDate, ...extraDates]);
          const stepMonths = RECURRENCE_MONTHS[formRecurrence];
          if (stepMonths > 0 && generateOccurrences > 1) {
            for (let i = 1; i < generateOccurrences; i++) {
              dateSet.add(addMonthsToISO(formDate, stepMonths * i));
            }
          }
          const datesToCreate = Array.from(dateSet).sort();
          const nowStamp = formatDateTimeBR(new Date());

          const payloads: Omit<MaintenanceTask, 'id'>[] = datesToCreate.map((d) => ({
            title,
            equipment: formEquipment.trim(),
            type: formType,
            recurrence: formRecurrence,
            date: d,
            status: formStatus,
            priority: formPriority,
            responsible: formResponsible.trim() || opName,
            osNumber: formOsNumber.trim(),
            notes: formNotes.trim(),
            completedAt: formStatus === 'REALIZADO' ? nowStamp : '',
            completedBy: formStatus === 'REALIZADO' ? opName : '',
            createdAt: nowStamp,
          }));

          if (payloads.length === 1) {
            await fbSaveMaintenanceTask(payloads[0]);
            onShowToast('Atividade adicionada na agenda!');
          } else {
            await fbSaveMaintenanceTasksBatch(payloads);
            onShowToast(`${payloads.length} ocorrências agendadas com sucesso!`);
          }
        }

        // Move calendar focus to saved date
        const [y, m] = formDate.split('-').map(Number);
        setViewYear(y);
        setViewMonth(m - 1);
        setSelectedDayISO(formDate);
        setModalOpen(false);
      } catch (err) {
        console.error(err);
        onShowToast('Erro ao salvar atividade. Verifique a conexão.', 'error');
      } finally {
        setSubmitting(false);
      }
    });
  };

  // Toggle status (Pendente <-> Realizado)
  const handleToggleStatus = (task: MaintenanceTask, scheduleNext = false) => {
    onRequireOperator(async (opName) => {
      try {
        const nextStatus: MaintenanceStatus =
          task.status === 'REALIZADO' ? 'PENDENTE' : 'REALIZADO';

        await fbUpdateMaintenanceTask(task.id, {
          status: nextStatus,
          completedAt: nextStatus === 'REALIZADO' ? formatDateTimeBR(new Date()) : '',
          completedBy: nextStatus === 'REALIZADO' ? opName : '',
        });

        if (
          nextStatus === 'REALIZADO' &&
          scheduleNext &&
          task.recurrence &&
          task.recurrence !== 'UNICA'
        ) {
          const months = RECURRENCE_MONTHS[task.recurrence];
          const nextDate = addMonthsToISO(task.date, months);
          await fbSaveMaintenanceTask({
            title: task.title,
            equipment: task.equipment || '',
            type: task.type,
            recurrence: task.recurrence,
            date: nextDate,
            status: 'PENDENTE',
            priority: task.priority || 'NORMAL',
            responsible: task.responsible || opName,
            osNumber: '',
            notes: task.notes || '',
            completedAt: '',
            completedBy: '',
            createdAt: formatDateTimeBR(new Date()),
          });
          onShowToast(
            `Concluída e próxima ${RECURRENCE_LABELS[task.recurrence].toLowerCase()} agendada para ${formatISODateBR(nextDate)}!`
          );
        } else {
          onShowToast(
            nextStatus === 'REALIZADO'
              ? 'Atividade confirmada como realizada!'
              : 'Atividade reaberta como pendente.'
          );
        }
      } catch (err) {
        console.error(err);
        onShowToast('Erro ao atualizar status.', 'error');
      }
    });
  };

  const handleDeleteTask = async (task: MaintenanceTask) => {
    if (!window.confirm(`Excluir "${task.title}" (${formatISODateBR(task.date)})?`)) return;
    try {
      await fbDeleteMaintenanceTask(task.id);
      onShowToast('Atividade removida da agenda.');
    } catch (err) {
      console.error(err);
      onShowToast('Erro ao excluir atividade.', 'error');
    }
  };

  const handleExportAgendaCSV = () => {
    const header = [
      'Ordem',
      'Data',
      'Atividade',
      'Equipamento',
      'Tipo',
      'Recorrência',
      'Prioridade',
      'Status',
      'Responsável',
      'OS',
      'Concluído Em',
      'Observações',
    ];
    const rows = filteredTasks.map((t, idx) => [
      String(idx + 1).padStart(2, '0'),
      formatISODateBR(t.date),
      t.title,
      t.equipment || '',
      t.type === 'PREVENTIVA' ? 'Preventiva' : 'Esporádica',
      RECURRENCE_LABELS[t.recurrence || 'UNICA'],
      PRIORITY_LABELS[t.priority || 'NORMAL'],
      t.status === 'REALIZADO'
        ? 'Realizado'
        : isTaskOverdue(t)
          ? 'Atrasado'
          : 'Pendente',
      t.responsible || '',
      t.osNumber || '',
      t.completedAt || '',
      t.notes || '',
    ]);
    downloadCSV([header, ...rows], `agenda-manutencao-${monthKey}.csv`);
    onShowToast('Agenda exportada em CSV!');
  };

  const getRelativeDayLabel = (task: MaintenanceTask) => {
    const diff = diffDaysFromToday(task.date);
    if (task.status === 'REALIZADO') {
      return { text: 'Concluída', cls: 'text-emerald-700' };
    }
    if (diff < 0) {
      return {
        text: `Atrasada ${Math.abs(diff)}d`,
        cls: 'text-rose-700 font-semibold',
      };
    }
    if (diff === 0) {
      return { text: 'Hoje', cls: 'text-amber-700 font-semibold' };
    }
    if (diff === 1) {
      return { text: 'Amanhã', cls: 'text-brand-700 font-medium' };
    }
    return { text: `Em ${diff}d`, cls: 'text-slate-500' };
  };

  const renderStatusBadge = (task: MaintenanceTask) => {
    if (task.status === 'REALIZADO') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Realizado
        </span>
      );
    }
    if (isTaskOverdue(task)) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5" />
          Atrasado
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5" />
        Pendente
      </span>
    );
  };

  return (
    <section className="space-y-5">
      {/* ── 1. RESUMO DIÁRIO & DO MÊS ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('HOJE');
            setSelectedDayISO(todayISO);
          }}
          className="text-left bg-white p-4 rounded-xl border border-slate-200 hover:border-brand-300 transition flex items-center justify-between gap-3 cursor-pointer"
        >
          <div>
            <p className="text-xs font-medium text-slate-500">Para Hoje</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
              {metrics.todayPending.length}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {metrics.todayTasks.length} total no dia
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
            <CalendarIcon className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('ATRASADO')}
          className={`text-left bg-white p-4 rounded-xl border transition flex items-center justify-between gap-3 cursor-pointer ${
            metrics.overdue.length > 0
              ? 'border-rose-300 hover:border-rose-400'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div>
            <p className="text-xs font-medium text-slate-500">Atrasadas</p>
            <p
              className={`text-2xl font-bold tabular-nums mt-0.5 ${
                metrics.overdue.length > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {metrics.overdue.length}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {metrics.overdue.length > 0 ? 'Requer atenção' : 'Tudo em dia'}
            </p>
          </div>
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              metrics.overdue.length > 0
                ? 'bg-rose-50 text-rose-600'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setDateScope('CALENDAR_MONTH');
            setStatusFilter('PENDENTE');
          }}
          className="text-left bg-white p-4 rounded-xl border border-slate-200 hover:border-amber-300 transition flex items-center justify-between gap-3 cursor-pointer"
        >
          <div>
            <p className="text-xs font-medium text-slate-500">
              Pendentes em {MONTH_NAMES[viewMonth]}
            </p>
            <p className="text-2xl font-bold text-amber-700 tabular-nums mt-0.5">
              {metrics.monthPending.length}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {metrics.next7.length} nos próximos 7 dias
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setDateScope('CALENDAR_MONTH');
            setStatusFilter('REALIZADO');
          }}
          className="text-left bg-white p-4 rounded-xl border border-slate-200 hover:border-emerald-300 transition flex items-center justify-between gap-3 cursor-pointer"
        >
          <div>
            <p className="text-xs font-medium text-slate-500">
              Realizadas em {MONTH_NAMES[viewMonth]}
            </p>
            <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-0.5">
              {metrics.monthDone.length}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {metrics.monthDone.length} / {metrics.monthTasks.length} · {metrics.monthRate}%
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* ── 2. FOCO DIÁRIO (HOJE & ATRASADAS) ── */}
      {urgentDailyTasks.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Acompanhamento Diário — Pendências de Hoje e Atrasadas
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                ({urgentDailyTasks.length})
              </span>
            </div>
            <button
              type="button"
              onClick={() => openNewTaskModal(todayISO)}
              className="text-xs font-semibold text-brand-700 hover:text-brand-800 whitespace-nowrap"
            >
              + Nova para hoje
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {urgentDailyTasks.slice(0, 6).map((task) => {
              const over = isTaskOverdue(task);
              return (
                <div
                  key={task.id}
                  className={`flex items-center justify-between gap-3 p-3 rounded-lg border ${
                    over
                      ? 'bg-rose-50/50 border-rose-200'
                      : 'bg-amber-50/40 border-amber-200'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {task.title}
                    </p>
                    <p className="text-xs text-slate-600 truncate mt-0.5 font-mono tabular-nums">
                      {formatISODateBR(task.date)} ·{' '}
                      {over ? 'Atrasada' : 'Hoje'}
                      {task.equipment ? ` · ${task.equipment}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(task, task.recurrence !== 'UNICA')}
                    title="Confirmar como realizada"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Realizado
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── 3. CALENDÁRIO AMPLO + PAINEL DO DIA SELECIONADO ── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Calendário Mensal Navegável (8 cols on XL) */}
        <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden">
          {/* Header do Calendário */}
          <div className="px-4 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goPrevMonth}
                title="Mês anterior"
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Selecionar mês"
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="font-bold text-slate-900 text-base bg-transparent border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  {MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Selecionar ano"
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="font-bold text-slate-900 text-base bg-transparent border border-slate-200 rounded-lg px-2.5 py-1.5 tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  {Array.from({ length: 7 }, (_, idx) => now.getFullYear() - 1 + idx).map(
                    (y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    )
                  )}
                </select>
              </div>

              <button
                type="button"
                onClick={goNextMonth}
                title="Próximo mês"
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={goToday}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition whitespace-nowrap"
              >
                Hoje
              </button>
            </div>

            <button
              type="button"
              onClick={() => openNewTaskModal(selectedDayISO)}
              className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Nova Atividade
            </button>
          </div>

          {/* Legenda limpa */}
          <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              Realizado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              Pendente
            </span>
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
              Atrasado
            </span>
            <span className="text-slate-400 hidden sm:inline">|</span>
            <span className="text-slate-500">
              Clique em um dia para visualizar detalhes e confirmar atividades
            </span>
          </div>

          {/* Cabeçalho Dias da Semana */}
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/60">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="py-2 text-center text-xs font-semibold text-slate-500 border-r last:border-r-0 border-slate-200"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Grade dos Dias (Ampla e Visível) */}
          <div className="grid grid-cols-7">
            {calendarCells.map((cell) => {
              const dayTasks = tasksByDate[cell.iso] || [];
              const isToday = cell.iso === todayISO;
              const isSelected = cell.iso === selectedDayISO;
              const pendingCount = dayTasks.filter((t) => t.status === 'PENDENTE').length;
              const overdueCount = dayTasks.filter((t) => isTaskOverdue(t)).length;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => handleSelectCalendarDay(cell.iso)}
                  className={`min-h-[82px] md:min-h-[116px] p-1.5 md:p-2 border-b border-r border-slate-200 text-left flex flex-col justify-start transition relative focus:outline-none ${
                    !cell.inCurrentMonth ? 'bg-slate-50/70 text-slate-400' : 'bg-white'
                  } ${
                    isSelected
                      ? 'ring-2 ring-inset ring-brand-600 bg-brand-50/30 z-10'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 text-xs font-bold tabular-nums rounded-md ${
                        isToday
                          ? 'bg-brand-600 text-white'
                          : isSelected
                            ? 'text-brand-700'
                            : cell.inCurrentMonth
                              ? 'text-slate-700'
                              : 'text-slate-400'
                      }`}
                    >
                      {cell.dayNum}
                    </span>

                    {dayTasks.length > 0 && (
                      <span
                        className={`text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded ${
                          overdueCount > 0
                            ? 'bg-rose-100 text-rose-700'
                            : pendingCount > 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {dayTasks.length}
                      </span>
                    )}
                  </div>

                  {/* Previews visíveis dentro do dia (Desktop/Tablet) */}
                  <div className="hidden sm:flex flex-col gap-1 w-full overflow-hidden">
                    {dayTasks.slice(0, 3).map((t) => {
                      const over = isTaskOverdue(t);
                      const done = t.status === 'REALIZADO';
                      return (
                        <div
                          key={t.id}
                          className={`px-1.5 py-0.5 rounded text-[11px] leading-tight truncate flex items-center gap-1 border ${
                            done
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 line-through opacity-85'
                              : over
                                ? 'bg-rose-50 text-rose-800 border-rose-200 font-medium'
                                : t.type === 'PREVENTIVA'
                                  ? 'bg-brand-50 text-brand-900 border-brand-200 font-medium'
                                  : 'bg-amber-50 text-amber-900 border-amber-200 font-medium'
                          }`}
                        >
                          <span className="shrink-0">
                            {done ? '✓' : over ? '!' : t.type === 'PREVENTIVA' ? 'P' : 'E'}
                          </span>
                          <span className="truncate">{t.title}</span>
                        </div>
                      );
                    })}
                    {dayTasks.length > 3 && (
                      <span className="text-[10px] font-semibold text-slate-500 pl-1 tabular-nums">
                        +{dayTasks.length - 3} mais
                      </span>
                    )}
                  </div>

                  {/* Indicador compacto no mobile */}
                  {dayTasks.length > 0 && (
                    <div className="flex sm:hidden items-center gap-1 mt-auto">
                      {dayTasks.slice(0, 4).map((t) => (
                        <span
                          key={t.id}
                          className={`w-2 h-2 rounded-full ${
                            t.status === 'REALIZADO'
                              ? 'bg-emerald-500'
                              : isTaskOverdue(t)
                                ? 'bg-rose-500'
                                : 'bg-amber-500'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Painel do Dia Selecionado (4 cols on XL) */}
        <div className="xl:col-span-4 bg-white rounded-xl border border-slate-200 flex flex-col">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Dia selecionado</p>
              <h3 className="text-base font-bold text-slate-900 tabular-nums">
                {formatISODateBR(selectedDayISO)}
                {selectedDayISO === todayISO ? ' · Hoje' : ''}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => openNewTaskModal(selectedDayISO)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Agendar dia
            </button>
          </div>

          <div className="p-4 space-y-3 max-h-[540px] overflow-y-auto custom-scrollbar">
            {selectedDayTasks.length === 0 ? (
              <div className="py-10 text-center">
                <CalendarPlus className="w-10 h-10 text-slate-300 mx-auto mb-2.5" />
                <p className="text-sm font-semibold text-slate-600">
                  Nenhuma atividade para este dia
                </p>
                <p className="text-xs text-slate-400 mt-1 mb-4">
                  Adicione uma preventiva anual ou manutenção esporádica para{' '}
                  {formatISODateBR(selectedDayISO)}.
                </p>
                <button
                  type="button"
                  onClick={() => openNewTaskModal(selectedDayISO)}
                  className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar neste dia
                </button>
              </div>
            ) : (
              selectedDayTasks.map((task) => {
                const isDone = task.status === 'REALIZADO';
                const isRecurring = task.recurrence && task.recurrence !== 'UNICA';
                return (
                  <div
                    key={task.id}
                    className={`p-3.5 rounded-xl border transition space-y-2.5 ${
                      isDone
                        ? 'bg-slate-50/70 border-slate-200'
                        : isTaskOverdue(task)
                          ? 'bg-rose-50/40 border-rose-200'
                          : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-bold leading-snug ${
                            isDone ? 'text-slate-500 line-through' : 'text-slate-900'
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {task.type === 'PREVENTIVA' ? 'Preventiva' : 'Esporádica'}
                          {' · '}
                          {RECURRENCE_LABELS[task.recurrence || 'UNICA']}
                          {task.priority !== 'NORMAL'
                            ? ` · Prioridade ${PRIORITY_LABELS[task.priority]}`
                            : ''}
                        </p>
                      </div>
                      {renderStatusBadge(task)}
                    </div>

                    {(task.equipment || task.responsible || task.osNumber) && (
                      <div className="text-xs text-slate-600 space-y-1 pt-1 border-t border-slate-100">
                        {task.equipment && (
                          <p>
                            <span className="text-slate-400">Equipamento:</span>{' '}
                            {task.equipment}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                          {task.responsible && (
                            <p>
                              <span className="text-slate-400">Responsável:</span>{' '}
                              {task.responsible}
                            </p>
                          )}
                          {task.osNumber && (
                            <p className="font-mono">
                              <span className="text-slate-400">OS:</span> {task.osNumber}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {task.notes && (
                      <p className="text-xs text-slate-500 italic">{task.notes}</p>
                    )}

                    {isDone && task.completedAt && (
                      <p className="text-[11px] text-emerald-700 font-mono tabular-nums">
                        Concluída em {task.completedAt}
                        {task.completedBy ? ` por ${task.completedBy}` : ''}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(task, false)}
                        className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                          isDone
                            ? 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {isDone ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reabrir Pendente
                          </>
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Confirmar Realizado
                          </>
                        )}
                      </button>

                      {!isDone && isRecurring && (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(task, true)}
                          title="Confirmar esta e agendar automaticamente a próxima"
                          className="px-2.5 py-1.5 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 text-xs font-semibold flex items-center gap-1 transition whitespace-nowrap"
                        >
                          <Repeat className="w-3.5 h-3.5" />
                          +Próxima
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onJumpToMovement({
                            os: task.osNumber || '',
                            equipment: task.equipment || task.title,
                            reason: `Agenda: ${task.title}`,
                          })
                        }
                        title="Dar baixa de peça no estoque para esta atividade"
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
                      >
                        <PackageMinus className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditTaskModal(task)}
                        title="Editar"
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteTask(task)}
                        title="Excluir"
                        className="p-1.5 rounded-lg border border-slate-200 text-rose-500 hover:bg-rose-50 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* ── 4. LISTA DE ATIVIDADES COM TOTAIS POR ORDEM E FILTROS ── */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {/* Cabeçalho + Exportação */}
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Lista de Atividades Programadas e Ordens
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Acompanhamento completo por ordem cronológica, status e datas
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportAgendaCSV}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir
            </button>
          </div>
        </div>

        {/* Barra de Filtros */}
        <div className="p-4 bg-slate-50/70 border-b border-slate-200 space-y-3">
          {/* Segmented Status Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: 'Todos' },
                { id: 'PENDENTE', label: 'Pendentes' },
                { id: 'ATRASADO', label: 'Atrasados' },
                { id: 'HOJE', label: 'Hoje' },
                { id: 'PROXIMOS_7', label: 'Próximos 7 dias' },
                { id: 'REALIZADO', label: 'Realizados' },
              ] as { id: StatusFilter; label: string }[]
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStatusFilter(btn.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                  statusFilter === btn.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {/* Search + Type + Date Scope + Sort */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar atividade, equipamento, OS..."
                className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="ALL">Todos os Tipos (Prev. + Esp.)</option>
              <option value="PREVENTIVA">Apenas Preventivas</option>
              <option value="ESPORADICA">Apenas Esporádicas</option>
            </select>

            <select
              value={dateScope}
              onChange={(e) => setDateScope(e.target.value as DateScope)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="CALENDAR_MONTH">
                Mês do Calendário ({MONTH_NAMES[viewMonth]}/{viewYear})
              </option>
              <option value="ALL_DATES">Todas as Datas (Ano Inteiro)</option>
              <option value="CUSTOM_RANGE">Intervalo de Datas</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="DATE_ASC">Ordem: Data mais próxima</option>
              <option value="DATE_DESC">Ordem: Data mais distante</option>
              <option value="PRIORITY">Ordem: Atrasadas e Prioridade</option>
              <option value="TITLE_ASC">Ordem: Nome (A–Z)</option>
            </select>
          </div>

          {dateScope === 'CUSTOM_RANGE' && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span>De:</span>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span>Até:</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Totalizadores Dinâmicos por Ordem & Status */}
        <div className="px-4 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 tabular-nums">
            <span className="font-bold text-slate-900">
              Total listado: {listTotals.total} ordem(ns)
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-amber-800 font-semibold">
              Pendentes: {listTotals.pending}
            </span>
            <span className="text-rose-700 font-semibold">
              Atrasadas: {listTotals.overdue}
            </span>
            <span className="text-emerald-700 font-semibold">
              Realizadas: {listTotals.done} ({listTotals.completionPct}%)
            </span>
          </div>
          <div className="text-slate-500 tabular-nums">
            Preventivas: {listTotals.preventivas} · Esporádicas: {listTotals.esporadicas}
          </div>
        </div>

        {/* Tabela */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 px-3 w-14 text-center">Ordem</th>
                <th className="py-3 px-3">Data</th>
                <th className="py-3 px-3">Atividade / Equipamento</th>
                <th className="py-3 px-3">Tipo / Ciclo</th>
                <th className="py-3 px-3">Responsável / OS</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <CalendarIcon className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-600">
                      Nenhuma atividade encontrada para os filtros atuais
                    </p>
                    <p className="text-xs text-slate-400 mt-1 mb-4">
                      Ajuste os filtros de status/data ou cadastre uma nova preventiva.
                    </p>
                    <button
                      type="button"
                      onClick={() => openNewTaskModal(selectedDayISO)}
                      className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Cadastrar Atividade
                    </button>
                  </td>
                </tr>
              ) : (
                filteredTasks.map((task, idx) => {
                  const rel = getRelativeDayLabel(task);
                  const isDone = task.status === 'REALIZADO';
                  const over = isTaskOverdue(task);
                  return (
                    <tr
                      key={task.id}
                      className={`transition ${
                        over
                          ? 'bg-rose-50/35 hover:bg-rose-50/60'
                          : isDone
                            ? 'bg-slate-50/40 hover:bg-slate-50'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-3 text-center font-mono text-xs font-semibold text-slate-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                          {formatISODateBR(task.date)}
                        </div>
                        <div className={`text-[11px] mt-0.5 ${rel.cls}`}>{rel.text}</div>
                      </td>

                      <td className="py-3 px-3">
                        <div
                          className={`font-semibold text-sm ${
                            isDone ? 'text-slate-500 line-through' : 'text-slate-900'
                          }`}
                        >
                          {task.title}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {task.equipment || 'Sem equipamento vinculado'}
                          {task.notes ? ` · ${task.notes}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-xs text-slate-700">
                        <div className="font-medium">
                          {task.type === 'PREVENTIVA' ? 'Preventiva' : 'Esporádica'}
                        </div>
                        <div className="text-slate-500">
                          {RECURRENCE_LABELS[task.recurrence || 'UNICA']}
                          {task.priority !== 'NORMAL'
                            ? ` · ${PRIORITY_LABELS[task.priority]}`
                            : ''}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-xs text-slate-700">
                        <div>{task.responsible || '—'}</div>
                        {task.osNumber && (
                          <div className="font-mono text-slate-500 mt-0.5">
                            OS: {task.osNumber}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3">{renderStatusBadge(task)}</td>

                      <td className="py-3 px-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(task, false)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition whitespace-nowrap ${
                              isDone
                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            }`}
                          >
                            {isDone ? (
                              <>
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reabrir
                              </>
                            ) : (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Confirmar
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onJumpToMovement({
                                os: task.osNumber || '',
                                equipment: task.equipment || task.title,
                                reason: `Agenda: ${task.title}`,
                              })
                            }
                            title="Dar baixa de peça para esta atividade"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
                          >
                            <PackageMinus className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditTaskModal(task)}
                            title="Editar"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteTask(task)}
                            title="Excluir"
                            className="p-1.5 rounded-lg border border-slate-200 text-rose-500 hover:bg-rose-50 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {/* ── MODAL: NOVA / EDITAR ATIVIDADE DA AGENDA ── */}
      {modalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl flex flex-col max-h-[92vh] overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-base">
                {editingTask ? 'Editar Atividade da Agenda' : 'Nova Atividade na Agenda'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveTask}
              className="p-6 space-y-4 overflow-y-auto custom-scrollbar"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome da Atividade / Preventiva *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ex: Limpeza e reaperto de quadro elétrico QGBT"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data Programada *
                  </label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipo de Manutenção *
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => {
                      const val = e.target.value as MaintenanceTaskType;
                      setFormType(val);
                      if (val === 'ESPORADICA') setFormRecurrence('UNICA');
                    }}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="PREVENTIVA">Preventiva Programada</option>
                    <option value="ESPORADICA">Esporádica / Pontual</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Recorrência
                  </label>
                  <select
                    value={formRecurrence}
                    onChange={(e) =>
                      setFormRecurrence(e.target.value as MaintenanceRecurrence)
                    }
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="UNICA">Única</option>
                    <option value="MENSAL">Mensal</option>
                    <option value="TRIMESTRAL">Trimestral</option>
                    <option value="SEMESTRAL">Semestral</option>
                    <option value="ANUAL">Anual</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Prioridade
                  </label>
                  <select
                    value={formPriority}
                    onChange={(e) =>
                      setFormPriority(e.target.value as MaintenancePriority)
                    }
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="ALTA">Alta</option>
                    <option value="CRITICA">Crítica</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) =>
                      setFormStatus(e.target.value as MaintenanceStatus)
                    }
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="PENDENTE">Pendente</option>
                    <option value="REALIZADO">Realizado</option>
                  </select>
                </div>
              </div>

              {/* Assistente para gerar várias datas de Preventivas Anuais/Periódicas */}
              {!editingTask && (
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                  {formRecurrence !== 'UNICA' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">
                        Repetir automaticamente ({RECURRENCE_LABELS[formRecurrence]}):
                      </span>
                      <select
                        value={generateOccurrences}
                        onChange={(e) => setGenerateOccurrences(Number(e.target.value))}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        <option value={1}>Somente esta data (1x)</option>
                        <option value={2}>Gerar 2 ciclos</option>
                        <option value={3}>Gerar 3 ciclos</option>
                        <option value={4}>Gerar 4 ciclos</option>
                        <option value={6}>Gerar 6 ciclos</option>
                        <option value={12}>Gerar 12 ciclos (ex: 12 meses)</option>
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Adicionar outras datas específicas para esta mesma preventiva (opcional):
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="date"
                        value={extraDateDraft}
                        onChange={(e) => setExtraDateDraft(e.target.value)}
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAddExtraDate}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold transition whitespace-nowrap"
                      >
                        + Incluir data
                      </button>
                    </div>
                    {extraDates.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {extraDates.map((d) => (
                          <span
                            key={d}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-300 text-xs font-mono text-slate-700"
                          >
                            {formatISODateBR(d)}
                            <button
                              type="button"
                              onClick={() =>
                                setExtraDates((prev) => prev.filter((x) => x !== d))
                              }
                              className="text-rose-500 hover:text-rose-700"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Equipamento / Setor
                  </label>
                  <input
                    type="text"
                    value={formEquipment}
                    onChange={(e) => setFormEquipment(e.target.value)}
                    placeholder="Ex: Chiller 02 — Prédio B"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nº OS (opcional)
                  </label>
                  <input
                    type="text"
                    value={formOsNumber}
                    onChange={(e) => setFormOsNumber(e.target.value)}
                    placeholder="Ex: OS-2026-104"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Responsável / Equipe
                </label>
                <input
                  type="text"
                  value={formResponsible}
                  onChange={(e) => setFormResponsible(e.target.value)}
                  placeholder="Ex: João Silva / Equipe Elétrica"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Checklist / Peças Necessárias / Observações
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ex: Separar 2 filtros G4 e óleo lubrificante antes da execução..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 text-sm font-medium hover:bg-slate-100 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-sm font-semibold transition"
                >
                  {submitting
                    ? 'Salvando...'
                    : editingTask
                      ? 'Salvar Alterações'
                      : 'Salvar na Agenda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
