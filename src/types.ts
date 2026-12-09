export type TabId =
  | 'dashboard'
  | 'inventory'
  | 'movements'
  | 'agenda'
  | 'restock'
  | 'financial'
  | 'history';

export interface CategoryItem {
  id: string;
  name: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  location: string;
  quantity: number;
  minStock: number;
  price: number;
  suppliers?: string[];
  supplier?: string;
  datasheet?: string;
  purchaseDate?: string;
  arrivalDate?: string;
  expiryDate?: string;
  notes?: string;
  photo?: string;
  qrCode?: string;
}

export type MovementType = 'ENTRADA' | 'BAIXA' | 'EXCLUSÃO';

export interface HistoryEntry {
  id: string;
  date: string;
  type: MovementType;
  itemName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  os?: string;
  equipment?: string;
  target?: string;
  technician: string;
  reason: string;
}

export type MaintenanceTaskType = 'PREVENTIVA' | 'ESPORADICA';
export type MaintenanceRecurrence = 'UNICA' | 'MENSAL' | 'TRIMESTRAL' | 'SEMESTRAL' | 'ANUAL';
export type MaintenanceStatus = 'PENDENTE' | 'REALIZADO';
export type MaintenancePriority = 'NORMAL' | 'ALTA' | 'CRITICA';

export interface MaintenanceTask {
  id: string;
  title: string;
  equipment: string;
  type: MaintenanceTaskType;
  recurrence: MaintenanceRecurrence;
  date: string; // YYYY-MM-DD
  status: MaintenanceStatus;
  priority: MaintenancePriority;
  responsible: string;
  osNumber: string;
  notes: string;
  completedAt?: string;
  completedBy?: string;
  createdAt?: string;
}

export interface UndoEntry {
  type: 'movement';
  itemId: string;
  prevQty: number;
  logId: string | null;
}

export interface MovementPrefill {
  os?: string;
  equipment?: string;
  reason?: string;
}
