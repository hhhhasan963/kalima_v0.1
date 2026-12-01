// صيغة ملف الدرس (schema 2) والتحقق منها. تُستخدم في صفحة المعلم داخل التطبيق وفي أداة الرفع tools/import-lessons.mjs.
//
// اسم الملف:  G{الصف}-{الكتاب}-U{الوحدة}.json   مثل: G9-SB-U13.json  أو  G9-WB-U6.5.json
// وللصف ذي الفرع (علمي/أدبي) يُضاف الفرع:  G11-SCIENCE-SB-U1.json
// ويجب أن يطابق grade و stream و book و unit داخل الملف.

export const SUPPORTED_SCHEMA = 2;
export const SUPPORTED_SUBJECTS = ['english'];
export const FILE_NAME_HELP = 'اسم الملف بالصيغة G9-SB-U13.json (الصف-الكتاب-الوحدة)، وللصف ذي الفرع G11-SCIENCE-SB-U1.json';
const FILE_NAME_RE = /^G(\d{1,2})(?:-([A-Z]{3,20}))?-([A-Z]{2,4})-U(\d{1,2}(?:\.5)?)\.json$/i;

const isStr = (x) => typeof x === 'string' && x.trim().length > 0;

export function parseFileName(name) {
  const m = FILE_NAME_RE.exec(name || '');
  return m ? { grade: parseInt(m[1], 10), stream: m[2] ? m[2].toLowerCase() : null, book: m[3].toLowerCase(), unit: parseFloat(m[4]) } : null;
}

// معرّف الدرس في القاعدة (نفس قاعدة الدالة import_lesson: معرّف الكتاب ثم الوحدة).
// الصف يُحدَّد بـ(المادة، الرقم، الفرع) فمعرّفه g9 أو english-g11-science، ومعرّف الدرس مثل english-g11-science-sb-1
export function lessonIdOf(o) {
  const u = Number.isInteger(o.unit) ? String(o.unit) : String(o.unit).replace('.', '_');
  const gid = gradeIdOf(o.grade, o.stream || null, String(o.subject || 'english').toLowerCase());
  return `${gid}-${String(o.book).toLowerCase()}-${u}`;
}

// اسم الملف الصحيح لدرس (للتحميل). الفرع يُضاف للصفوف ذات الفرع حتى لا يتعارض ملفا العلمي والأدبي
export const fileNameFor = (o) =>
  `G${o.grade}${o.stream ? '-' + String(o.stream).toUpperCase() : ''}-${String(o.book).toUpperCase()}-U${Number(o.unit)}.json`;

// يطابق اسم الملف مع محتواه
export function checkFileName(name, o) {
  const n = parseFileName(name);
  if (!n) return [`اسم الملف «${name}» غير صحيح. ${FILE_NAME_HELP}`];
  const errs = [];
  if (o && o.grade !== undefined && n.grade !== o.grade) errs.push(`اسم الملف يقول الصف ${n.grade} لكن الملف يقول grade = ${o.grade}`);
  if (o && String(o.stream || '').toLowerCase() !== (n.stream || '')) errs.push(`اسم الملف ${n.stream ? 'يذكر الفرع ' + n.stream.toUpperCase() : 'لا يذكر فرعاً'} لكن الملف يقول stream = ${o.stream ? o.stream : 'null'}`);
  if (o && o.book !== undefined && String(o.book).toLowerCase() !== n.book) errs.push(`اسم الملف يقول الكتاب ${n.book.toUpperCase()} لكن الملف يقول book = ${o.book}`);
  if (o && typeof o.unit === 'number' && n.unit !== o.unit) errs.push(`اسم الملف يقول الوحدة ${n.unit} لكن الملف يقول unit = ${o.unit}`);
  return errs;
}

