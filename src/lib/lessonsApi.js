import { supabase } from './supabase.js';
import { LESSON_KINDS, compareLessons, defaultLabel, defaultShort, lessonKey, lessonKindOf } from './lessonFile.js';

// ذاكرة المتصفح (V1.01): كل درس يُحفظ مع رقم تعديله (rev). نسخة الزائر والمسجّل منفصلتان
// حتى لا يرى الزائر دروساً كانت محفوظة لمستخدم مسجّل.
const CAT_KEY = 'kalima:v2:catalog';
const DICT_KEY = 'kalima:v2:dict';
const lessonsKey = (g, audience) => 'kalima:v2:lessons:' + g + ':' + audience;
const isStr = (x) => typeof x === 'string' && x.length > 0;

function readJSON(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function writeJSON(key, v) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {}
}

// يحذف نسخ الإصدار V1.00 المحفوظة (صيغة قديمة) لتوفير المساحة
export function purgeLegacyCache() {
  try {
    Object.keys(localStorage)
      .filter((k) => k === 'kalima:catalog' || k.startsWith('kalima:lessons:'))
      .forEach((k) => localStorage.removeItem(k));
  } catch {}
}

export function readCatalogCache() {
  const c = readJSON(CAT_KEY);
  return c && c.data && Array.isArray(c.data.grades) && c.data.grades.length ? c : null;
}
export function readDictCache() {
  const c = readJSON(DICT_KEY);
  return c && c.dict && typeof c.dict === 'object' ? c : null;
}
export function readLessonsCache(grade, audience = 'user') {
  const c = readJSON(lessonsKey(grade, audience));
  return c && Array.isArray(c.lessons) && c.lessons.length ? c : null;
}

export function validateCatalog(raw) {
  const ACCESS = ['open', 'members', 'closed'];
  // قفل الصف: open للجميع · members للمسجّلين فقط · closed «قريباً». الخادم القديم يرسل available فقط (true ← open، false ← closed)
  const grades = (raw && Array.isArray(raw.grades) ? raw.grades : []).filter(
    (g) => g && isStr(g.id) && isStr(g.title)
  ).map((g) => {
    const access = ACCESS.includes(g.access) ? g.access : g.available ? 'open' : 'closed';
    return { ...g, access, available: access !== 'closed', order: Number.isFinite(g.order) ? g.order : 0 };
  });
  const books = (raw && Array.isArray(raw.books) ? raw.books : []).filter(
    (b) => b && isStr(b.id) && isStr(b.grade) && isStr(b.code) && isStr(b.title)
  ).map((b) => ({ ...b, titleAr: b.titleAr || b.title, subtitle: b.subtitle || '', listTitle: b.listTitle || 'الدروس', order: Number.isFinite(b.order) ? b.order : 0 }));
  grades.sort((a, b) => a.order - b.order);
  books.sort((a, b) => a.order - b.order);
  return grades.length ? { grades, books } : null;
}

// هل يستطيع هذا الجمهور دخول الصف؟ audience: 'user' (مسجّل) أو 'guest' (زائر)
export const canEnterGrade = (g, audience) => !!g && (g.access === 'open' || (g.access === 'members' && audience === 'user'));

// صيغة سؤال واحدة صالحة؟ (نفس شروط الأسئلة المسطّحة + ترجمة اختيارية qa و oa)
function validVariant(q) {
  let ok = !!q && isStr(q.q) && Number.isInteger(q.a);
  if (ok && q.tf) return q.a === 0 || q.a === 1;
  if (ok) ok = Array.isArray(q.o) && q.o.length >= 2 && q.o.every(isStr) && q.a >= 0 && q.a < q.o.length;
  return ok;
}

