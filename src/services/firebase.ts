import { initializeApp, getApps } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  onSnapshot,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  CategoryItem,
  HistoryEntry,
  InventoryItem,
  MaintenanceTask,
} from '../types';

const firebaseConfig = {
  apiKey: 'AIzaSyC4YaP-3RlNuP4NwRhCjiR2oGzeKBpjWG0',
  authDomain: 'appagendamentoclientes.firebaseapp.com',
  projectId: 'appagendamentoclientes',
  storageBucket: 'appagendamentoclientes.firebasestorage.app',
  messagingSenderId: '752827133818',
  appId: '1:752827133818:web:12a306dac8da280889b0c3',
  measurementId: 'G-JXPM86CRST',
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const db = getFirestore(app);

// ── Subscriptions ──────────────────────────────────────────────────────────

export function subscribeItems(
  onData: (items: InventoryItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'items'),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryItem, 'id'>) }));
      onData(list);
    },
    onError
  );
}

export function subscribeHistory(
  onData: (history: HistoryEntry[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'history'),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<HistoryEntry, 'id'>) }))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      onData(list);
    },
    onError
  );
}

export function subscribeCategories(
  onData: (categories: CategoryItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'categories'),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, name: String(d.data().name || '') }));
      onData(list);
    },
    onError
  );
}

export function subscribeMaintenanceTasks(
  onData: (tasks: MaintenanceTask[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'maintenanceTasks'),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MaintenanceTask, 'id'>) }))
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      onData(list);
    },
    onError
  );
}

// ── Items CRUD ─────────────────────────────────────────────────────────────

export async function fbSaveItem(item: InventoryItem): Promise<void> {
  const { id, ...data } = item;
  await setDoc(doc(db, 'items', id), data, { merge: true });
}

export async function fbDeleteItem(id: string): Promise<void> {
  await deleteDoc(doc(db, 'items', id));
}

export async function fbSaveItemPhoto(itemId: string, base64: string): Promise<void> {
  await updateDoc(doc(db, 'items', itemId), { photo: base64 });
}

export async function fbUpdateItemQr(itemId: string, qrCode: string): Promise<void> {
  await updateDoc(doc(db, 'items', itemId), { qrCode });
}

// ── History CRUD ───────────────────────────────────────────────────────────

export async function fbSaveHistory(log: Omit<HistoryEntry, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'history'), log);
  return ref.id;
}

export async function fbDeleteHistory(id: string): Promise<void> {
  await deleteDoc(doc(db, 'history', id));
}

// ── Categories CRUD ────────────────────────────────────────────────────────

export async function fbSaveCategory(name: string): Promise<string> {
  const ref = await addDoc(collection(db, 'categories'), { name });
  return ref.id;
}

export async function fbUpdateCategory(
  id: string,
  oldName: string,
  newName: string,
  affectedItemIds: string[]
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'categories', id), { name: newName });
  affectedItemIds.forEach((itemId) => {
    batch.update(doc(db, 'items', itemId), { category: newName });
  });
  if (oldName !== newName) {
    await batch.commit();
  }
}

export async function fbDeleteCategory(id: string): Promise<void> {
  await deleteDoc(doc(db, 'categories', id));
}

// ── Maintenance Agenda CRUD ────────────────────────────────────────────────

export async function fbSaveMaintenanceTask(task: Omit<MaintenanceTask, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'maintenanceTasks'), task);
  return ref.id;
}

export async function fbSaveMaintenanceTasksBatch(
  tasks: Omit<MaintenanceTask, 'id'>[]
): Promise<void> {
  const batch = writeBatch(db);
  tasks.forEach((task) => {
    const newRef = doc(collection(db, 'maintenanceTasks'));
    batch.set(newRef, task);
  });
  await batch.commit();
}

export async function fbUpdateMaintenanceTask(
  id: string,
  patch: Partial<Omit<MaintenanceTask, 'id'>>
): Promise<void> {
  await updateDoc(doc(db, 'maintenanceTasks', id), patch);
}

export async function fbDeleteMaintenanceTask(id: string): Promise<void> {
  await deleteDoc(doc(db, 'maintenanceTasks', id));
}

// ── Config & Mail Alerts ───────────────────────────────────────────────────

export async function fbSaveConfig(key: string, value: string): Promise<void> {
  await setDoc(doc(db, 'config', key), { value });
}

export async function fbLoadConfig(key: string): Promise<string | null> {
  const snap = await getDoc(doc(db, 'config', key));
  return snap.exists() ? String(snap.data().value || '') : null;
}

export async function fbSendLowStockAlert(items: InventoryItem[]): Promise<void> {
  const adminEmail = await fbLoadConfig('adminEmail');
  if (!adminEmail || items.length === 0) return;
  await addDoc(collection(db, 'mail'), {
    to: adminEmail,
    message: {
      subject: '⚠️ Alerta de Estoque Crítico',
      html: `<h2>Itens em Estoque Crítico</h2><ul>${items
        .map(
          (i) =>
            `<li><b>${i.name}</b> — ${i.quantity} ${i.unit || 'un'} (Mín: ${i.minStock})</li>`
        )
        .join('')}</ul>`,
    },
    createdAt: new Date().toISOString(),
  });
}
