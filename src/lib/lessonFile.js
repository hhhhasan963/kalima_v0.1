// صيغة ملف الدرس (schema 2 و 3) والتحقق منها. schema 3 = بنك أسئلة بمجموعات وصيغ + كلمات مفتاحية (انظر content/README.md). تُستخدم في صفحة المعلم داخل التطبيق وفي أداة الرفع tools/import-lessons.mjs.
//
// اسم الملف:  G{الصف}[-الفرع]-{الكتاب}-U{الوحدة}[نوع].json   (الفرع للصفوف ذات الفرع: G11-SCIENCE-SB-U1.json)
//   G9-SB-U6.json   درس الوحدة (u)            G9-SB-U6F.json  Focus on (f)
//   G9-SB-U6S.json  Stories Around the World (s)   G9-SB-U6R.json  مراجعة أو اختبار تقدّم بعد الوحدة 6 (r)
//   (الاسم القديم G9-SB-U6.5.json ما زال مقبولاً ويعني U6R)
// ويجب أن يطابق grade و stream و book و unit و type داخل الملف.

export const SUPPORTED_SCHEMAS = [2, 3];
export const SUPPORTED_SCHEMA = 3; // الأحدث
export const MAX_VARIANTS = 500; // الحد الأقصى لصيغ الأسئلة في الدرس (نفس حد قاعدة البيانات)
export const MAX_KEYWORDS = 100;
const ID_RE = /^[A-Za-z0-9_.:-]{1,40}$/;
export const SUPPORTED_SUBJECTS = ['english'];
export const FILE_NAME_HELP =
  'اسم الملف بالصيغة G9-SB-U13.json (الصف-الكتاب-الوحدة)، وللأنواع الأخرى حرف بعد الرقم: U6F (Focus on) · U6S (Stories Around the World) · U6R (مراجعة أو اختبار تقدّم)، وللصف ذي الفرع G11-SCIENCE-SB-U1.json';
const FILE_NAME_RE = /^G(\d{1,2})(?:-([A-Z]{3,20}))?-([A-Z]{2,4})-U(\d{1,2})(?:([FSR])|(\.5))?\.json$/i;

// ====== أنواع الدروس وترتيبها ======
// داخل كل وحدة (رقمها n) يأتي: u درس الوحدة الأساسي ← f «Focus on» ← s «Stories Around the World»
// ← r مراجعة (كتاب الطالب) أو اختبار تقدّم (كتاب النشاط). unit = رقم الوحدة التي يتبعها الدرس، وtype = نوعه.
// الصيغة القديمة (مراجعة = unit بالرقم x.5 وبلا type) ما زالت تُقرأ وتُعامل كنوع r بعد الوحدة x.
export const LESSON_TYPES = ['u', 'f', 's', 'r'];
export const TYPE_RANK = { u: 0, f: 1, s: 2, r: 3 };
export const TYPE_NAMES = { u: 'درس الوحدة', f: 'Focus on', s: 'Stories Around the World', r: 'مراجعة / اختبار تقدّم' };
export const LESSON_KINDS = ['unit', 'focus', 'stories', 'review', 'test'];
// هل قاعدة البيانات تدعم الأنواع الجديدة (عمود lessons.type ودوال الاستيراد والقراءة المحدّثة)؟
// true بعد ترحيل القاعدة (طُبّق في V0.14). لو أُعيدت إلى false يُمنع رفع f و s و r (كانت ستستبدل درس الوحدة نفسه).
export const DB_SUPPORTS_LESSON_TYPES = true;

const isStr = (x) => typeof x === 'string' && x.trim().length > 0;

// معرّف الدرس (g9-sb-6 · g9-sb-6f · g9-sb-6_5) ← رقم الوحدة والنوع. «_5» هو المعرّف القديم لدرس المراجعة.
export function parseLessonId(id) {
  const m = /-(\d+)(_5|[fsr])?$/.exec(String(id || ''));
  return m ? { unitNo: parseInt(m[1], 10), type: m[2] === '_5' ? 'r' : m[2] || 'u' } : null;
}

// رقم الوحدة ونوع الدرس لأي كائن درس (ملف أو صف من القاعدة أو درس محمَّل): من type و unit، وإلا من المعرّف.
export function lessonKey(o) {
  const x = o || {};
  const hasType = LESSON_TYPES.includes(x.type);
  if (Number.isFinite(x.unit)) return { unitNo: Math.floor(x.unit), type: hasType ? x.type : Number.isInteger(x.unit) ? 'u' : 'r' };
  const p = parseLessonId(x.id);
  if (p) return { unitNo: p.unitNo, type: hasType ? x.type : p.type };
  return { unitNo: 0, type: hasType ? x.type : 'u' };
}
export const lessonTypeOf = (o) => lessonKey(o).type;
export const unitNoOf = (o) => lessonKey(o).unitNo;
export const lessonKindOf = (o) => {
  const t = lessonTypeOf(o);
  return t === 'u' ? 'unit' : t === 'f' ? 'focus' : t === 's' ? 'stories' : String((o && (o.book || o.bookCode)) || '').toLowerCase().endsWith('wb') ? 'test' : 'review';
};

