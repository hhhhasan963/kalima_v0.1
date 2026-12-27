// دوال نقية للواجبات (قابلة للاختبار)
const H = 36e5;

// نص الموعد ونبرته: soon = أقل من 24 ساعة، late = فات
export function dueInfo(dueAt, now = Date.now()) {
  const ms = new Date(dueAt).getTime() - now;
  if (ms < 0) return { text: 'فات الموعد', tone: 'late' };
  const h = ms / H;
  if (h < 1) return { text: 'ينتهي خلال ساعة', tone: 'soon' };
  if (h < 24) return { text: `ينتهي بعد ${Math.floor(h)} ساعة`, tone: 'soon' };
  const d = Math.floor(h / 24);
  return { text: d === 1 ? 'ينتهي غداً' : `ينتهي بعد ${d} أيام`, tone: 'ok' };
}

export const STATUS_LABEL = { done: 'أنجز', late: 'أنجز متأخراً', pending: 'لم ينجز', overdue: 'فاته الموعد' };

// الواجبات المعلّقة للطالب (غير المنجزة) مرتبة بالأقرب موعداً
export const pendingOf = (list) => (list || []).filter((a) => !a.done).sort((x, y) => new Date(x.dueAt) - new Date(y.dueAt));

// معرّفات من لم ينجز (للتذكير)
export const unfinishedIds = (students) => (students || []).filter((s) => s.status === 'pending' || s.status === 'overdue').map((s) => s.id);

export function validateAssignment({ lessonId, due, minPct, note }, now = Date.now()) {
  const errs = [];
  if (!lessonId) errs.push('اختر الدرس');
  const t = Date.parse(due);
  if (!(t > now + 5 * 60_000)) errs.push('الموعد يجب أن يكون بعد 5 دقائق على الأقل');
  else if (t > now + 180 * 864e5) errs.push('الموعد بعيد (الحد 180 يوماً)');
  if (![0, 50, 60, 70, 80, 90].includes(Number(minPct))) errs.push('نسبة النجاح غير صالحة');
  if (String(note || '').length > 120) errs.push('الملاحظة أطول من 120 حرفاً');
  return errs;
}

// نص إشعار الواجب (العنوان ≤ 60 والنص ≤ 200 كما تشترط send-push)
export function announcement({ label, dueAt, note }, locale = 'ar-u-nu-latn') {
  const when = new Date(dueAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const body = `${label}: أنجز اختبار الدرس قبل ${when}.` + (note ? ' ' + note : '');
  return { title: 'واجب جديد 📝', body: body.slice(0, 200) };
}
export function reminder({ label, dueAt }, now = Date.now()) {
  const { text } = dueInfo(dueAt, now);
  return { title: 'تذكير بالواجب ⏰', body: `${label}: ${text}. لا يزال أمامك اختبار الدرس لتنجزه.`.slice(0, 200) };
}

// قيمة حقل datetime-local بتوقيت الجهاز
export const localInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
// الموعد الافتراضي: غداً 8 مساءً
export function defaultDue(now = new Date()) {
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  d.setHours(20, 0, 0, 0);
  return localInput(d);
}
