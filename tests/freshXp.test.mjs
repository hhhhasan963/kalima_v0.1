// نقاط الأسئلة الجديدة فقط:  node --test tests/freshXp.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { MIN_Q, buildItem, eligible, isFresh, makeTest, quizXp } from '../src/lib/quizBank.js';

// درس صغير: مجموعات فهم بصيغتين (اختيار + صح/خطأ) وكلمات مفتاحية
const grp = (id) => ({
  id,
  c: 'comp',
  r: [],
  v: [
    { q: 'Q ' + id, o: ['a', 'b', 'c', 'd'], a: 0, e: 'e' },
    { q: 'T ' + id, tf: 1, a: 1, e: 'e' },
  ],
});
const QB = Array.from({ length: 12 }, (_, i) => grp('c' + String(i + 1).padStart(2, '0')));
const K = [
  { w: 'committee', d: 'a group of people chosen to make decisions', a: 'لجنة' },
  { w: 'initiative', d: 'a new plan to solve a problem', a: 'مبادرة' },
  { w: 'volunteer', d: 'a person who works without pay', a: 'متطوع' },
];
const L = { id: 'g9-sb-1', QB, K, W: {} };

test('isFresh: بلا إحصاء أو أخطأ في كل مرة ← جديد، وأُجيب صحيحاً ولو مرة ← ليس جديداً', () => {
  assert.equal(isFresh(undefined), true);
  assert.equal(isFresh({ n: 1, w: 1 }), true);
  assert.equal(isFresh({ n: 1, w: 0 }), false);
  assert.equal(isFresh({ n: 3, w: 2 }), false);
  assert.equal(isFresh({ n: 0, w: 0 }), true);
});

test('buildItem يضع fresh بحسب الإحصاء (اختيار وصح/خطأ وكلمة مفتاحية)', () => {
  const stats = { c01: { n: 2, w: 0, l: 1, v: 0, t: 1 }, c02: { n: 1, w: 1, l: 0, v: 0, t: 1 }, 'k:committee': { n: 1, w: 0, l: 1, v: 0, t: 1 } };
  const g = (id) => QB.find((x) => x.id === id);
  assert.equal(buildItem(L, g('c01'), 'mcq', stats).fresh, false);
  assert.equal(buildItem(L, g('c01'), 'tf', stats).fresh, false);
  assert.equal(buildItem(L, g('c02'), 'mcq', stats).fresh, true); // أُخطئ فيه فقط
  assert.equal(buildItem(L, g('c03'), 'mcq', stats).fresh, true); // لم يظهر
  const keys = eligible(L, 'words').filter((x) => x.c === 'key');
  assert.equal(buildItem(L, keys.find((x) => x.id === 'k:committee'), 'words', stats).fresh, false);
  assert.equal(buildItem(L, keys.find((x) => x.id === 'k:initiative'), 'words', stats).fresh, true);
});

test('makeTest: كل الأسئلة جديدة بلا إحصاء، وغير جديدة لما أُتقن', () => {
  const t = makeTest(L, undefined, {});
  assert.ok(t.length >= 10 && t.every((c) => c.fresh));
  const all = {};
  QB.forEach((g) => (all[g.id] = { n: 1, w: 0, l: 1, v: 0, t: 1 }));
  K.forEach((k) => (all['k:' + k.w] = { n: 1, w: 0, l: 1, v: 0, t: 1 }));
  assert.ok(makeTest(L, undefined, all).every((c) => !c.fresh));
});

const mk = (n, freshN) => Array.from({ length: n }, (_, i) => ({ fresh: i < freshN }));

test('quizXp: اختبار كله جديد ومصيب 15/15 ← 150 + 20', () => {
  const r = quizXp(mk(15, 15), Array(15).fill(true), false);
  assert.deepEqual(r, { xp: 170, newN: 15, newOk: 15 });
});

test('quizXp: اختبار كله غير جديد ← 0 حتى مع علامة كاملة', () => {
  const r = quizXp(mk(15, 0), Array(15).fill(true), false);
  assert.deepEqual(r, { xp: 0, newN: 0, newOk: 0 });
});

test('quizXp: 3 جديدة من 8 صحيحة ← 30 بلا مكافأة (أقل من MIN_Q أسئلة جديدة)', () => {
  assert.ok(3 < MIN_Q);
  const r = quizXp(mk(8, 3), Array(8).fill(true), false);
  assert.deepEqual(r, { xp: 30, newN: 3, newOk: 3 });
});

test('quizXp: الإجابة الخاطئة على سؤال جديد بلا نقاط، والمكافأة تحتاج 80% ودقة', () => {
  const oks = [true, true, true, true, false, false, true, true, true, true]; // 8 من 10 = 80%
  const r = quizXp(mk(10, 6), oks, false); // الأسئلة الجديدة هي الستة الأولى: صحيحها 4
  assert.equal(r.newOk, 4);
  assert.equal(r.xp, 40 + 20);
  const low = quizXp(mk(10, 6), [true, true, true, false, false, false, true, true, false, false], false);
  assert.equal(low.xp, 30); // 5 من 10: لا مكافأة
});

test('quizXp: إعادة محاولة الأخطاء بلا نقاط', () => {
  assert.equal(quizXp(mk(15, 15), Array(15).fill(true), true).xp, 0);
});

test('quizXp: اختبار فارغ لا ينهار', () => {
  assert.deepEqual(quizXp([], [], false), { xp: 0, newN: 0, newOk: 0 });
});
