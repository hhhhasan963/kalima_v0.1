// الكليات وأقسامها تُقرأ من قاعدة البيانات (طلب واحد)، وتُحفظ نسخة منها على الجهاز
import { useSyncExternalStore } from 'react';
import { call } from '../lib/rpc.js';

const KEY = 'alamati-lite.catalog.v1';

export const FACULTIES = [];

const toFaculty = (f) => ({
  id: f.code === 'adab' ? 'arts' : f.code,
  name: f.name.replace(/^كلية\s+/, ''),
  departments: f.departments.map((d) => d.name),
  deptIds: Object.fromEntries(f.departments.map((d) => [d.name, d.id])),
});

let state = { list: [], status: 'loading' };
const listeners = new Set();
let pending = null;

function set(list, status) {
  FACULTIES.splice(0, FACULTIES.length, ...list);
  state = { list, status };
  listeners.forEach((l) => l());
}

try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved?.length) set(saved.map(toFaculty), 'ready');
} catch {}

// يجد الكلية والقسم من رقم القسم (ينتظر تحميل الكليات إن لزم)
export async function findDepartment(departmentId) {
  const look = () => {
    for (const f of state.list) {
      const name = f.departments.find((d) => f.deptIds[d] === departmentId);
      if (name) return { faculty: f, department: name };
    }
    return null;
  };
  return look() ?? (await loadCatalog(), look());
}

export function loadCatalog() {
  pending ??= (async () => {
    if (!state.list.length) set([], 'loading');
    try {
      const rows = await call('catalog');
      try {
        localStorage.setItem(KEY, JSON.stringify(rows));
      } catch {}
      set(rows.map(toFaculty), 'ready');
    } catch {
      if (!state.list.length) set([], 'error');
    } finally {
      pending = null;
    }
  })();
  return pending;
}

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useCatalog = () => useSyncExternalStore(subscribe, () => state);
