// عرض المستخدمين والطلاب للمعلم: دوال نقية (بحث وفرز وملخصات ونصوص وطلاب يحتاجون متابعة وتصدير CSV)
import { toCsv } from './csv.js';

export const userName = (u) => (u && (u.name || (u.email ? u.email.split('@')[0] : ''))) || 'بدون اسم';

// آخر نشاط: الأحدث بين آخر تمرين وآخر دخول
export function lastActivity(u) {
  const t = [u.lastAttempt, u.lastSeen].filter(Boolean).map((x) => Date.parse(x)).filter((x) => !isNaN(x));
  return t.length ? Math.max(...t) : 0;
}

const DAY = 864e5;
const INACTIVE_DAYS = 7; // طالب لم يدخل ولم يتمرّن منذ هذه المدة
const NEW_DAYS = 3; // سجّل ولم يبدأ أي تمرين منذ هذه المدة
const WEAK_AVG = 60; // متوسط دون هذه النسبة...
const WEAK_MIN_ATTEMPTS = 3; // ...بعد هذا العدد من المحاولات على الأقل

// أسباب حاجة الطالب للمتابعة: never (سجّل ولم يبدأ) · inactive (انقطع) · weak (متوسطه ضعيف). المعلم لا يُحسب.
export function attention(u, now = Date.now()) {
  if (u.isTeacher) return [];
  const out = [];
  const last = lastActivity(u);
  if (!last) {
    if (now - Date.parse(u.created_at || 0) > NEW_DAYS * DAY) out.push('never');
  } else if (now - last > INACTIVE_DAYS * DAY) out.push('inactive');
  if (u.avg != null && u.attempts >= WEAK_MIN_ATTEMPTS && u.avg < WEAK_AVG) out.push('weak');
  return out;
}

// الطلاب الذين يحتاجون متابعة: الأضعف أولاً (من اجتمع عليه سببان)، ثم الأقدم نشاطاً
export function needsAttention(list, now = Date.now()) {
  return list
    .map((u) => ({ user: u, reasons: attention(u, now) }))
    .filter((x) => x.reasons.length)
    .sort((a, b) => b.reasons.length - a.reasons.length || lastActivity(a.user) - lastActivity(b.user));
}

// «لم يبدأ بعد» · «غير نشط منذ 12 يوماً» · «متوسطه 45%»
export function reasonTexts(u, reasons, now = Date.now()) {
  return reasons.map((r) =>
    r === 'never' ? 'لم يبدأ بعد' : r === 'inactive' ? 'غير نشط منذ ' + plural(Math.floor((now - lastActivity(u)) / DAY), 'يوم', 'يومين', 'أيام', 'يوماً') : 'متوسطه ' + u.avg + '%'
  );
}

// role: all | teachers | students | attention (الطلاب الذين يحتاجون متابعة)
export function filterUsers(list, { q = '', role = 'all', now = Date.now() } = {}) {
  const s = q.trim().toLowerCase();
  return list.filter((u) => {
    if (role === 'teachers' && !u.isTeacher) return false;
    if (role === 'students' && u.isTeacher) return false;
    if (role === 'attention' && attention(u, now).length === 0) return false;
    if (!s) return true;
    return (u.email || '').toLowerCase().includes(s) || (u.name || '').toLowerCase().includes(s);
  });
}

// by: recent (الأحدث نشاطاً أولاً) | name | joined (الأحدث تسجيلاً) | avg (الأعلى متوسطاً)
export function sortUsers(list, by = 'recent') {
  const c = {
    recent: (a, b) => lastActivity(b) - lastActivity(a),
    name: (a, b) => userName(a).localeCompare(userName(b), 'ar'),
    joined: (a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0),
    avg: (a, b) => (b.avg ?? -1) - (a.avg ?? -1),
  }[by];
  return [...list].sort(c);
}

// عدد المستخدمين: الكل · المعلمون · الطلاب · نشطون آخر 7 أيام
export function summary(list, now = Date.now()) {
  const week = now - 7 * 864e5;
  return {
    total: list.length,
    teachers: list.filter((u) => u.isTeacher).length,
    students: list.filter((u) => !u.isTeacher).length,
    active: list.filter((u) => lastActivity(u) >= week).length,
  };
}

const plural = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);

