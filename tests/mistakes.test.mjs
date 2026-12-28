import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMistakes, weakList } from '../src/lib/mistakes.js';

const mcq = (q) => ({ q, o: ['a', 'b', 'c'], a: 1, e: '' });
const lesson = (id, short, gids, extra = {}) => ({
  id,
  short,
  QB: gids.map((g) => ({ id: g, c: 'comp', r: [], v: [mcq(g + '?'), mcq(g + '2?')] })),
  ...extra,
});
const A = lesson('A', 'U1', ['q1', 'q2', 'q3', 'q4']);
const B = lesson('B', 'U2', ['q1']);
const LOCKED = lesson('C', 'U3', ['q1'], { locked: true });

const stats = {
  A: {
    q1: { n: 4, w: 3, l: 1, t: 10 }, // 75٪ لكن آخر مرة صحيحة
    q2: { n: 2, w: 1, l: 0, t: 20 }, // آخر مرة خطأ ← أولاً
    q3: { n: 5, w: 1, l: 1, t: 30 }, // 20٪
    q4: { n: 3, w: 0, l: 1, t: 5 }, // لم يُخطئ قط ← يُهمل
    gone: { n: 9, w: 9, l: 0, t: 1 }, // مجموعة لم تعد في الدرس ← تُهمل
  },
  B: { q1: { n: 2, w: 2, l: 1, t: 40 } }, // 100٪
  C: { q1: { n: 2, w: 2, l: 0, t: 40 } }, // درس مقفل ← يُهمل
  Z: { q1: { n: 2, w: 2, l: 0, t: 40 } }, // درس غير محمّل ← يُهمل
};

test('الترتيب: آخر مرة خطأ أولاً، ثم الأعلى نسبة خطأ، وتُهمل غير الصالحة', () => {
  const w = weakList(stats, [A, B, LOCKED]);
  assert.deepEqual(w.map((r) => r.lid + ':' + r.gid), ['A:q2', 'B:q1', 'A:q1']); // q3: نسبة خطئه 20٪ وآخر إجابة صحيحة ← خرج
});

test('بناء الاختبار: أسئلة من عدة دروس تحمل درسها، وبحد أقصى', () => {
  const m = buildMistakes({ stats, lessons: [A, B, LOCKED], dict: null, limit: 3 });
  assert.equal(m.items.length, 3);
  assert.equal(m.count, 3);
  assert.ok(m.items.every((c) => c.lid && c.lbl && c.gid && Array.isArray(c.o)));
  assert.deepEqual(new Set(m.items.map((c) => c.lid + ':' + c.gid)), new Set(['A:q2', 'B:q1', 'A:q1']));
  assert.equal(buildMistakes({ stats: {}, lessons: [A], dict: null }), null);
});

test('إعادة محاولة الأخطاء: نفس المجموعات بصيغ جديدة وبدرسها', () => {
  const m = buildMistakes({ stats, lessons: [A, B], dict: null });
  const again = m.retry(m.items.filter((c) => c.lid === 'A').slice(0, 2));
  assert.equal(again.length, 2);
  assert.ok(again.every((c) => c.lid === 'A'));
});

test('syncAllQuiz: يجلب إحصاء كل الدروس ويطبّق الطابور فوقه', async () => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v), removeItem: (k) => delete store[k] };
  const { syncAllQuiz, allStats, recordAttempt } = await import('../src/lib/quizStats.js');
  const owner = 'u1';
  // محاولة لم تُرفع بعد: سؤال q1 من الدرس A أُجيب صحيحاً
  recordAttempt(owner, { id: 'p1', lesson: 'A', at: new Date().toISOString(), answers: [{ g: 'q1', v: 0, ok: true }] });
  const rows = [
    { lesson_id: 'A', gid: 'q1', seen: 3, wrong: 2, last_ok: false, last_var: 1, last_at: '2026-12-01T00:00:00Z' },
    { lesson_id: 'B', gid: 'q9', seen: 2, wrong: 2, last_ok: false, last_var: 0, last_at: '2026-12-02T00:00:00Z' },
  ];
  const db = {
    auth: { getSession: async () => ({ data: { session: { user: { id: owner } } } }) },
    rpc: async () => ({ error: { status: 503, message: 'network' } }), // الرفع يفشل فيبقى الطابور
    from: () => {
      const q = { select: () => q, order: () => q, range: async (from) => ({ data: from === 0 ? rows : [], error: null }) };
      return q;
    },
  };
  assert.equal(await syncAllQuiz(db, owner), true);
  const st = allStats(owner);
  assert.deepEqual(st.B.q9, { n: 2, w: 2, l: 0, v: 0, t: Date.parse('2026-12-02T00:00:00Z') });
  assert.equal(st.A.q1.n, 4); // 3 من الخادم + 1 من الطابور
  assert.equal(st.A.q1.l, 1); // آخر نتيجة صحيحة (من الطابور)
  assert.equal(st.A.q1.w, 2);
  assert.equal(await syncAllQuiz(db, 'guest'), false); // الزائر: محلي فقط
});

test('«راجع أخطائي»: السؤال المُتقَن يخرج، والذي أخطأت فيه آخر مرة يبقى', () => {
  const st = {
    A: {
      q1: { n: 20, w: 1, l: 1, t: 1 }, // 5٪ وآخر مرة صحيحة ← يخرج
      q2: { n: 20, w: 1, l: 0, t: 2 }, // آخر مرة خطأ ← يبقى
      q3: { n: 5, w: 2, l: 1, t: 3 }, // 40٪ بالضبط ← يبقى
    },
  };
  assert.deepEqual(weakList(st, [A]).map((r) => r.gid), ['q2', 'q3']);
});

test('محاولة رُفضت بـ blocked_version تبقى في الطابور ولا تُحذف', async () => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v), removeItem: (k) => delete store[k] };
  const { recordAttempt, pendingCount, syncQuiz } = await import('../src/lib/quizStats.js');
  const owner = 'u-blocked';
  recordAttempt(owner, { id: 'p9', lesson: 'A', at: new Date().toISOString(), answers: [{ g: 'q1', v: 0, ok: true }] });
  const blocked = { auth: { getSession: async () => ({ data: { session: { user: { id: owner } } } }) }, rpc: async () => ({ status: 400, error: { code: 'P0001', message: 'blocked_version' } }) };
  await syncQuiz(blocked, owner);
  assert.equal(pendingCount(owner), 1); // كانت تُحذف قبل الإصلاح
  const ok = { ...blocked, rpc: async () => ({ error: null }) };
  await syncQuiz(ok, owner); // بعد التحديث تُرفع
  assert.equal(pendingCount(owner), 0);
  // خطأ دائم آخر (مثلاً رفض صيغة) يُحذف حتى لا يسدّ الطابور
  recordAttempt(owner, { id: 'p10', lesson: 'A', at: new Date().toISOString(), answers: [{ g: 'q1', v: 0, ok: true }] });
  await syncQuiz({ ...blocked, rpc: async () => ({ status: 400, error: { code: 'P0001', message: 'الدرس غير موجود' } }) }, owner);
  assert.equal(pendingCount(owner), 0);
});

test('مخزن نافذة البلاغ: يُفتح ويُغلق (يستعمله زر الرجوع)', async () => {
  const { openReport, closeReport, isReportOpen } = await import('../src/lib/reportSheet.js');
  assert.equal(isReportOpen(), false);
  openReport({ lessonId: 'A', kind: 'question', ref: 'q1', ctx: 'x' });
  assert.equal(isReportOpen(), true);
  closeReport();
  assert.equal(isReportOpen(), false);
});
