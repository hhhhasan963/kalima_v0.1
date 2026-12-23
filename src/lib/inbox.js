import { useSyncExternalStore } from 'react';
import { supabase } from './supabase.js';
import { unreadCount } from './inboxView.js';

// صندوق إشعارات الطالب: الحالة مشتركة بين الجرس وبطاقة الرئيسية والصفحة
const EMPTY = { items: [], unread: 0, loaded: false, error: false };
let state = EMPTY;
let uid = null;
let busy = false;
let wired = false;
const subs = new Set();
const set = (s) => {
  state = s;
  subs.forEach((f) => f());
};

export async function refreshInbox() {
  if (!uid || !supabase || busy) return;
  busy = true;
  try {
    const { data, error } = await supabase.rpc('my_notifications', { p_limit: 50 });
    if (error) throw error;
    if (uid) set({ items: data.items || [], unread: data.unread || 0, loaded: true, error: false });
  } catch {
    if (uid) set({ ...state, loaded: true, error: true });
  } finally {
    busy = false;
  }
}

export function startInbox(userId) {
  if (uid === userId) return;
  uid = userId;
  set(EMPTY);
  if (!wired) {
    wired = true;
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refreshInbox());
    window.addEventListener('kalima:push', () => refreshInbox()); // وصل إشعار والتطبيق مفتوح
  }
  refreshInbox();
}

export function stopInbox() {
  uid = null;
  set(EMPTY);
}

// ids = null ← تعليم الكل كمقروء. يتحدّث الشكل فوراً ثم يُحفظ في القاعدة
export async function markRead(ids = null) {
  if (!uid || !supabase) return;
  const only = ids && new Set(ids);
  if (!state.items.some((n) => !n.read && (!only || only.has(n.id)))) return;
  const items = state.items.map((n) => (!only || only.has(n.id) ? { ...n, read: true } : n));
  set({ ...state, items, unread: unreadCount(items) });
  const { error } = await supabase.rpc('mark_notifications_read', { p_ids: ids });
  if (error) refreshInbox();
}

// حذف إشعارات من صندوق هذا الطالب فقط (لا يمسّ سجل المعلم ولا صناديق الآخرين)
export async function deleteNotes(ids) {
  if (!uid || !supabase || !ids.length) return;
  const gone = new Set(ids);
  const items = state.items.filter((n) => !gone.has(n.id));
  set({ ...state, items, unread: unreadCount(items) });
  const { error } = await supabase.rpc('delete_my_notifications', { p_ids: ids });
  if (error) refreshInbox();
}

// بطاقة «آخر إشعار» في الرئيسية: الإخفاء يبقى حتى يُفتح التطبيق من جديد (في الذاكرة فقط، لا يُحفظ)
let noticeHidden = false;
const noticeSubs = new Set();
export const hideNotice = () => {
  noticeHidden = true;
  noticeSubs.forEach((f) => f());
};
export const useNoticeHidden = () =>
  useSyncExternalStore(
    (f) => {
      noticeSubs.add(f);
      return () => noticeSubs.delete(f);
    },
    () => noticeHidden
  );

export async function getMuted() {
  const { data, error } = await supabase.rpc('get_push_muted');
  if (error) throw error;
  return data || [];
}

export async function setMuted(list) {
  const { error } = await supabase.rpc('set_push_muted', { p_muted: list });
  if (error) throw error;
  await refreshInbox(); // الكتم يغيّر ما يظهر في الصندوق
}

export const useInbox = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state
  );