// «قبل 3 أيام» · «الآن» · وبعد شهر التاريخ نفسه
export function ago(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (!iso || isNaN(t)) return 'لم يدخل بعد';
  const s = Math.max(0, Math.floor((now - t) / 1000));
  if (s < 60) return 'الآن';
  const m = Math.floor(s / 60);
  if (m < 60) return 'قبل ' + plural(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة');
  const h = Math.floor(m / 60);
  if (h < 24) return 'قبل ' + plural(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
  const d = Math.floor(h / 24);
  if (d < 30) return 'قبل ' + plural(d, 'يوم', 'يومين', 'أيام', 'يوماً');
  return new Date(t).toISOString().slice(0, 10);
}

export function usersError(e) {
  const msg = (e && e.message) || '';
  if (e && e.code === '42501') return 'هذه الميزة للمعلمين فقط.';
  if (e && (e.code === '42883' || e.code === 'PGRST202' || /could not find the function|does not exist/i.test(msg)))
    return 'دوال المستخدمين غير موجودة في القاعدة بعد. شغّل ملف supabase/teacher-users.sql مرة واحدة.';
  if (/fetch|network/i.test(msg)) return 'تعذّر الاتصال بالإنترنت.';
  return msg || 'حدث خطأ غير متوقع.';
}

// ===== تصدير CSV =====
const day = (iso) => (iso ? String(iso).slice(0, 10) : '');
const USER_COLUMNS = [
  { title: 'الاسم', get: userName },
  { title: 'البريد', get: (u) => u.email },
  { title: 'الدور', get: (u) => (u.isTeacher ? 'معلم' : 'طالب') },
  { title: 'النقاط', get: (u) => u.xp },
  { title: 'أيام متتالية', get: (u) => u.streak },
  { title: 'دروس منجزة', get: (u) => u.lessonsDone },
  { title: 'محاولات', get: (u) => u.attempts },
  { title: 'المتوسط %', get: (u) => u.avg },
  { title: 'آخر نشاط', get: (u) => day(lastActivity(u) ? new Date(lastActivity(u)).toISOString() : '') },
  { title: 'تاريخ التسجيل', get: (u) => day(u.created_at) },
];
const LESSON_COLUMNS = [
  { title: 'الدرس', get: (l) => l.label },
  { title: 'العنوان', get: (l) => l.title },
  { title: 'محاولات', get: (l) => l.attempts },
  { title: 'المتوسط %', get: (l) => l.avg },
  { title: 'أفضل نتيجة %', get: (l) => l.best },
  { title: 'آخر محاولة', get: (l) => day(l.last) },
];
export const usersCsv = (list) => toCsv(USER_COLUMNS, list);
export const studentCsv = (lessons) => toCsv(LESSON_COLUMNS, lessons);

// أضعف الأسئلة والكلمات لطالب (teacher_student_weak): لا يظهر إلا ما رآه الطالب مرتين فأكثر وأخطأ فيه
const WEAK_COLUMNS = [
  { title: 'النوع', get: (w) => (w.kind === 'word' ? 'كلمة' : 'سؤال') },
  { title: 'الدرس', get: (w) => w.label },
  { title: 'النص', get: (w) => w.text },
  { title: 'المعنى', get: (w) => w.meaning },
  { title: 'مرات الظهور', get: (w) => w.seen },
  { title: 'الأخطاء', get: (w) => w.wrong },
  { title: 'نسبة الخطأ %', get: (w) => w.pct },
  { title: 'آخر ظهور', get: (w) => day(w.lastAt) },
];
export const weakCsv = (rows) => toCsv(WEAK_COLUMNS, rows);

export function weakError(e) {
  const msg = (e && e.message) || '';
  if (e && (e.code === '42883' || e.code === 'PGRST202' || /could not find the function/i.test(msg)))
    return 'تقرير الأضعف غير موجود في القاعدة بعد. شغّل ملف supabase/teacher-weak.sql مرة واحدة.';
  return usersError(e);
}

// اسم ملف التصدير: kalima-<الاسم>-2026-12-20.csv (بدون الرموز غير المسموحة في أسماء الملفات)
export const csvName = (label, date = new Date()) =>
  `kalima-${String(label).replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '') || 'export'}-${date.toISOString().slice(0, 10)}.csv`;
