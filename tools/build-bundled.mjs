#!/usr/bin/env node
// يولّد src/data/lessons.generated.js من ملفات الدروس في content/ لتُضمَّن في التطبيق:
//   LESSONS = الدرس الأول من كل كتاب في كل الصفوف، بنصه وأسئلته كاملاً، بشرط أن يكون مفتوحاً للزائر (نصه يظهر لمن يفكّ الحزمة)
//   STUBS   = مكان الوحدتين التاليتين (2 و3) في كل كتاب: صفّان مقفلان باسم الوحدة فقط (Unit 2 · Unit 3) بلا عنوان درس ولا نص،
//             يراهما الزائر بلا إنترنت ويُطلب منه تسجيل الدخول لفتحهما
// والدروس الحقيقية تُنزَّل من Supabase بعد تسجيل الدخول.
//   npm run build:bundled      ← شغّله بعد أي تعديل على content/
// (الأمر dev/build/test يشغّله تلقائياً قبل التنفيذ: انظر package.json)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFileName, compareLessons, defaultLabel, defaultShort, lessonIdOf, lessonKey, gradeIdOf, lessonKindOf, parseFileName, validateLesson } from '../src/lib/lessonFile.js';

// أسئلة الدرس: schema 2 (أسئلة مسطّحة) ← Q فقط. schema 3 (مجموعات بصيغ) ← QB (البنك) و K (الكلمات المفتاحية)،
// و Q = أول صيغة من كل مجموعة فهم نص. نفس ما تعيده get_lessons_by_ids في القاعدة.
function questionFields(o) {
  const qs = o.questions || [];
  const hasGroups = qs.some((q) => q && Array.isArray(q.variants)) || (o.keywords || []).length > 0;
  if (!hasGroups) return { Q: qs };
  const QB = qs.map((q, i) =>
    q && Array.isArray(q.variants)
      ? { id: q.id || 'q' + (i + 1), c: q.cat === 'vocab' ? 'vocab' : 'comp', r: Array.isArray(q.ref) ? q.ref : [], v: q.variants }
      : { id: 'q' + (i + 1), c: 'comp', r: [], v: [q] }
  );
  const K = (o.keywords || []).map((k) => ({ w: k.w, d: k.d, a: k.a || '' }));
  return { Q: QB.filter((g) => g.c === 'comp').map((g) => g.v[0]), QB, K };
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'content');

// ملفات الدروس في content/ (بأي نوع: G9-SB-U6.json · U6F · U6S · U6R)
const files = readdirSync(dir).filter((f) => parseFileName(f) !== null);

const lessons = [];
const fileOf = new Map(); // معرّف الدرس ← كائن الملف
let bad = 0;
for (const f of files) {
  const o = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const errs = [...validateLesson(o), ...checkFileName(f, o)];
  if (errs.length) {
    console.error('✗ ' + f + '\n  - ' + errs.join('\n  - '));
    bad++;
    continue;
  }
  lessons.push(o);
  fileOf.set(lessonIdOf(o), o);
}
if (bad) process.exit(1);

// الترتيب: الكتاب ثم رقم الوحدة ثم النوع (u ثم f ثم s ثم r). المراجعة تأخذ رمزاً قصيراً R1/R2 (كتاب الطالب) أو P1/P2 (اختبار تقدّم)،
// والـ Focus on يأخذ F{الوحدة} والـ Stories يأخذ S{الوحدة}
lessons.sort(compareLessons);
const rv = {};
const out = lessons.map((o) => {
  const { unitNo, type } = lessonKey(o);
  const bk = o.book.toLowerCase();
  if (type === 'r') rv[bk] = (rv[bk] || 0) + 1;
  const access = o.access || (o.free ? 'open' : 'members');
  const grade = gradeIdOf(o.grade, o.stream || null, String(o.subject || 'english').toLowerCase());
  return {
    id: lessonIdOf(o),
    grade,
    book: `${grade}-${bk}`,
    unit: o.unit,
    type,
    kind: lessonKindOf(o),
    label: o.label || defaultLabel(type, bk, unitNo),
    short: defaultShort(type, bk, unitNo, rv[bk]),
    t: o.title,
    a: o.titleAr || '',
    SS: o.sentences,
    ...questionFields(o),
    W: o.words || {},
    free: access === 'open',
    access,
    locked: false,
    rev: 0,
  };
});

// الدرس الأول (أصغر رقم وحدة) من كل كتاب، في كل الصفوف
const firstOf = {};
out.forEach((l) => {
  if (!(l.book in firstOf) || compareLessons(l, firstOf[l.book]) < 0) firstOf[l.book] = l;
});
const firsts = Object.values(firstOf);

// يُضمَّن كاملاً الدرس الأول إن كان مفتوحاً للزائر. غير المفتوح لا يُضمَّن: نصه سيظهر لمن يفكّ حزمة التطبيق.
const bundled = firsts.filter((l) => l.access === 'open');
firsts
  .filter((l) => l.access !== 'open')
  .forEach((l) => console.warn(`⚠ ${l.id}: أول درس في كتابه لكنه ليس مفتوحاً للزائر (access = ${l.access}) فلا يُضمَّن في التطبيق، ويظهر مقفلاً باسم وحدته. اجعله free: true في ملفه وأعد رفعه إلى القاعدة إن أردت تضمينه.`));

// مكان الوحدتين التاليتين في كل كتاب (وكذلك مكان الدرس الأول إن لم يُضمَّن): اسم الوحدة فقط، بلا عنوان درس ولا نص
const stub = (l, unitNo) => {
  const o = fileOf.get(l.id);
  const label = defaultLabel('u', l.book, unitNo);
  return {
    id: lessonIdOf({ grade: o.grade, stream: o.stream, subject: o.subject, book: o.book, unit: unitNo, type: 'u' }),
    grade: l.grade,
    book: l.book,
    unit: unitNo,
    type: 'u',
    kind: 'unit',
    label,
    short: String(unitNo),
    t: label,
    a: '',
    SS: [], Q: [], QB: [], K: [], W: {},
    free: false,
    access: 'members',
    locked: true,
    rev: 0,
  };
};
const stubs = firsts.flatMap((l) => {
  const units = [l.unit + 1, l.unit + 2];
  if (!bundled.includes(l)) units.unshift(l.unit);
  return units.map((n) => stub(l, n));
});

const js =
  '// ملف مولَّد تلقائياً من content/ بالأمر: npm run build:bundled — لا تعدّله يدوياً\n' +
  '// LESSONS: الدرس الأول المفتوح من كل كتاب بنصه كاملاً · STUBS: مكان الوحدتين 2 و3 مقفلين باسم الوحدة فقط · والباقي يأتي من Supabase\n' +
  'export const LESSONS = ' + JSON.stringify(bundled) + ';\n' +
  'export const STUBS = ' + JSON.stringify(stubs) + ';\n';
writeFileSync(join(root, 'src/data/lessons.generated.js'), js);
console.log(`✓ ${bundled.length} درساً مضمّناً كاملاً + ${stubs.length} وحدة مقفلة ← src/data/lessons.generated.js (${(js.length / 1024).toFixed(0)} KB)`);
