import { useSyncExternalStore } from 'react';
import { supabase } from './supabase.js';
import { pendingOf } from './assignmentsView.js';

// واجبات الطالب (مشتركة بين بطاقة الرئيسية وغيرها): تُجلب عند الدخول والعودة من الخلفية وبعد إنهاء اختبار
const EMPTY = { list: [], loaded: false, error: false };
let state = EMPTY;
let uid = null;
let busy = false;
let wired = false;
let timer = null;
const subs = new Set();
const set = (s) => {
  state = s;
  subs.forEach((f) => f());
};

export async function refreshAssignments() {
  if (!uid || !supabase || busy) return;
  busy = true;
  try {
    const { data, error } = await supabase.rpc('my_assignments');
    if (error) throw error;
    if (uid) set({ list: Array.isArray(data) ? data : [], loaded: true, error: false });
  } catch {
    if (uid) set({ ...state, loaded: true, error: true });
  } finally {
    busy = false;
  }
}

export function startAssignments(userId) {
  if (uid === userId) return;
  uid = userId;
  set(EMPTY);
  if (!wired) {
    wired = true;
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refreshAssignments());
    // بعد إنهاء اختبار: ننتظر قليلاً ليصل رفع المحاولة إلى الخادم ثم نحدّث الحالة
    window.addEventListener('kalima:attempt', () => {
      clearTimeout(timer);
      timer = setTimeout(refreshAssignments, 2500);
    });
  }
  refreshAssignments();
}

export function stopAssignments() {
  uid = null;
  set(EMPTY);
}

export const useAssignments = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state
  );

export const usePending = () => pendingOf(useAssignments().list);