// يرجع قائمة أخطاء (فارغة = سليم). نفس شروط قاعدة البيانات لتظهر الأخطاء قبل الرفع وبرسالة واضحة.
export function validateLesson(o) {
  const errs = [];
  if (!o || typeof o !== 'object' || Array.isArray(o)) return ['الملف ليس كائن JSON'];
  if (o.schema !== undefined && o.schema !== SUPPORTED_SCHEMA) errs.push(`schema = ${o.schema} غير مدعوم (المدعوم: ${SUPPORTED_SCHEMA})`);
  if (o.subject !== undefined && !SUPPORTED_SUBJECTS.includes(String(o.subject).toLowerCase())) errs.push(`subject = «${o.subject}» غير مدعوم (المدعوم: ${SUPPORTED_SUBJECTS.join(', ')})`);
  if (o.stream !== undefined && o.stream !== null && !isStr(o.stream)) errs.push('stream يجب أن يكون null أو نصاً');
  if (!Number.isInteger(o.grade)) errs.push('grade مطلوب ويجب أن يكون رقماً صحيحاً (مثل 9)');
  if (!isStr(o.book) || !/^[a-z]{2,4}$/i.test(o.book)) errs.push('book مطلوب (مثل "sb" أو "wb")');
  if (typeof o.unit !== 'number' || !isFinite(o.unit)) errs.push('unit مطلوب ويجب أن يكون رقماً (مثل 4 أو 6.5)');
  else if (o.unit <= 0 || o.unit * 2 !== Math.round(o.unit * 2)) errs.push('unit: الأرقام المسموحة 4 أو 6.5 (نصف وحدة فقط)');
  if (o.label !== undefined && o.label !== null && !isStr(o.label)) errs.push('label يجب أن يكون نصاً');
  if (o.access !== undefined && !['open', 'members', 'closed'].includes(o.access)) errs.push('access يجب أن تكون open أو members أو closed');
  if (!isStr(o.title)) errs.push('title مطلوب');
  if (!Array.isArray(o.sentences) || !o.sentences.length) errs.push('sentences مطلوبة (قائمة غير فارغة)');
  else
    o.sentences.forEach((s, i) => {
      const ok =
        Array.isArray(s) && s.length >= 3 && isStr(s[0]) && typeof s[1] === 'string' && Number.isInteger(s[2]) &&
        (s.length === 3 || s[3] === 'q' || s[3] === 'h');
      if (!ok) errs.push(`الجملة ${i + 1}: الصيغة [إنكليزي، عربي، رقم الفقرة، "q" أو "h" اختياري]`);
    });
  if (!Array.isArray(o.questions)) errs.push('questions يجب أن تكون قائمة');
  else
    o.questions.forEach((q, i) => {
      const w = `السؤال ${i + 1}`;
      if (!q || !isStr(q.q) || !Number.isInteger(q.a)) return errs.push(`${w}: q و a (رقم الإجابة) مطلوبان`);
      if (q.tf) {
        if (q.a !== 0 && q.a !== 1) errs.push(`${w} (صح/خطأ): a يجب أن تكون 0 (صح) أو 1 (خطأ)`);
      } else if (!Array.isArray(q.o) || q.o.length < 2 || !q.o.every(isStr)) errs.push(`${w}: o يجب أن تكون قائمة خيارين على الأقل`);
      else if (q.a < 0 || q.a >= q.o.length) errs.push(`${w}: رقم الإجابة ${q.a} غير موجود بين ${q.o.length} خيارات`);
    });
  if (o.words !== undefined && (!o.words || typeof o.words !== 'object' || Array.isArray(o.words) || Object.values(o.words).some((v) => typeof v !== 'string')))
    errs.push('words يجب أن تكون كائناً {كلمة: معنى}');
  return errs;
}

export const summarize = (o) => ({
  sentences: o.sentences.length,
  questions: o.questions.length,
  words: o.words ? Object.keys(o.words).length : 0,
});

