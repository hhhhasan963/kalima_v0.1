#!/usr/bin/env node
// يولّد src/data/lessons.generated.js من ملفات content/*.json (الدروس + dictionary.json) لتُضمَّن في التطبيق:
//   LESSONS = الدرس الأول من كل كتاب في كل الصفوف، بنصه وأسئلته كاملاً
//   STUBS   = بقية الدروس بعناوينها فقط (مقفلة)، ليراها الزائر في القائمة حتى بلا إنترنت
//   DICT    = القاموس
// والباقي يُنزَّل من Supabase بعد التثبيت.
//   npm run build:bundled      ← شغّله بعد أي تعديل على ملفات content/
// (الأمر dev/build يشغّله تلقائياً قبل البناء: انظر package.json)
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFileName, compareLessons, defaultLabel, defaultShort, lessonIdOf, lessonKey, gradeIdOf, lessonKindOf, parseFileName, validateLesson } from '../src/lib/lessonFile.js';

// أسئلة الدرس: الصيغة المسطّحة القديمة ← Q فقط. صيغة schema 3 (مجموعات بصيغ) ← QB (البنك) و K (الكلمات المفتاحية)،
// و Q = أول صيغة من كل مجموعة فهم نص (للتوافق مع أي نسخة قديمة من التطبيق). نفس ما تعيده get_lessons_by_ids في القاعدة.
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
// ملفات الدروس بأي نوع: G9-SB-U6.json · U6F · U6S · U6R (والقديم U6.5)
const files = readdirSync(dir).filter((f) => parseFileName(f) !== null);

const lessons = [];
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
const bundled = Object.values(firstOf);

// بقية الدروس: العنوان وبيانات الترتيب فقط (نفس شكل الدرس المقفل القادم من الخادم)
const firstIds = new Set(bundled.map((l) => l.id));
const stubs = out
  .filter((l) => !firstIds.has(l.id))
  .map(({ id, grade, book, unit, type, kind, label, short, t, a, access, rev }) => ({
    id, grade, book, unit, type, kind, label, short, t, a,
    SS: [], Q: [], QB: [], K: [], W: {},
    free: false, access: access === 'closed' ? 'closed' : 'members', locked: true, rev,
  }));

// تنبيه: الدرس المضمّن كاملاً يظهر نصه لمن يفكّ حزمة التطبيق، فيجب أن يكون مفتوحاً للزائر
bundled
  .filter((l) => !l.free)
  .forEach((l) => console.warn(`⚠ ${l.id} مضمَّن كاملاً داخل التطبيق لكنه ليس مفتوحاً للزائر (access = ${l.access}): نصه ظاهر لمن يفكّ الحزمة. اجعله free في ملفه، أو لا تضمّنه.`));

const dictFile = join(dir, 'dictionary.json');
const dict = existsSync(dictFile) ? JSON.parse(readFileSync(dictFile, 'utf8')) : {};

const js =
  '// ملف مولَّد تلقائياً من content/*.json بالأمر: npm run build:bundled — لا تعدّله يدوياً\n' +
  '// LESSONS: الدرس الأول من كل كتاب بنصه كاملاً · STUBS: بقية الدروس بعناوينها فقط (مقفلة) · والبقية تأتي من Supabase\nexport const LESSONS = ' + JSON.stringify(bundled) + ';\n' +
  'export const STUBS = ' + JSON.stringify(stubs) + ';\n' +
  'export const DICT = ' + JSON.stringify(dict) + ';\n';
writeFileSync(join(root, 'src/data/lessons.generated.js'), js);
console.log(`✓ ${bundled.length} درساً مضمّناً كاملاً + ${stubs.length} عنوان مقفل (من ${out.length}) + ${Object.keys(dict).length} كلمة في القاموس ← src/data/lessons.generated.js (${(js.length / 1024).toFixed(0)} KB)`);