// بنك الأسئلة (QB): مجموعات { id, c, r, v:[صيغ] }. تُحذف الصيغ والمجموعات الفاسدة ويُبلَّغ عنها بدل تعطيل الدرس
function normalizeBank(raw, where, problems) {
  const seen = new Set();
  const out = [];
  (Array.isArray(raw) ? raw : []).forEach((g, i) => {
    if (!g || !isStr(g.id) || !Array.isArray(g.v) || seen.has(g.id)) {
      problems.push(`${where}، المجموعة ${i + 1}: غير صالحة أو مكررة`);
      return;
    }
    const c = g.c === 'vocab' ? 'vocab' : 'comp';
    const v = g.v
      .filter((x, k) => {
        const ok = validVariant(x) && !(c === 'vocab' && x.tf);
        if (!ok) problems.push(`${where}، المجموعة ${g.id}، الصيغة ${k + 1}: غير صالحة`);
        return ok;
      })
      .map((x) => {
        const o = { ...x };
        if (o.tf) delete o.oa;
        else if (!(Array.isArray(o.oa) && o.oa.length === o.o.length && o.oa.every((t) => typeof t === 'string'))) delete o.oa;
        if (o.qa !== undefined && typeof o.qa !== 'string') delete o.qa;
        return o;
      });
    if (!v.length) return;
    seen.add(g.id);
    out.push({ id: g.id, c, r: Array.isArray(g.r) ? g.r.filter(Number.isInteger) : [], v });
  });
  return out;
}

// الكلمات المفتاحية (K): [{ w, d, a }]
function normalizeKeywords(raw) {
  const seen = new Set();
  return (Array.isArray(raw) ? raw : []).filter((k) => {
    const ok = k && isStr(k.w) && isStr(k.d) && !seen.has(k.w);
    if (ok) seen.add(k.w);
    return ok;
  }).map((k) => ({ w: k.w, d: k.d, a: typeof k.a === 'string' ? k.a : '' }));
}

// فحص دروس الصف القادمة من القاعدة: يحذف العناصر الفاسدة ويبلّغ عنها في الكونسول
// بدل أن يتعطل التطبيق كله بسبب سؤال واحد خاطئ.
export function validateBundle(raw) {
  const problems = [];
  const lessons = [];
  const list = raw && Array.isArray(raw.lessons) ? raw.lessons : [];

  for (const l of list) {
    const where = 'الدرس ' + (l && l.id !== undefined ? l.id : '?');
    if (!l || !isStr(l.id) || !isStr(l.book) || !Number.isFinite(l.unit) || !isStr(l.t)) {
      problems.push(where + ': بيانات الدرس ناقصة');
      continue;
    }
    // رقم الوحدة ونوع الدرس (u/f/s/r): من type إن وُجد، وإلا من unit القديم (x.5 = مراجعة) أو من المعرّف
    const { unitNo, type } = lessonKey(l);
    const base = {
      ...l,
      type,
      unitNo,
      kind: LESSON_KINDS.includes(l.kind) ? l.kind : lessonKindOf(l),
      label: isStr(l.label) ? l.label : defaultLabel(type, l.book, unitNo),
      short: isStr(l.short) ? l.short : null, // يُملأ بعد الترتيب (يحتاج ترتيب المراجعة في الكتاب)
      W: l.W && typeof l.W === 'object' ? l.W : {},
      access: ['open', 'members', 'closed'].includes(l.access) ? l.access : 'members',
    };
    // درس مقفل للزائر: نحتفظ بعنوانه فقط ليظهر مقفلاً في القائمة
    if (l.locked) {
      lessons.push({ ...base, SS: [], Q: [], QB: [], K: [], W: {}, locked: true });
      continue;
    }
    const SS = (Array.isArray(l.SS) ? l.SS : []).filter((s, i) => {
      const ok = Array.isArray(s) && isStr(s[0]) && typeof s[1] === 'string' && Number.isInteger(s[2]);
      if (!ok) problems.push(`${where}، الجملة ${i + 1}: غير صالحة`);
      return ok;
    });
    if (!SS.length) {
      problems.push(where + ': لا توجد جمل');
      continue;
    }
    const Q = (Array.isArray(l.Q) ? l.Q : []).filter((q, i) => {
      let ok = !!q && isStr(q.q) && Number.isInteger(q.a);
      if (ok && q.tf) ok = q.a === 0 || q.a === 1;
      else if (ok) ok = Array.isArray(q.o) && q.o.length >= 2 && q.o.every(isStr) && q.a >= 0 && q.a < q.o.length;
      if (!ok) problems.push(`${where}، السؤال ${i + 1}: رقم الإجابة أو الخيارات غير صالحة`);
      return ok;
    });
    lessons.push({ ...base, SS, Q, QB: normalizeBank(l.QB, where, problems), K: normalizeKeywords(l.K), locked: false });
  }
  problems.forEach((p) => console.warn('[kalima] ' + p));

  // الترتيب الصحيح: الوحدة ← u ثم f ثم s ثم r، ثم الرموز الناقصة (R1/R2 أو P1/P2 بحسب ترتيب المراجعة في الكتاب)
  lessons.sort(compareLessons);
  const rn = {};
  lessons.forEach((l) => {
    if (l.type === 'r') rn[l.book] = (rn[l.book] || 0) + 1;
    if (!l.short) l.short = defaultShort(l.type, l.book, l.unitNo, rn[l.book]);
  });

  const dict = raw && raw.dict && typeof raw.dict === 'object' ? raw.dict : {};
  return { lessons, dict, problems };
}