// ====== الصفوف والكتب (أدوات المعلم) ======
// المواد المدعومة (حالياً الإنكليزية فقط). [القيمة، الاسم الظاهر]
export const SUBJECTS = [['english', 'اللغة الإنكليزية']];
// نوع الصف (الفرع): null للصفوف التي لا علمي/أدبي فيها
export const STREAMS = [
  [null, 'بدون فرع'],
  ['science', 'علمي'],
  ['literary', 'أدبي'],
];
export const streamLabel = (s) => (STREAMS.find(([v]) => v === (s || null)) || [null, s || ''])[1];
export const subjectLabel = (s) => (SUBJECTS.find(([v]) => v === s) || [null, s || ''])[1];

// أنواع القفل (نفس أنواع الدروس)
export const ACCESS_TYPES = [
  ['open', '🔓 مفتوح للجميع'],
  ['members', '🔒 للمسجّلين فقط (مقفل للزوار)'],
  ['closed', '⛔ مقفل للجميع («قريباً»)'],
];

// معرّف الصف كما تبنيه الدالة teacher_save_grade في قاعدة البيانات:
//   الإنكليزية بلا فرع: g9 · غير ذلك (فرع أو مادة أخرى): english-g11-science
export const gradeIdOf = (grade, stream, subject = 'english') =>
  subject === 'english' && !stream ? `g${grade}` : `${subject}-g${grade}` + (stream ? '-' + stream : '');
// رقم الصف من معرّفه: g9 ← 9 · english-g11-science ← 11 · g11-science ← 11
export const gradeNumberOf = (id) => {
  const m = String(id).match(/(?:^|-)g(\d+)/);
  return m ? m[1] : String(id);
};
export const bookIdOf = (gradeId, code) => `${gradeId}-${String(code || '').toLowerCase()}`;

// نموذج «إضافة صف». يرجع قائمة أخطاء (فارغة = سليم)
export function validateGradeForm(f, existingIds = []) {
  const errs = [];
  if (!SUBJECTS.some(([v]) => v === f.subject)) errs.push('اختر المادة');
  const n = Number(f.grade);
  if (!Number.isInteger(n) || n < 1 || n > 13) errs.push('رقم الصف يجب أن يكون رقماً صحيحاً من 1 إلى 13');
  if (!STREAMS.some(([v]) => v === (f.stream || null))) errs.push('نوع الصف غير صالح');
  const title = String(f.title || '').trim();
  if (!title) errs.push('اكتب الاسم الذي سيظهر في التطبيق (مثل «الصف التاسع»)');
  else if (title.length > 60) errs.push('الاسم طويل (الحد 60 حرفاً)');
  if (!ACCESS_TYPES.some(([v]) => v === f.access)) errs.push('نوع القفل غير صالح');
  const gid = gradeIdOf(n, f.stream || null, f.subject);
  if (!errs.length && existingIds.includes(gid)) errs.push('هذا الصف موجود مسبقاً (' + gid + ')');
  return errs;
}

// نموذج «إضافة كتاب»
export function validateBookForm(f, gradeId, existingIds = []) {
  const errs = [];
  const code = String(f.code || '').trim();
  if (!/^[a-z]{2,4}$/i.test(code)) errs.push('رمز الكتاب: 2 إلى 4 حروف إنكليزية فقط (مثل sb أو wb)');
  const en = String(f.title || '').trim();
  const ar = String(f.titleAr || '').trim();
  if (!en && !ar) errs.push('اكتب اسم الكتاب (بالعربي أو بالإنكليزي على الأقل)');
  if (en.length > 60 || ar.length > 60) errs.push('اسم الكتاب طويل (الحد 60 حرفاً)');
  if (String(f.subtitle || '').length > 80) errs.push('الوصف القصير طويل (الحد 80 حرفاً)');
  if (String(f.listTitle || '').length > 60) errs.push('عنوان قائمة الدروس طويل (الحد 60 حرفاً)');
  if (!errs.length && existingIds.includes(bookIdOf(gradeId, code))) errs.push('هذا الكتاب موجود مسبقاً في الصف (' + bookIdOf(gradeId, code) + ')');
  return errs;
}
