// أسئلة الكلمات المفتاحية بلا حد أدنى لعدد الكلمات:  node --test tests/keyQuestions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildItem, canBuildKey, eligible, limitsOf, makeTest, retryTest, withDict } from '../src/lib/quizBank.js';
import { validateLesson } from '../src/lib/lessonFile.js';

const WORDS_ONLY = { tf: { on: false, n: 5 }, mcq: { on: false, n: 5 }, words: { on: true, n: 5 } };
const KW = (w, d, a) => ({ w, d, a });
const K5 = [
  KW('committee', 'a group of people chosen to make decisions', 'لجنة'),
  KW('praise', 'to express approval of something', 'يمدح'),
  KW('volunteer', 'a person who works without being paid', 'متطوع'),
  KW('initiative', 'a new plan to solve a problem', 'مبادرة'),
  KW('record', 'to save sound or pictures to use later', 'يسجّل'),
];
// قاموس عام فيه ما يجب ألا يظهر مشتتاً: أدوات وأسماء وكلمات قصيرة وصيغ من جذر الكلمة نفسها ومعنى مطابق
const DICT = {
  library: 'مكتبة', garden: 'حديقة', window: 'نافذة', market: 'سوق', river: 'نهر', bridge: 'جسر',
  the: 'أداة التعريف (ال)', hanan: 'حنان (اسم)', and: 'و', mrs: 'السيدة', praised: 'أشادت (مدح)', praises: 'يمدح', committees: 'لجان',
  council: 'لجنة', // معناها مطابق لمعنى committee
};

const key = (L, w) => eligible(L, 'words').find((g) => g.id === 'k:' + w);
const build = (L, w, stats = {}) => buildItem(L, key(L, w), 'words', stats);

test('كلمة مفتاحية واحدة ومعها القاموس ← سؤال بأربعة خيارات وإجابته بينها بلا تكرار', () => {
  const L = withDict({ id: 'x', K: [K5[0]] }, DICT);
  assert.ok(canBuildKey(L, K5[0]));
  for (let r = 0; r < 100; r++) {
    const c = build(L, 'committee');
    assert.equal(c.o.length, 4);
    assert.equal(new Set(c.o.map((x) => x.toLowerCase())).size, 4);
    assert.equal(c.o[c.a], 'committee');
    assert.equal(c.vi, 0, 'الاتجاه 1 يحتاج 3 شروح أخرى');
    assert.equal(c.oa.length, 4);
    assert.ok(c.oa.every((x) => x), 'لكل خيار معنى عربي');
  }
});

test('المشتتات من القاموس: بلا أدوات ولا أسماء ولا كلمات قصيرة ولا صيغ من جذر الكلمة ولا معنى مطابق', () => {
  const L = withDict({ id: 'x', K: [K5[0], K5[1]] }, DICT);
  const bad = new Set(['the', 'hanan', 'and', 'mrs', 'praised', 'praises', 'committees', 'council']);
  for (let r = 0; r < 300; r++) {
    for (const w of ['committee', 'praise']) {
      const c = build(L, w);
      c.o.forEach((x) => assert.ok(!bad.has(x) || x === w || (x === 'council' && w === 'praise'), 'مشتت غير مقبول: ' + x));
      if (w === 'committee') assert.ok(!c.o.includes('council'), 'council معناها مطابق لمعنى committee');
    }
  }
});

test('كلمتان أو ثلاث في الدرس ← الاتجاه 0 فقط (الاتجاه 1 يحتاج 3 شروح أخرى)', () => {
  for (const n of [2, 3]) {
    const L = withDict({ id: 'x', K: K5.slice(0, n) }, DICT);
    for (let r = 0; r < 200; r++) {
      const c = build(L, 'committee');
      assert.equal(c.vi, 0);
      assert.match(c.q, /^Which word means/);
      assert.equal(c.o.length, 4);
    }
  }
});

test('خمس كلمات ← يظهر الاتجاهان', () => {
  const L = withDict({ id: 'x', K: K5 }, DICT);
  const seen = new Set();
  for (let r = 0; r < 300; r++) {
    const c = build(L, 'committee');
    seen.add(c.vi);
    assert.equal(c.o[c.a], c.vi ? K5[0].d : 'committee');
    assert.equal(c.o.length, 4);
    if (c.vi) assert.match(c.q, /^What does/);
  }
  assert.deepEqual([...seen].sort(), [0, 1]);
});

test('بدون قاموس وبكلمة واحدة ← غير مؤهلة وليست ضمن eligible ولا ينهار الاختبار', () => {
  const L = { id: 'x', K: [K5[0]] };
  assert.equal(canBuildKey(L, K5[0]), false);
  assert.equal(eligible(L, 'words').length, 0);
  assert.equal(limitsOf(L).words.avail, 0);
  assert.deepEqual(makeTest(L, WORDS_ONLY, {}), []);
  assert.deepEqual(retryTest(L, [{ gid: 'k:committee', sec: 'words' }], {}), []);
});

test('بدون قاموس وبثلاث كلمات ← تُبنى الأسئلة بثلاثة خيارات من بقية الكلمات', () => {
  const L = { id: 'x', K: K5.slice(0, 3) };
  const t = makeTest(L, WORDS_ONLY, {});
  assert.equal(t.length, 3);
  t.forEach((c) => {
    assert.equal(c.o.length, 3);
    assert.ok(c.o[c.a]);
  });
});

test('كلمات الدرس W مصدر مشتتات قبل القاموس العام', () => {
  const L = { id: 'x', K: [K5[0]], W: { library: 'مكتبة', garden: 'حديقة', window: 'نافذة' } };
  const c = build(L, 'committee');
  assert.deepEqual([...c.o].sort(), ['committee', 'garden', 'library', 'window']);
});

test('المحرّر والملف لا يشترطان عدداً أدنى من الكلمات المفتاحية', () => {
  const base = JSON.parse(readFileSync(new URL('../content/G9-SB-U1.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateLesson(base), []);
  assert.deepEqual(validateLesson({ ...base, keywords: [] }), []);
  assert.deepEqual(validateLesson({ ...base, keywords: [{ w: 'one', d: 'the number 1', a: 'واحد' }] }), []);
  const { keywords, ...noKeywords } = base;
  assert.ok(keywords.length > 1);
  assert.deepEqual(validateLesson(noKeywords), []);
});
