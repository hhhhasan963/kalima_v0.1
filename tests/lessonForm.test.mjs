// اختبارات نموذج تحرير الدرس (مجموعات الأسئلة والكلمات المفتاحية):  npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyKeyword, emptyVariant, fileToForm, formErrors, formToFile, isSimple, mapRefs, nextGroupId, snapOf } from '../src/lib/lessonForm.js';
import { validateLesson } from '../src/lib/lessonFile.js';

const v3 = JSON.parse(readFileSync(new URL('../content/G9-SB-U1.json', import.meta.url), 'utf8'));
const clone = (x) => JSON.parse(JSON.stringify(x));
// درس بصيغة schema 2 (أسئلة مسطّحة)
const strip = ({ qa, oa, ...rest }) => rest; // الأسئلة القديمة بلا ترجمة
const v2 = { ...clone(v3), schema: 2, questions: [v3.questions[0], v3.questions[1], v3.questions[4]].map((g) => strip(g.variants[0])) };
delete v2.keywords;

test('schema 3: فتح ثم حفظ بلا تعديل يعيد نفس الملف', () => {
  const f = fileToForm(v3);
  assert.equal(f.groups.length, 31);
  assert.equal(f.keywords.length, 6);
  const out = formToFile(f);
  assert.equal(out.schema, 3);
  assert.deepEqual(out.questions, v3.questions);
  assert.deepEqual(out.keywords, v3.keywords);
  assert.deepEqual(formErrors(f), []);
  assert.deepEqual(validateLesson(out), []);
});

test('schema 2: فتح ثم حفظ بلا تعديل يعيد أسئلة مسطّحة كما كانت (schema 2)', () => {
  const f = fileToForm(v2);
  assert.equal(isSimple(f), true);
  const out = formToFile(f);
  assert.equal(out.schema, 2);
  assert.deepEqual(out.questions, v2.questions);
  assert.equal(out.keywords, undefined);
  assert.deepEqual(f.groups.map((g) => g.id), ['q1', 'q2', 'q3']);
});

test('درس بسيط يتحوّل إلى schema 3 عند إضافة صيغة ثانية، ومعرّفاته تبقى', () => {
  const f = fileToForm(v2);
  f.groups[1].variants.push({ ...emptyVariant('tf'), q: 'Another statement.', correct: 0, e: 'شرح' });
  assert.equal(isSimple(f), false);
  const out = formToFile(f);
  assert.equal(out.schema, 3);
  assert.deepEqual(out.questions.map((g) => g.id), ['q1', 'q2', 'q3']);
  assert.equal(out.questions[1].variants.length, 2);
  assert.deepEqual(validateLesson(out), []);
});

test('إضافة كلمة مفتاحية أو ترجمة تجعل الدرس schema 3', () => {
  const a = fileToForm(v2);
  a.keywords.push({ w: 'praise', d: 'to express approval', a: 'يمدح' });
  assert.equal(formToFile(a).schema, 3);
  const b = fileToForm(v2);
  b.groups[0].variants[0].qa = 'ترجمة';
  assert.equal(formToFile(b).schema, 3);
});

test('معرّف المجموعة الجديدة: تسلسل بلا إعادة استعمال حتى بعد الحذف', () => {
  const f = fileToForm(v3);
  assert.equal(nextGroupId(f, 'comp'), 'c27'); // c01..c26 موجودة
  assert.equal(nextGroupId(f, 'vocab'), 'v06');
  const removed = f.groups.pop(); // آخر مجموعة فهم نص أو مفردات؟
  const lastComp = f.groups.filter((g) => g.cat === 'comp').length;
  assert.ok(removed && lastComp > 0);
  assert.equal(nextGroupId(f, removed.cat), removed.cat === 'vocab' ? 'v06' : 'c27'); // المحذوف لا يُعاد استعماله
});

test('ترجمة الخيارات: ناقصة ← خطأ، كاملة ← تُحفظ، فارغة ← لا تُحفظ', () => {
  const f = fileToForm(v3);
  const mc = f.groups.find((g) => g.variants.some((v) => v.type === 'mc')).variants.find((v) => v.type === 'mc');
  const full = [...mc.oa];
  mc.oa[0] = '';
  assert.ok(formErrors(f).some((e) => /ترجمة كل الخيارات/.test(e.msg)));
  mc.oa = mc.options.map(() => '');
  assert.deepEqual(formErrors(f), []);
  assert.equal(formToFile(f).questions.find((g) => g.variants.includes(undefined)), undefined);
  mc.oa = full;
  assert.deepEqual(formErrors(f), []);
});

test('أخطاء النموذج بلغة المعلم', () => {
  const f = fileToForm(v3);
  f.groups[0].variants[0].q = '';
  f.groups[1].ref = [99];
  const vocab = f.groups.find((g) => g.cat === 'vocab');
  vocab.variants[0].q = 'No blank here';
  f.keywords.push({ w: 'praise', d: 'x', a: '' });
  f.keywords.push({ w: '', d: 'orphan', a: '' });
  const msgs = formErrors(f).map((e) => e.msg).join('\n');
  assert.match(msgs, /اكتب نص السؤال/);
  assert.match(msgs, /رقم الجملة 100 غير موجود/);
  assert.match(msgs, /تحتاج فراغاً/);
  assert.match(msgs, /«praise» مكررة/);
  assert.match(msgs, /اكتب الكلمة/);
});

test('المفردات اختيار من متعدد فقط', () => {
  const f = fileToForm(v3);
  const vocab = f.groups.find((g) => g.cat === 'vocab');
  vocab.variants.push({ ...emptyVariant('tf'), q: 'x', correct: 0 });
  assert.ok(formErrors(f).some((e) => /المفردات اختيار من متعدد فقط/.test(e.msg)));
});

test('تعديل أرقام الجمل (ref) عند حذف جملة أو إضافتها أو نقلها', () => {
  const g = (ref) => ({ id: 'x', cat: 'comp', ref, variants: [] });
  const del = (i) => (x) => (x === i ? null : x > i ? x - 1 : x);
  assert.deepEqual(mapRefs([g([1, 3, 5])], del(3))[0].ref, [1, 4]);
  const ins = (p) => (x) => (x >= p ? x + 1 : x);
  assert.deepEqual(mapRefs([g([1, 3])], ins(2))[0].ref, [1, 4]);
  const mv = (i, j) => (x) => (x === i ? j : x === j ? i : x);
  assert.deepEqual(mapRefs([g([2, 3])], mv(2, 3))[0].ref, [2, 3]);
  assert.deepEqual(mapRefs([g([1])], mv(1, 2))[0].ref, [2]);
  assert.deepEqual(mapRefs([g([])], del(0))[0].ref, []);
});

test('snapOf لا يتأثر بالمعرّفات المستعملة (لا «تعديلات» وهمية)', () => {
  const f = fileToForm(v3);
  const s = snapOf(f);
  f.usedIds.push('c99');
  assert.equal(snapOf(f), s);
});

test('الحد الأقصى للصيغ والكلمات المفتاحية', () => {
  const f = fileToForm(v3);
  for (let i = 0; i < 101; i++) f.keywords.push({ ...emptyKeyword(), w: 'w' + i, d: 'd' });
  assert.ok(formErrors(f).some((e) => /الكلمات المفتاحية أكثر من الحد/.test(e.msg)));
});
