// قفل «طالب واحد لكل جهاز» + الاشتراك. منطق صرف (بدون واجهة) يسهل اختباره.
// السجل (lock) يُحفَظ في مكانين: تخزين التطبيق + Block Store (يصمد بعد حذف التطبيق على أجهزة Google)، وعند القراءة نأخذ اتحاد المكانين.
import { dayNumber, parseLicense, verifyLicense } from './license.js';

export const FREE_LIMIT = 1;
export const emptyLock = () => ({ v: 1, students: [], license: null, seen: 0 });
export const studentKey = (facultyId, studentId) => `${facultyId}:${studentId}`;

// تنظيف أي سجل قادم من التخزين (قد يكون تالفاً أو قديماً)
export function sanitizeLock(o) {
  if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.students)) return emptyLock();
  const seen = new Set();
  const students = [];
  for (const s of o.students) {
    if (s && typeof s.k === 'string' && typeof s.id === 'string' && typeof s.f === 'string' && Number.isFinite(s.t) && !seen.has(s.k)) {
      seen.add(s.k);
      students.push({ k: s.k, id: s.id, f: s.f, t: s.t });
    }
  }
  students.sort((a, b) => a.t - b.t);
  return { v: 1, students, license: typeof o.license === 'string' ? o.license : null, seen: Number.isFinite(o.seen) ? o.seen : 0 };
}

// أفضل ترخيص من اثنين دون التحقق من التوقيع (التحقق يتم عند حساب الخطة): الأبعد انتهاءً ثم الأكثر طلاباً
function betterLicense(a, b) {
  const pa = a && parseLicense(a)?.payload;
  const pb = b && parseLicense(b)?.payload;
  if (!pa) return pb ? b : null;
  if (!pb) return a;
  if (pa.e !== pb.e) return pa.e > pb.e ? a : b;
  return pa.m >= pb.m ? a : b;
}

// اتحاد سجلين (محلي + Block Store): أي نسخة ناجية تعيد القفل كاملاً
export function mergeLocks(a, b) {
  const x = sanitizeLock(a);
  const y = sanitizeLock(b);
  const byKey = new Map();
  for (const s of [...x.students, ...y.students]) {
    const cur = byKey.get(s.k);
    if (!cur || s.t < cur.t) byKey.set(s.k, s);
  }
  return {
    v: 1,
    students: [...byKey.values()].sort((p, q) => p.t - q.t),
    license: betterLicense(x.license, y.license),
    seen: Math.max(x.seen, y.seen),
  };
}

// allowed: مسموح (ضمن أول limit طلاب مربوطين) · new: طالب جديد ويوجد مكان فارغ (يحتاج تأكيداً ثم ربطاً) · blocked: يلزم اشتراك
export function decide(lock, key, limit) {
  const i = lock.students.findIndex((s) => s.k === key);
  if (i >= 0) return i < limit ? 'allowed' : 'blocked';
  return lock.students.length < limit ? 'new' : 'blocked';
}

export function addStudent(lock, { k, id, f }, now = Date.now()) {
  if (lock.students.some((s) => s.k === k)) return lock;
  return { ...lock, students: [...lock.students, { k, id, f, t: now }] };
}

// «اليوم» الفعلي: لا يتراجع أبداً (أكبر يوم شوهد) كي لا يعيد المستخدم الساعة للخلف ليمدّد الاشتراك
export const effectiveToday = (lock, now = Date.now()) => Math.max(dayNumber(now), lock.seen);

// الخطة الحالية من الترخيص المحفوظ
//   free (طالب واحد) · paid (حتى max طالباً) · expired (انتهى فعاد إلى طالب واحد)
export async function planFor(lock, { publicJwk, deviceCode, now = Date.now() }) {
  const today = effectiveToday(lock, now);
  if (!lock.license) return { plan: 'free', limit: FREE_LIMIT, today };
  const v = await verifyLicense(lock.license, { publicJwk, deviceCode, today });
  if (v.ok) return { plan: 'paid', limit: Math.max(FREE_LIMIT, v.license.max), exp: v.license.exp, max: v.license.max, today };
  if (v.reason === 'expired') return { plan: 'expired', limit: FREE_LIMIT, exp: v.license.exp, max: v.license.max, today };
  return { plan: 'free', limit: FREE_LIMIT, today, invalid: v.reason }; // ترخيص لجهاز آخر أو مزوَّر
}