// التحديث التفاضلي: نسأل القاعدة عن «قائمة خفيفة» (رقم تعديل كل درس) ونقارنها بما عندنا،
// ثم نحمّل الدروس التي تغيّرت أو لم تكن عندنا فقط (بدل كل دروس الصف).
// الكتالوج (الصفوف والكتب) والقاموس العام لهما رقم تعديل خاص بكل منهما.
export async function syncContent({ grade, audience, catalogCache, dictCache, lessonsCache }) {
  // الكتالوج (الصفوف والكتب) صغير، وله رقم تعديل ترفعه مشغّلات القاعدة عند أي تغيير في الصفوف أو الكتب أو قفلها؛
  // لذلك نجلبه فقط عند تغيّر هذا الرقم (انظر الشرط أدناه).
  if (!supabase) return { ok: false };
  try {
    const m = await supabase.rpc('get_manifest', { p_grade: grade || null });
    if (m.error) throw m.error;
    const man = m.data || {};
    const out = { ok: true, downloaded: 0 };

    // الكتالوج يُجلب فقط عند تغيّر رقمه: مشغّلات grades و books في القاعدة ترفع الرقم عند أي إضافة أو تعديل أو حذف
    if (!catalogCache || String(catalogCache.rev) !== String(man.catalogRev)) {
      const r = await supabase.rpc('get_catalog');
      if (r.error) throw r.error;
      const cat = validateCatalog(r.data);
      if (cat) {
        writeJSON(CAT_KEY, { rev: man.catalogRev, data: cat });
        out.catalog = cat;
      }
    }

    if (grade) {
      if (!dictCache || String(dictCache.rev) !== String(man.dictRev)) {
        const r = await supabase.rpc('get_dictionary');
        if (r.error) throw r.error;
        if (r.data && typeof r.data === 'object') {
          writeJSON(DICT_KEY, { rev: man.dictRev, dict: r.data });
          out.dict = r.data;
        }
      }

      const items = Array.isArray(man.lessons) ? man.lessons : [];
      const have = new Map(((lessonsCache && lessonsCache.lessons) || []).map((l) => [l.id, l]));
      const need = items
        .filter((x) => {
          const c = have.get(x.id);
          return !c || c.rev !== x.rev || !!c.locked !== !!x.locked;
        })
        .map((x) => x.id);

      const fresh = new Map();
      if (need.length) {
        const r = await supabase.rpc('get_lessons_by_ids', { p_ids: need });
        if (r.error) throw r.error;
        validateBundle({ lessons: r.data }).lessons.forEach((l) => fresh.set(l.id, l));
        out.downloaded = fresh.size;
      }
      const lessons = items.map((x) => fresh.get(x.id) || have.get(x.id)).filter(Boolean);
      if (!lessons.some((l) => !l.locked)) throw new Error('empty lessons list');
      writeJSON(lessonsKey(grade, audience), { grade, audience, at: Date.now(), lessons });
      out.lessons = lessons;
    }
    return out;
  } catch (e) {
    console.warn('[kalima] تعذّر تحديث المحتوى من الخادم، سنستخدم النسخة المحفوظة', e);
    return { ok: false };
  }
}
