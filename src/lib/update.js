import { rpc } from './rpc.js';
import { versionCode } from './versionCode.js';

export { versionCode };

const KEY = 'alamati-lite.update.v1';
const HOUR = 60 * 60 * 1000;

// «لاحقاً»: ساعة واحدة أو حتى يُغلق التطبيق ويُعاد فتحه (متغير غير مخزَّن فيزول مع إغلاق التطبيق)
let snoozed = null;

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
};
const write = (o) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(o));
  } catch {}
};

// يرجع { status: 'ok' | 'optional' | 'blocked', name, links, notes } أو null إن تعذّر الفحص ولا حالة محفوظة
export async function checkUpdate() {
  const code = versionCode();
  const saved = read();
  try {
    const r = await rpc('check_app_version', { p_version_code: code });
    const res = { status: r.status, name: r.latest_name, links: r.links, notes: r.notes, latest: r.latest_code };
    write({ code, last: res });
    if (res.status === 'optional' && snoozed?.latest === res.latest && snoozed.until > Date.now()) return { ...res, status: 'ok' };
    return res;
  } catch {
    // دون اتصال: نذكر آخر حالة «محظور» لهذا الإصدار حتى لا يُتجاوز المنع بقطع الشبكة
    return saved.code === code && saved.last?.status === 'blocked' ? saved.last : null;
  }
}

export function snooze(latest) {
  snoozed = { latest, until: Date.now() + HOUR };
}
