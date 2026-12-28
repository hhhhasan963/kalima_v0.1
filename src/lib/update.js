import { versionCode } from './versionCode.js';

// التحقق من الإصدار: check_app_version(p_version_code) ← { status: ok | optional | blocked, latest_name, latest_code, links, notes }
// ok: لا شيء · optional: نافذة «يتوفر تحديث» · blocked: شاشة كاملة لا تُغلق. الجدول والدالة في supabase/app-versions.sql
const KEY = 'kalima.update.v1';
const TIMEOUT_MS = 15000;
const SNOOZE_MS = 60 * 60 * 1000;

// روابط https فقط (الرابط يأتي من الخادم، فلا نفتح أي نص آخر)
export function safeLinks(links) {
  if (!links || typeof links !== 'object' || Array.isArray(links)) return {};
  const out = {};
  for (const [title, url] of Object.entries(links)) {
    if (typeof url === 'string' && /^https:\/\/\S+$/i.test(url.trim()) && Object.keys(out).length < 4) out[String(title).slice(0, 40)] = url.trim();
  }
  return out;
}

export function parseUpdate(data) {
  const status = data && ['ok', 'optional', 'blocked'].includes(data.status) ? data.status : 'ok';
  return {
    status,
    name: (data && data.latest_name) || '',
    latest: Number((data && data.latest_code) || 0),
    links: safeLinks(data && data.links),
    notes: typeof (data && data.notes) === 'string' ? data.notes.slice(0, 2000) : '',
  };
}

const defaultRpc = async (code) => {
  const { supabase } = await import('./supabase.js');
  if (!supabase) throw new Error('no-supabase');
  const { data, error } = await supabase.rpc('check_app_version', { p_version_code: code });
  if (error) throw error;
  return data;
};

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));

const read = (store) => {
  try {
    return JSON.parse(store.getItem(KEY) || 'null');
  } catch {
    return null;
  }
};

// يُرجع {status,...} أو null (تعذّر الفحص). عند انقطاع الإنترنت يبقى المنع إن كان آخر رد لهذه النسخة «blocked»،
// فلا يتجاوزه المستخدم بقطع الشبكة. (مسح بيانات التطبيق يمحو هذه الذاكرة.)
export async function checkUpdate({ rpc = defaultRpc, store = globalThis.localStorage, code = versionCode() } = {}) {
  try {
    const res = parseUpdate(await Promise.race([rpc(code), timeout(TIMEOUT_MS)]));
    try {
      store.setItem(KEY, JSON.stringify({ code, last: res }));
    } catch {
      /* التخزين اختياري */
    }
    return res;
  } catch {
    const saved = store && read(store);
    return saved && saved.code === code && saved.last && saved.last.status === 'blocked' ? saved.last : null;
  }
}

// «لاحقاً»: في الذاكرة فقط (ساعة واحدة لنفس الإصدار الأحدث، أو حتى يُغلق التطبيق ويُفتح)
let snoozed = { latest: 0, until: 0 };
export const snooze = (latest, now = Date.now()) => (snoozed = { latest, until: now + SNOOZE_MS });
export const isSnoozed = (latest, now = Date.now()) => snoozed.latest === latest && now < snoozed.until;
export const resetSnooze = () => (snoozed = { latest: 0, until: 0 });

// تقرأه معالجات زر الرجوع حتى لا يتحرك التطبيق خلف شاشة المنع
let blocked = false;
export const setUpdateBlocked = (b) => (blocked = !!b);
export const isUpdateBlocked = () => blocked;
