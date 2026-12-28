// عزل معاينة المعلم: لا شيء منها يصل إلى الخادم ولا يلمس بيانات حقيقية:  node --test tests/sandbox.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
// يشبه localStorage المتصفح: دوال get/set/removeItem، وObject.keys(localStorage) يعيد المفاتيح المحفوظة
const methods = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.localStorage = new Proxy(
  {},
  {
    get: (_, k) => methods[k],
    ownKeys: () => [...store.keys()],
    getOwnPropertyDescriptor: (_, k) => (store.has(k) ? { value: store.get(k), enumerable: true, configurable: true } : undefined),
  }
);

const { PREVIEW_OWNER, clearPreviewData } = await import('../src/lib/sandbox.js');
const { migrateGuest, pendingCount, recordAttempt, syncQuiz } = await import('../src/lib/quizStats.js');

const attempt = (id) => ({ id, lesson: 'g9-sb-1', at: Date.now(), secs: 5, retry: false, sections: {}, answers: [{ g: 'c01', v: 0, ok: true }] });
const fakeDb = () => {
  const calls = [];
  return { calls, rpc: async (fn, args) => (calls.push([fn, args]), { error: null }) };
};

test('clearPreviewData يمسح مفاتيح المعاينة فقط ولا يلمس تقدّم المعلم ولا الزائر ولا الكاش', () => {
  store.clear();
  ['u1s:preview', 'u1w:preview', 'kalima:v3:quiz:preview'].forEach((k) => store.set(k, '1'));
  ['u1s:abc', 'u1w:abc', 'u1s', 'u1w', 'kalima:v3:quiz:guest', 'kalima:v3:quiz:abc', 'kalima:v2:lessons:g9:user', 'kalima:mode'].forEach((k) => store.set(k, '1'));
  clearPreviewData();
  assert.deepEqual([...store.keys()].filter((k) => k.endsWith(':' + PREVIEW_OWNER)), []);
  assert.equal(store.size, 8, 'باقي المفاتيح الثمانية سليمة');
});

test('محاولات المعاينة تُحفظ محلياً ولا تُرفع إلى الخادم أبداً', async () => {
  store.clear();
  const db = fakeDb();
  recordAttempt(PREVIEW_OWNER, attempt('p1'));
  assert.equal(pendingCount(PREVIEW_OWNER), 1, 'في الطابور المحلي');
  assert.equal(await syncQuiz(db, PREVIEW_OWNER), false);
  assert.equal(db.calls.length, 0, 'لا استدعاء record_quiz');
  assert.equal(pendingCount(PREVIEW_OWNER), 1, 'لم تُحذف من الطابور');
});

test('الشاهد: مستخدم حقيقي تُرفع محاولاته، والزائر لا (سلوك قائم لم يتغيّر)', async () => {
  store.clear();
  const db = fakeDb();
  recordAttempt('user-1', attempt('u1'));
  recordAttempt('guest', attempt('g1'));
  await syncQuiz(db, 'user-1');
  assert.equal(db.calls.length, 1);
  assert.equal(db.calls[0][0], 'record_quiz');
  assert.equal(pendingCount('user-1'), 0, 'خرجت من الطابور بعد الرفع');
  assert.equal(await syncQuiz(db, 'guest'), false);
  assert.equal(db.calls.length, 1);
});

test('ترحيل محاولات الزائر لا يُنفَّذ باسم المعاينة (لا تُسرق بيانات الزائر الحقيقية)', () => {
  store.clear();
  recordAttempt('guest', attempt('g2'));
  migrateGuest(PREVIEW_OWNER);
  assert.equal(pendingCount('guest'), 1, 'بقيت عند الزائر');
  assert.equal(pendingCount(PREVIEW_OWNER), 0);
});
