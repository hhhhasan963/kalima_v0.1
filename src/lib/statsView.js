// دوال عرض إحصاءات الطلاب (نقية، بلا واجهة): ترتيب الأسئلة وتنسيق الأرقام
export const SECTION_NAMES = { tf: 'صح أو خطأ', mcq: 'اختر الإجابة الصحيحة', words: 'مفردات وكلمات مفتاحية' };
export const CAT_NAMES = { comp: 'فهم النص', vocab: 'مفردات', key: 'كلمات مفتاحية' };
export const PERIODS = [
  { days: 7, label: '7 أيام' },
  { days: 30, label: '30 يوماً' },
  { days: null, label: 'الكل' },
];
export const MIN_SEEN = 3; // أقل عدد إجابات لاعتبار نسبة الخطأ ذات معنى

// مستوى الصعوبة من نسبة الخطأ: bad ≥ 50% · mid ≥ 25% · ok
export const levelOf = (pct) => (pct >= 50 ? 'bad' : pct >= 25 ? 'mid' : 'ok');

// نتيجة كل قسم بالترتيب المعروف (يُهمل ما لا بيانات له)
export function sectionRows(sections) {
  const s = sections || {};
  return Object.keys(SECTION_NAMES)
    .filter((k) => s[k] && s[k].t > 0)
    .map((k) => ({ k, name: SECTION_NAMES[k], c: s[k].c, t: s[k].t, pct: Math.round((s[k].c * 100) / s[k].t) }));
}

// الأسئلة الأصعب: تصفية حسب النوع وأدنى عدد إجابات، ثم الأكثر خطأً (ثم الأكثر إجابة)
export function hardest(questions, { cat = '', minSeen = MIN_SEEN } = {}) {
  return (questions || [])
    .filter((q) => (!cat || q.cat === cat) && q.seen >= minSeen)
    .slice()
    .sort((a, b) => b.wrong_pct - a.wrong_pct || b.wrong - a.wrong || b.seen - a.seen);
}

// أنواع الأسئلة الموجودة فعلاً في النتيجة (لأزرار التصفية)
export const catsOf = (questions) => ['comp', 'vocab', 'key'].filter((c) => (questions || []).some((q) => q.cat === c));

// «3 طلاب» · «طالب واحد» · «طالبان»
export const studentsText = (n) => (n === 1 ? 'طالب واحد' : n === 2 ? 'طالبان' : n >= 3 && n <= 10 ? n + ' طلاب' : n + ' طالباً');
export const timesText = (n) => (n === 1 ? 'مرة واحدة' : n === 2 ? 'مرتين' : n >= 3 && n <= 10 ? n + ' مرات' : n + ' مرة');

// أيام آخر أسبوعين للرسم البياني: ارتفاع كل عمود نسبةً لأعلى يوم
export function dailyBars(daily) {
  const max = Math.max(1, ...(daily || []).map((d) => d.n));
  return (daily || []).map((d) => ({ ...d, h: d.n ? Math.max(8, Math.round((d.n / max) * 100)) : 0 }));
}

export function statsError(e) {
  const msg = (e && e.message) || '';
  if (e && e.code === '42501') return 'هذه الميزة للمعلمين فقط.';
  if (e && (e.code === '42883' || e.code === 'PGRST202' || /could not find the function|does not exist/i.test(msg)))
    return 'دوال الإحصاء غير موجودة في القاعدة بعد. شغّل ملف supabase/teacher-quiz-stats.sql مرة واحدة.';
  if (/fetch|network/i.test(msg)) return 'تعذّر الاتصال بالإنترنت.';
  return msg || 'حدث خطأ غير متوقع.';
}