// ترتيب الدروس: الكتاب ← رقم الوحدة ← النوع (u ثم f ثم s ثم r). يعمل على الدروس الجديدة والقديمة معاً.
export function compareLessons(a, b) {
  const ka = lessonKey(a);
  const kb = lessonKey(b);
  return (
    String(a.book || a.bookCode || '').localeCompare(String(b.book || b.bookCode || '')) ||
    ka.unitNo - kb.unitNo ||
    TYPE_RANK[ka.type] - TYPE_RANK[kb.type] ||
    String(a.id || '').localeCompare(String(b.id || ''))
  );
}

// العنوان والرمز الافتراضيان إن لم تقدّمهما القاعدة. n = ترتيب المراجعة داخل الكتاب (R1, R2 / P1, P2)
export function defaultLabel(type, book, unitNo) {
  if (type === 'f') return 'Focus on';
  if (type === 's') return 'Stories Around the World';
  if (type === 'r') return String(book || '').toLowerCase().endsWith('wb') ? 'Progress Test' : 'Review';
  return 'Unit ' + unitNo;
}
export function defaultShort(type, book, unitNo, n) {
  if (type === 'f') return 'F' + unitNo;
  if (type === 's') return 'S' + unitNo;
  if (type === 'r') return (String(book || '').toLowerCase().endsWith('wb') ? 'P' : 'R') + (n || unitNo);
  return String(unitNo);
}

// معرّف الدرس في القاعدة (نفس قاعدة الدالتين import_lesson و teacher_import_lesson: معرّف الصف ثم الكتاب ثم الوحدة)
// الصف يُحدَّد بـ(المادة، الرقم، الفرع) فمعرّفه g9 أو english-g11-science، ومعرّف الدرس مثل english-g11-science-sb-1
//   قاعدة قديمة: g9-sb-6 · وللمراجعة g9-sb-6_5     ·     قاعدة تدعم الأنواع: g9-sb-6 · g9-sb-6f · g9-sb-6s · g9-sb-6r
export function lessonIdOf(o) {
  const gid = gradeIdOf(o.grade, o.stream || null, String(o.subject || 'english').toLowerCase());
  const book = String(o.book).toLowerCase();
  if (DB_SUPPORTS_LESSON_TYPES) {
    const { unitNo, type } = lessonKey(o);
    return `${gid}-${book}-${unitNo}${type === 'u' ? '' : type}`;
  }
  const u = Number.isInteger(o.unit) ? String(o.unit) : String(o.unit).replace('.', '_');
  return `${gid}-${book}-${u}`;
}

// الحمولة المرسلة إلى القاعدة: قاعدة تدعم الأنواع ← الصيغة الجديدة دائماً (تُحوَّل مراجعة x.5 القديمة إلى unit=x و type=r)؛
// قاعدة قديمة ← بلا type (لا تعرفه): درس الوحدة كما هو، والمراجعة القديمة x.5 كما هي.
export function toDbPayload(o) {
  if (DB_SUPPORTS_LESSON_TYPES) {
    const { unitNo, type } = lessonKey(o);
    return { ...o, unit: unitNo, type };
  }
  const { type, ...rest } = o; // eslint-disable-line no-unused-vars
  return rest;
}

// اسم الملف الصحيح لدرس (للتحميل). الفرع يُضاف للصفوف ذات الفرع حتى لا يتعارض ملفا العلمي والأدبي
export const fileNameFor = (o) => {
  const { unitNo, type } = lessonKey(o);
  return `G${o.grade}${o.stream ? '-' + String(o.stream).toUpperCase() : ''}-${String(o.book).toUpperCase()}-U${unitNo}${type === 'u' ? '' : type.toUpperCase()}.json`;
};

export function parseFileName(name) {
  const m = FILE_NAME_RE.exec(name || '');
  if (!m) return null;
  return { grade: parseInt(m[1], 10), stream: m[2] ? m[2].toLowerCase() : null, book: m[3].toLowerCase(), unit: parseInt(m[4], 10), type: m[5] ? m[5].toLowerCase() : m[6] ? 'r' : 'u' };
}

// يطابق اسم الملف مع محتواه
// الفرع في اسم الملف يجوز أن يكون اختصاراً لما داخل الملف (SCI ↔ scientific · LIT ↔ literary) أو العكس؛ لكن علمي ≠ أدبي
const streamMatches = (fromName, fromFile) => {
  const a = String(fromName || '').toLowerCase();
  const b = String(fromFile || '').toLowerCase();
  if (!a || !b) return a === b;
  return a === b || a.startsWith(b) || b.startsWith(a);
};

