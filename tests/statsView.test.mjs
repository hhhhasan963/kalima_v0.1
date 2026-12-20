// اختبارات عرض إحصاءات الطلاب:  npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { hardest, sectionRows } from '../src/lib/statsView.js';

const Q = [
  { gid: 'c01', cat: 'comp', q: 'a', seen: 10, wrong: 2, students: 5, wrong_pct: 20 },
  { gid: 'c02', cat: 'comp', q: 'b', seen: 6, wrong: 5, students: 4, wrong_pct: 83 },
  { gid: 'v01', cat: 'vocab', q: 'c', seen: 2, wrong: 2, students: 2, wrong_pct: 100 }, // قليل الإجابات
  { gid: 'k:praise', cat: 'key', q: 'Key word: praise', seen: 4, wrong: 2, students: 3, wrong_pct: 50 },
  { gid: 'c03', cat: 'comp', q: 'd', seen: 12, wrong: 10, students: 6, wrong_pct: 83 },
];

test('الأصعب أولاً، ويُخفى ما أُجيب أقل من 3 مرات', () => {
  assert.deepEqual(hardest(Q).map((x) => x.gid), ['c03', 'c02', 'k:praise', 'c01']); // c03 و c02 بنفس النسبة: الأكثر خطأً (10 مقابل 5) أولاً
  assert.deepEqual(hardest(Q, { minSeen: 1 }).map((x) => x.gid)[0], 'v01');
  assert.deepEqual(hardest(Q, { cat: 'key' }).map((x) => x.gid), ['k:praise']);
  assert.deepEqual(hardest(null), []);
});

test('لا يعدّل مصفوفة الإدخال', () => {
  const copy = JSON.parse(JSON.stringify(Q));
  hardest(Q);
  assert.deepEqual(Q, copy);
});

test('نتيجة الأقسام بترتيب ثابت وتهمل الفارغ', () => {
  const r = sectionRows({ words: { c: 3, t: 4 }, tf: { c: 5, t: 10 }, mcq: { c: 0, t: 0 } });
  assert.deepEqual(r.map((x) => [x.k, x.pct]), [['tf', 50], ['words', 75]]);
  assert.deepEqual(sectionRows(null), []);
});
