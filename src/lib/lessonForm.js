// تحويل الدرس بين «ملف JSON» و«نموذج التحرير» الذي يراه المعلم، مع رسائل أخطاء بلغة بسيطة.
//
// الأسئلة في النموذج دائماً مجموعات (groups): كل مجموعة فكرة واحدة بعدة صيغ (variants).
// الدرس القديم (أسئلة مسطّحة) يُفتح كمجموعات بصيغة واحدة، ويُحفظ كما كان (schema 2) ما لم يستعمل المعلم ميزات البنك
// (صيغ متعددة، ترجمة، مفردات، كلمات مفتاحية)، وعندها يُحفظ schema 3.
import { DB_SUPPORTS_LESSON_TYPES, MAX_KEYWORDS, MAX_VARIANTS, lessonKey, validateLesson } from './lessonFile.js';

export const KIND_LABELS = { '': 'نص عادي', h: 'عنوان', q: 'اقتباس' };
export const GROUP_CATS = { comp: 'فهم النص', vocab: 'مفردات' };
export const emptySentence = () => ({ en: '', ar: '', kind: '', newPara: false });

// صيغة سؤال: type = mc (اختيار من متعدد) | tf (صح/خطأ). oa = ترجمة الخيارات، qa = ترجمة السؤال
export const emptyVariant = (type) =>
  type === 'tf'
    ? { type: 'tf', q: '', options: ['', ''], oa: ['', ''], correct: -1, e: '', qa: '' }
    : { type: 'mc', q: '', options: ['', '', '', ''], oa: ['', '', '', ''], correct: -1, e: '', qa: '' };
export const emptyMc = () => emptyVariant('mc');
export const emptyTf = () => emptyVariant('tf');
export const emptyKeyword = () => ({ w: '', d: '', a: '' });

// معرّف مجموعة جديدة: c01 c02... لفهم النص و v01 v02... للمفردات. لا يُعاد استعمال معرّف استُعمل (حتى لو حُذف) لأن إحصاء الطلاب مرتبط به
export function nextGroupId(f, cat) {
  const p = cat === 'vocab' ? 'v' : 'c';
  const used = new Set([...(f.usedIds || []), ...f.groups.map((g) => g.id)]);
  let n = 0;
  used.forEach((id) => {
    const m = new RegExp('^' + p + '(\\d+)$').exec(id);
    if (m) n = Math.max(n, +m[1]);
  });
  let id;
  do id = p + String(++n).padStart(2, '0');
  while (used.has(id));
  return id;
}

// الجملة تبدأ فقرة جديدة إذا: هي الأولى، أو اختار المعلم ذلك، أو هي عنوان، أو التي قبلها عنوان
export const startsNewParagraph = (sentences, i) =>
  i === 0 || !!sentences[i].newPara || sentences[i].kind === 'h' || (i > 0 && sentences[i - 1].kind === 'h');

// عند حذف جملة أو نقلها أو إضافة جملة قبل أخرى تتغير أرقام الجمل: نعدّل ref في المجموعات (fn: رقم قديم ← رقم جديد أو null للحذف)
export const mapRefs = (groups, fn) =>
  groups.map((g) => (g.ref.length ? { ...g, ref: [...new Set(g.ref.map(fn).filter((x) => x !== null))].sort((a, b) => a - b) } : g));

// unit و type لأساس النموذج. القاعدة تصدّر لغير درس الوحدة unit بصيغة قديمة (المراجعة x.5 · Focus on x.1 · Stories x.2)
// لحماية التطبيقات القديمة؛ هنا نحوّله إلى رقم الوحدة الصحيح + النوع.
function baseUnitType(o) {
  if (!DB_SUPPORTS_LESSON_TYPES) return { unit: Number(o.unit), ...(o.type ? { type: o.type } : {}) };
  const k = lessonKey({ unit: Number(o.unit), type: o.type });
  return { unit: k.unitNo, type: k.type };
}

const variantFromFile = (v) =>
  v.tf
    ? { type: 'tf', q: v.q, options: ['', ''], oa: ['', ''], correct: v.a, e: v.e || '', qa: v.qa || '' }
    : { type: 'mc', q: v.q, options: [...v.o], oa: v.oa ? [...v.oa] : v.o.map(() => ''), correct: v.a, e: v.e || '', qa: v.qa || '' };