export function checkFileName(name, o) {
  const n = parseFileName(name);
  if (!n) return [`اسم الملف «${name}» غير صحيح. ${FILE_NAME_HELP}`];
  const errs = [];
  if (o && o.grade !== undefined && n.grade !== o.grade) errs.push(`اسم الملف يقول الصف ${n.grade} لكن الملف يقول grade = ${o.grade}`);
  if (o && !streamMatches(n.stream, o.stream)) errs.push(`اسم الملف ${n.stream ? 'يذكر الفرع ' + n.stream.toUpperCase() : 'لا يذكر فرعاً'} لكن الملف يقول stream = ${o.stream ? o.stream : 'null'}`);
  if (o && o.book !== undefined && String(o.book).toLowerCase() !== n.book) errs.push(`اسم الملف يقول الكتاب ${n.book.toUpperCase()} لكن الملف يقول book = ${o.book}`);
  if (o && typeof o.unit === 'number') {
    const k = lessonKey(o);
    if (n.unit !== k.unitNo) errs.push(`اسم الملف يقول الوحدة ${n.unit} لكن الملف يقول unit = ${o.unit}`);
    else if (n.type !== k.type) errs.push(`اسم الملف يقول النوع ${n.type} (${TYPE_NAMES[n.type]}) لكن الملف يقول ${k.type} (${TYPE_NAMES[k.type]})`);
  }
  return errs;
}

const isGroup = (q) => !!q && typeof q === 'object' && Array.isArray(q.variants);
// صيغة سؤال واحدة (اختيار من متعدد أو صح/خطأ). w = موضعها في رسالة الخطأ
function checkVariant(q, w, errs) {
  if (!q || !isStr(q.q) || !Number.isInteger(q.a)) return errs.push(`${w}: q و a (رقم الإجابة) مطلوبان`);
  if (q.tf) {
    if (q.a !== 0 && q.a !== 1) errs.push(`${w} (صح/خطأ): a يجب أن تكون 0 (صح) أو 1 (خطأ)`);
  } else if (!Array.isArray(q.o) || q.o.length < 2 || !q.o.every(isStr)) errs.push(`${w}: o يجب أن تكون قائمة خيارين على الأقل`);
  else {
    if (q.a < 0 || q.a >= q.o.length) errs.push(`${w}: رقم الإجابة ${q.a} غير موجود بين ${q.o.length} خيارات`);
    if (q.oa !== undefined && (!Array.isArray(q.oa) || q.oa.length !== q.o.length || !q.oa.every((t) => typeof t === 'string')))
      errs.push(`${w}: oa (ترجمة الخيارات) يجب أن تكون قائمة بنفس عدد الخيارات`);
  }
  if (q.qa !== undefined && typeof q.qa !== 'string') errs.push(`${w}: qa (ترجمة السؤال) يجب أن تكون نصاً`);
}

// مجموعة أسئلة: فكرة واحدة بعدة صيغ
function checkGroup(g, i, nSent, ids, errs) {
  const w = `المجموعة ${i + 1}` + (g.id ? ` (${g.id})` : '');
  if (g.id !== undefined) {
    if (typeof g.id !== 'string' || !ID_RE.test(g.id)) errs.push(`${w}: id حروف إنكليزية وأرقام و _ - . : فقط وبحد أقصى 40 حرفاً`);
    else if (ids.has(g.id)) errs.push(`${w}: المعرّف مكرر`);
    else ids.add(g.id);
  }
  if (g.cat !== undefined && g.cat !== 'comp' && g.cat !== 'vocab') errs.push(`${w}: cat يجب أن تكون "comp" (فهم النص) أو "vocab" (مفردات)`);
  if (g.ref !== undefined && (!Array.isArray(g.ref) || g.ref.some((r) => !Number.isInteger(r) || r < 0 || (nSent && r >= nSent))))
    errs.push(`${w}: ref قائمة أرقام جمل ضمن نطاق sentences (تبدأ من 0)`);
  if (!g.variants.length) errs.push(`${w}: variants فارغة`);
  g.variants.forEach((v, k) => {
    checkVariant(v, `${w}، الصيغة ${k + 1}`, errs);
    if (g.cat === 'vocab' && v && v.tf) errs.push(`${w}، الصيغة ${k + 1}: مجموعة المفردات اختيار من متعدد فقط`);
  });
}

