#!/usr/bin/env node
// يولّد src/data/lessons.generated.js من content/ لتُضمَّن في التطبيق:
//   LESSONS = الدرس الأول من كل كتاب في كل الصفوف، بنصه وأسئلته كاملاً، بشرط أن يكون مفتوحاً للزائر (نصه يظهر لمن يفكّ الحزمة)
//   STUBS   = بقية الدروس بعناوينها فقط (مقفلة)، ليراها الزائر في القائمة حتى بلا إنترنت
// والباقي يُنزَّل من Supabase بعد تسجيل الدخول.
// مصدر العناوين: content/lessons-index.json (كل الدروس) وملفات الدروس الموجودة في content/ (تُفضَّل على الفهرس).
//   npm run build:bundled      ← شغّله بعد أي تعديل على content/
// (الأمر dev/build/test يشغّله تلقائياً قبل التنفيذ: انظر package.json)
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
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
const isStr = (x) => typeof x === 'string' && x.trim().length > 0;

// ملفات الدروس الكاملة في content/ (بأي نوع: G9-SB-U6.json · U6F · U6S · U6R)
const files = readdirSync(dir).filter((f) => parseFileName(f) !== null);
const full = new Map();
let bad = 0;
for (const f of files) {
  const o = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const errs = [...validateLesson(o), ...checkFileName(f, o)];
  if (errs.length) {
    console.error('✗ ' + f + '\n  - ' + errs.join('\n  - '));
    bad++;
    continue;
  }
  full.set(lessonIdOf(o), o);
}

// فهرس العناوين: ترويسة كل الدروس (بما فيها التي لا ملف لها هنا لأنها في القاعدة فقط)
const indexFile = join(dir, 'lessons-index.json');
const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : [];
const headers = new Map();
index.forEach((h, i) => {
  if (!h || typeof h.grade !== 'number' || !isStr(h.book) || !Number.isInteger(h.unit) || !isStr(h.title)) {
    console.error(`✗ lessons-index.json: العنصر ${i + 1} ناقص (يلزم grade رقماً و book و unit عدداً صحيحاً و title)`);
    bad++;
  } else headers.set(lessonIdOf(h), h);
});
if (bad) process.exit(1);
full.forEach((o, id) => headers.set(id, o)); // الملف الكامل أولى من الفهرس

// الترتيب: الكتاب ثم رقم الوحدة ثم النوع (u ثم f ثم s ثم r). المراجعة تأخذ رمزاً قصيراً R1/R2 (كتاب الطالب) أو P1/P2 (اختبار تقدّم)،
// والـ Focus on يأخذ F{الوحدة} والـ Stories يأخذ S{الوحدة}
const lessons = [...headers.values()].sort(compareLessons);
const rv = {};
const out = lessons.map((o) => {
  const { unitNo, type } = lessonKey(o);
  const bk = o.book.toLowerCase();
  if (type === 'r') rv[bk] = (rv[bk] || 0) + 1;
  const access = o.access || (o.free ? 'open' : 'members');
  const grade = gradeIdOf(o.grade, o.stream || null, String(o.subject || 'english').toLowerCase());
  const id = lessonIdOf(o);
  return {
    id,
    grade,
    book: `${grade}-${bk}`,
    unit: o.unit,
    type,
    kind: lessonKindOf(o),
    label: o.label || defaultLabel(type, bk, unitNo),
    short: defaultShort(type, bk, unitNo, rv[bk]),
    t: o.title,
    a: o.titleAr || '',
    ...(full.has(id) ? { SS: o.sentences, ...questionFields(o), W: o.words || {} } : { SS: [], Q: [], QB: [], K: [], W: {} }),
    free: access === 'open',
    access,
    locked: false,
    rev: 0,
    hasFile: full.has(id),
  };
});

// الدرس الأول (أصغر رقم وحدة) من كل كتاب، في كل الصفوف
const firstOf = {};
out.forEach((l) => {
  if (!(l.book in firstOf) || compareLessons(l, firstOf[l.book]) < 0) firstOf[l.book] = l;
});

// يُضمَّن كاملاً ما كان أول درس في كتابه ومفتوحاً للزائر وله ملف. غير المفتوح لا يُضمَّن: نصه سيظهر لمن يفكّ حزمة التطبيق.
const embed = (l) => firstOf[l.book] === l && l.hasFile && l.access === 'open';
Object.values(firstOf)
  .filter((l) => l.hasFile && l.access !== 'open')
  .forEach((l) => console.warn(`⚠ ${l.id}: أول درس في كتابه لكنه ليس مفتوحاً للزائر (access = ${l.access}) فلا يُضمَّن في التطبيق، ويظهر عنوانه مقفلاً. اجعله free: true في ملفه وأعد رفعه إلى القاعدة إن أردت تضمينه.`));

const strip = ({ hasFile, ...l }) => l;
const bundled = out.filter(embed).map(strip);
// بقية الدروس: العنوان وبيانات الترتيب فقط (نفس شكل الدرس المقفل القادم من الخادم)
const stubs = out
  .filter((l) => !embed(l))
  .map(({ id, grade, book, unit, type, kind, label, short, t, a, access, rev }) => ({
    id, grade, book, unit, type, kind, label, short, t, a,
    SS: [], Q: [], QB: [], K: [], W: {},
    free: false, access: access === 'closed' ? 'closed' : 'members', locked: true, rev,
  }));

const js =
  '// ملف مولَّد تلقائياً من content/ بالأمر: npm run build:bundled — لا تعدّله يدوياً\n' +
  '// LESSONS: الدرس الأول المفتوح من كل كتاب بنصه كاملاً · STUBS: بقية الدروس بعناوينها فقط (مقفلة) · والبقية تأتي من Supabase\n' +
  'export const LESSONS = ' + JSON.stringify(bundled) + ';\n' +
  'export const STUBS = ' + JSON.stringify(stubs) + ';\n';
writeFileSync(join(root, 'src/data/lessons.generated.js'), js);
console.log(`✓ ${bundled.length} درساً مضمّناً كاملاً + ${stubs.length} عنوان مقفل (من ${out.length}) ← src/data/lessons.generated.js (${(js.length / 1024).toFixed(0)} KB)`);