export function fileToForm(o) {
  let prev = null;
  const groups = (o.questions || []).map((q, i) =>
    Array.isArray(q.variants)
      ? { id: q.id || 'q' + (i + 1), cat: q.cat === 'vocab' ? 'vocab' : 'comp', ref: Array.isArray(q.ref) ? [...q.ref] : [], variants: q.variants.map(variantFromFile) }
      : { id: 'q' + (i + 1), cat: 'comp', ref: [], variants: [variantFromFile(q)] }
  );
  return {
    base: { schema: 2, subject: o.subject || 'english', grade: o.grade, stream: o.stream ?? null, book: o.book, ...baseUnitType(o) },
    label: o.label || '',
    title: o.title || '',
    titleAr: o.titleAr || '',
    sentences: (o.sentences || []).map((s) => {
      const row = { en: s[0], ar: s[1], kind: s[3] || '', newPara: s[2] !== prev };
      prev = s[2];
      return row;
    }),
    groups,
    usedIds: groups.map((g) => g.id), // معرّفات لا يُعاد استعمالها في هذه الجلسة
    keywords: (o.keywords || []).map((k) => ({ w: k.w, d: k.d, a: k.a || '' })),
    words: Object.entries(o.words || {}).map(([w, m]) => ({ w, m })),
  };
}

// الدرس «بسيط» إن لم يستعمل ميزات البنك ← يُحفظ بالصيغة القديمة schema 2 تماماً كما كان
export const isSimple = (f) =>
  !f.keywords.length &&
  f.groups.every(
    (g) => g.cat === 'comp' && g.variants.length === 1 && /^q\d+$/.test(g.id) && !g.ref.length && !g.variants[0].qa.trim() && !g.variants[0].oa.some((x) => x.trim())
  );

const variantToFile = (v) => {
  const qa = v.qa.trim();
  if (v.type === 'tf') return { q: v.q.trim(), tf: 1, a: v.correct, e: v.e.trim(), ...(qa ? { qa } : {}) };
  const out = { q: v.q.trim(), o: v.options.map((x) => x.trim()), a: v.correct, e: v.e.trim() };
  // ترجمة الخيارات تُحفظ فقط إن كُتبت كلها (القاعدة تشترط نفس عدد الخيارات)
  if (v.oa.length === v.options.length && v.oa.every((x) => x.trim())) out.oa = v.oa.map((x) => x.trim());
  if (qa) out.qa = qa;
  return out;
};

export function formToFile(f) {
  let para = -1;
  const sentences = f.sentences.map((s, i) => {
    if (startsNewParagraph(f.sentences, i)) para++;
    const row = [s.en.trim(), s.ar.trim(), para];
    if (s.kind) row.push(s.kind);
    return row;
  });
  const words = {};
  f.words.forEach(({ w, m }) => {
    const k = w.trim().toLowerCase();
    if (k && m.trim()) words[k] = m.trim();
  });
  const simple = isSimple(f);
  const out = { ...f.base, schema: simple ? 2 : 3, label: f.label.trim() || undefined, title: f.title.trim(), titleAr: f.titleAr.trim(), sentences };
  if (simple) out.questions = f.groups.map((g) => variantToFile(g.variants[0]));
  else {
    out.keywords = f.keywords.filter((k) => k.w.trim() || k.d.trim()).map((k) => ({ w: k.w.trim(), d: k.d.trim(), ...(k.a.trim() ? { a: k.a.trim() } : {}) }));
    out.questions = f.groups.map((g) => ({ id: g.id, cat: g.cat, ref: g.ref, variants: g.variants.map(variantToFile) }));
  }
  out.words = words;
  if (!out.label) delete out.label;
  return out;
}

// ما يُقارَن لمعرفة وجود تعديلات غير محفوظة (بدون usedIds)
export const snapOf = (f) => JSON.stringify({ ...f, usedIds: undefined });