// يرجع قائمة أخطاء (فارغة = سليم). نفس شروط قاعدة البيانات لتظهر الأخطاء قبل الرفع وبرسالة واضحة.
export function validateLesson(o) {
  const errs = [];
  if (!o || typeof o !== 'object' || Array.isArray(o)) return ['الملف ليس كائن JSON'];
  if (o.schema !== undefined && !SUPPORTED_SCHEMAS.includes(o.schema)) errs.push(`schema = ${o.schema} غير مدعوم (المدعوم: ${SUPPORTED_SCHEMAS.join(' أو ')})`);
  if (o.subject !== undefined && !SUPPORTED_SUBJECTS.includes(String(o.subject).toLowerCase())) errs.push(`subject = «${o.subject}» غير مدعوم (المدعوم: ${SUPPORTED_SUBJECTS.join(', ')})`);
  if (o.stream !== undefined && o.stream !== null && !isStr(o.stream)) errs.push('stream يجب أن يكون null أو نصاً');
  if (!Number.isInteger(o.grade)) errs.push('grade مطلوب ويجب أن يكون رقماً صحيحاً (مثل 9)');
  if (!isStr(o.book) || !/^[a-z]{2,4}$/i.test(o.book)) errs.push('book مطلوب (مثل "sb" أو "wb")');
  if (o.type !== undefined && !LESSON_TYPES.includes(o.type)) errs.push('type يجب أن يكون "u" أو "f" أو "s" أو "r" (' + LESSON_TYPES.map((t) => t + ' = ' + TYPE_NAMES[t]).join(' · ') + ')');
  if (typeof o.unit !== 'number' || !isFinite(o.unit)) errs.push('unit مطلوب ويجب أن يكون رقماً (رقم الوحدة، مثل 4)');
  else if (LESSON_TYPES.includes(o.type)) {
    // الصيغة الجديدة: unit رقم صحيح هو الوحدة التي يتبعها الدرس، و type نوعه
    if (!Number.isInteger(o.unit) || o.unit < 1) errs.push('unit: رقم الوحدة التي يتبعها الدرس، عدد صحيح (مثل 6). لا يُكتب 6.5 مع type');
    else if (!DB_SUPPORTS_LESSON_TYPES && o.type !== 'u')
      errs.push(`نوع الدرس «${TYPE_NAMES[o.type]}» غير مفعّل في قاعدة البيانات بعد (يلزم ترحيل القاعدة أولاً)، فلا يُرفع الآن حتى لا يستبدل درساً آخر`);
  } else if (o.unit <= 0 || o.unit * 2 !== Math.round(o.unit * 2)) errs.push('unit: الأرقام المسموحة 4 أو 6.5 (نصف وحدة فقط، وهي الصيغة القديمة للمراجعة)');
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
  else {
    // كل عنصر: سؤال مسطّح (الصيغة القديمة) أو مجموعة { id, cat, ref, variants } (schema 3)
    const ids = new Set();
    const nSent = Array.isArray(o.sentences) ? o.sentences.length : 0;
    let total = 0;
    o.questions.forEach((q, i) => {
      if (isGroup(q)) {
        checkGroup(q, i, nSent, ids, errs);
        total += q.variants.length;
      } else {
        checkVariant(q, `السؤال ${i + 1}`, errs);
        total++;
      }
    });
    if (total > MAX_VARIANTS) errs.push(`عدد الأسئلة (الصيغ) ${total} أكثر من الحد ${MAX_VARIANTS}`);
  }
  if (o.keywords !== undefined) {
    if (!Array.isArray(o.keywords)) errs.push('keywords يجب أن تكون قائمة');
    else {
      if (o.keywords.length > MAX_KEYWORDS) errs.push(`عدد الكلمات المفتاحية ${o.keywords.length} أكثر من الحد ${MAX_KEYWORDS}`);
      const seen = new Set();
      o.keywords.forEach((k, i) => {
        const w = `الكلمة المفتاحية ${i + 1}`;
        if (!k || !isStr(k.w) || !isStr(k.d)) errs.push(`${w}: w (الكلمة) و d (شرحها بالإنكليزي) مطلوبان`);
        else if (seen.has(k.w)) errs.push(`${w}: «${k.w}» مكررة`);
        else seen.add(k.w);
        if (k && k.a !== undefined && typeof k.a !== 'string') errs.push(`${w}: a (المعنى العربي) يجب أن تكون نصاً`);
      });
    }
  }
  if (o.words !== undefined && (!o.words || typeof o.words !== 'object' || Array.isArray(o.words) || Object.values(o.words).some((v) => typeof v !== 'string')))
    errs.push('words يجب أن تكون كائناً {كلمة: معنى}');
  return errs;
}

export const summarize = (o) => ({
  sentences: o.sentences.length,
  questions: o.questions.reduce((n, q) => n + (isGroup(q) ? q.variants.length : 1), 0), // عدد الصيغ
  groups: o.questions.filter(isGroup).length,
  keywords: Array.isArray(o.keywords) ? o.keywords.length : 0,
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