// أخطاء بلغة المعلم، مصنّفة حسب التبويب. مصفوفة فارغة = جاهز للحفظ.
export function formErrors(f) {
  const errs = [];
  const add = (tab, msg) => errs.push({ tab, msg });
  if (!f.title.trim()) add('info', 'اكتب عنوان الدرس بالإنكليزية.');
  if (!f.sentences.length) add('text', 'أضف جملة واحدة على الأقل.');
  f.sentences.forEach((s, i) => {
    if (!s.en.trim()) add('text', `الجملة ${i + 1}: اكتب النص الإنكليزي.`);
    if (!s.ar.trim()) add('text', `الجملة ${i + 1}: اكتب الترجمة العربية.`);
  });
  let total = 0;
  const ids = new Set();
  f.groups.forEach((g, gi) => {
    const w = `المجموعة ${gi + 1}` + (/^q\d+$/.test(g.id) && g.variants.length === 1 ? '' : ` (${g.id})`);
    if (ids.has(g.id)) add('questions', `${w}: المعرّف مكرر.`);
    ids.add(g.id);
    if (!g.variants.length) add('questions', `${w}: أضف صيغة واحدة على الأقل.`);
    g.ref.forEach((r) => {
      if (r < 0 || r >= f.sentences.length) add('questions', `${w}: رقم الجملة ${r + 1} غير موجود في النص.`);
    });
    g.variants.forEach((v, vi) => {
      total++;
      const vw = g.variants.length === 1 ? w : `${w}، الصيغة ${vi + 1}`;
      if (!v.q.trim()) add('questions', `${vw}: اكتب نص السؤال.`);
      if (g.cat === 'vocab') {
        if (v.type === 'tf') add('questions', `${vw}: المفردات اختيار من متعدد فقط (غيّر النوع أو احذف الصيغة).`);
        else if (!v.q.includes('___')) add('questions', `${vw}: جملة المفردات تحتاج فراغاً مكتوباً ___ .`);
      }
      if (v.type === 'tf') {
        if (v.correct !== 0 && v.correct !== 1) add('questions', `${vw}: حدّد هل العبارة صح أم خطأ.`);
      } else {
        v.options.forEach((o, k) => {
          if (!o.trim()) add('questions', `${vw}: الخيار ${k + 1} فارغ (املأه أو احذفه).`);
        });
        if (v.correct < 0 || v.correct >= v.options.length) add('questions', `${vw}: حدّد الإجابة الصحيحة.`);
        const filled = v.oa.filter((x) => x.trim()).length;
        if (filled && filled !== v.options.length) add('questions', `${vw}: أكمل ترجمة كل الخيارات أو امسحها كلها.`);
      }
    });
  });
  if (total > MAX_VARIANTS) add('questions', `عدد الصيغ ${total} أكثر من الحد ${MAX_VARIANTS}.`);

  if (f.keywords.length > MAX_KEYWORDS) add('keywords', `عدد الكلمات المفتاحية أكثر من الحد ${MAX_KEYWORDS}.`);
  const kseen = new Set();
  f.keywords.forEach((k, i) => {
    const w = k.w.trim();
    if (!w && !k.d.trim() && !k.a.trim()) return;
    if (!w) add('keywords', `الكلمة المفتاحية ${i + 1}: اكتب الكلمة.`);
    else if (!k.d.trim()) add('keywords', `الكلمة المفتاحية «${w}»: اكتب شرحها بالإنكليزية.`);
    else if (kseen.has(w)) add('keywords', `الكلمة المفتاحية «${w}» مكررة.`);
    kseen.add(w);
  });

  const seen = new Set();
  f.words.forEach(({ w, m }) => {
    const k = w.trim().toLowerCase();
    if (!k && !m.trim()) return;
    if (!k) add('words', `هناك معنى بدون كلمة: «${m.trim().slice(0, 20)}».`);
    else if (!m.trim()) add('words', `الكلمة «${k}» بدون معنى.`);
    else if (seen.has(k)) add('words', `الكلمة «${k}» مكررة.`);
    seen.add(k);
  });
  if (!errs.length) {
    // حماية إضافية: نفس مدقّق الملفات المستخدم في الرفع
    validateLesson(formToFile(f)).forEach((e) => add('info', e));
  }
  return errs;
}
