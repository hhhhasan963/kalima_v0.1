// اختبارات بنك الأسئلة وإحصاء الاختبارات:  npm test   (أو:  node --test tests/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// localStorage وهمي لبيئة Node
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { bankOf, buildItem, defaultCfg, eligible, limitsOf, makeAttempt, makeTest, normalizeCfg, retryTest } = await import('../src/lib/quizBank.js');
const { applyAttempt, migrateGuest, pendingCount, recordAttempt, statsOf, syncQuiz } = await import('../src/lib/quizStats.js');

// درس بصيغة ما تعيده get_lessons_by_ids (QB و K و Q) من ملف المحتوى
const file = JSON.parse(readFileSync(new URL('../content/G9-SB-U1.json', import.meta.url), 'utf8'));
const QB = file.questions.map((g) => ({ id: g.id, c: g.cat, r: g.ref, v: g.variants }));
const L = { id: 'g9-sb-1', QB, K: file.keywords, Q: QB.filter((g) => g.c === 'comp').map((g) => g.v[0]), SS: file.sentences };
// درس قديم: أسئلة مسطّحة فقط
// أسئلة مسطّحة بالصيغة القديمة (schema 2) مضمّنة هنا حتى لا يعتمد الاختبار على أي ملف خارج المشروع
const OLD_Q = [{"q": "What did Mrs. Al-Hroub win?", "o": ["The Global Teacher Prize", "A medical degree", "A school building", "A clown contest"], "a": 0, "e": "فازت بجائزة المعلم العالمي (Global Teacher Prize)."}, {"q": "Which of these is NOT mentioned in the text?", "o": ["Balloons", "Puppets", "Hula-hoops", "Tablets"], "a": 3, "e": "لم يُذكر الجهاز اللوحي (Tablets) في النص."}, {"q": "Her aim is to make the classroom a ___ place.", "o": ["calm and fun", "quiet and boring", "strict and serious", "dark and cold"], "a": 0, "e": "النص: a calm and fun place."}, {"q": "Who pays for the toys and balloons?", "o": ["The school", "The committee", "Mrs. Al-Hroub", "The parents"], "a": 2, "e": "تدفع ثمنها من مالها الخاص (her own money)."}, {"q": "In “which she still employs”, the word “employs” means:", "o": ["uses", "sells", "forgets", "hires"], "a": 0, "e": "employs هنا بمعنى تستخدم (uses)."}, {"q": "What did Mrs. Al-Hroub dream of being?", "o": ["A doctor", "A clown", "A pilot", "A principal"], "a": 0, "e": "كان حلمها أن تصبح طبيبة."}, {"q": "She plans to use part of her winnings to ___.", "o": ["train other teachers", "buy a car", "build a hospital", "travel abroad"], "a": 0, "e": "لتدريب معلمين آخرين (train other teachers)."}, {"q": "Mrs. Al-Hroub was a well-paid teacher at the beginning.", "tf": 1, "a": 1, "e": "كانت poorly paid أي قليلة الأجر، فالعبارة خطأ."}, {"q": "Her pupils may not see an exercise book in the first month.", "tf": 1, "a": 0, "e": "صحيح: may not even see an exercise book."}, {"q": "Parents always agree with the “play” method from the start.", "tf": 1, "a": 1, "e": "خطأ: Parents often refuse the focus on play."}];
const OLD = { id: 'g9-sb-9', Q: OLD_Q };

test('حدود الأقسام للدرس', () => {
  const lim = limitsOf(L);
  assert.ok(lim.tf.avail >= 10 && lim.mcq.avail >= 10);
  assert.equal(lim.words.avail, 5 + 6); // 5 جمل مفردات + 6 كلمات مفتاحية
  assert.deepEqual([lim.tf.min, lim.tf.max], [5, 10]);
});

test('اختبار كامل: 5 أسئلة من كل قسم، بلا تكرار، وكل سؤال سليم', () => {
  for (let r = 0; r < 300; r++) {
    const t = makeTest(L, defaultCfg());
    assert.equal(t.length, 15);
    assert.equal(new Set(t.map((c) => c.gid)).size, 15, 'مجموعة مكررة في اختبار واحد');
    for (const c of t) {
      assert.equal(c.o.length, c.tf ? 2 : 4);
      assert.equal(new Set(c.o).size, c.o.length);
      assert.ok(c.a >= 0 && c.a < c.o.length);
      assert.equal(c.oa.length, c.o.length);
      if (c.kind === 'vocab') assert.ok(c.qa && c.q.includes('___'));
      if (c.kind === 'key') assert.equal(c.qa, null);
      if (c.tf) assert.deepEqual(c.o, ['True', 'False']);
    }
    const tf = t.filter((c) => c.sec === 'tf');
    const trues = tf.filter((c) => c.a === 0).length;
    assert.ok(trues >= 2 && trues <= 3, 'صح/خطأ غير متوازنة: ' + trues);
  }
});

test('قسم معطّل لا يظهر، وكل الأقسام معطّلة = اختبار فارغ', () => {
  const cfg = defaultCfg();
  cfg.tf.on = false;
  assert.ok(makeTest(L, cfg).every((c) => c.sec !== 'tf'));
  const none = { tf: { on: false, n: 5 }, mcq: { on: false, n: 5 }, words: { on: false, n: 5 } };
  assert.equal(makeTest(L, none).length, 0);
});

test('الدرس القديم (أسئلة مسطّحة فقط) يعمل بالمحوّل، وقسم المفردات غير متاح', () => {
  const bank = bankOf(OLD);
  assert.equal(bank.length, 10);
  assert.equal(bank[0].id, 'q1'); // نفس معرّف القاعدة للأسئلة القديمة
  const lim = limitsOf(OLD);
  assert.equal(lim.words.avail, 0);
  const c = normalizeCfg(OLD, defaultCfg());
  assert.equal(c.words.on, false);
  const t = makeTest(OLD, c);
  assert.ok(t.length >= 5 && t.every((x) => x.sec !== 'words'));
  assert.ok(t.every((x) => x.a >= 0 && x.a < x.o.length));
});

test('الأولوية للأسئلة الخاطئة أو التي لم تُرَ', () => {
  const mcqGroups = eligible(L, 'mcq');
  const stats = {};
  mcqGroups.forEach((g, i) => (stats[g.id] = { n: 3, w: i < 3 ? 3 : 0, l: i < 3 ? 0 : 1, v: 0, t: 1 })); // أول 3 مجموعات أخطأ فيها
  const wrongIds = new Set(mcqGroups.slice(0, 3).map((g) => g.id));
  let hits = 0, total = 0;
  const cfg = { tf: { on: false }, mcq: { on: true, n: 5 }, words: { on: false } };
  for (let r = 0; r < 1500; r++) makeTest(L, cfg, stats).forEach((c) => { total++; if (wrongIds.has(c.gid)) hits++; });
  // 3 مجموعات من ~25 (12%) بوزن 3 ← نصيبها المتوقع نحو 29% وأكثر من ضعف نصيبها العادي
  assert.ok(hits / total > 0.22, 'نسبة ظهور الأخطاء ' + (hits / total).toFixed(2));
});

test('الصيغة المعروضة آخر مرة لا تتكرر مباشرة إن وُجدت غيرها', () => {
  const g = L.QB.find((x) => x.id === 'c03'); // فيها 4 صيغ
  for (let r = 0; r < 100; r++) {
    const it = buildItem(L, g, 'mcq', { c03: { n: 1, w: 0, l: 1, v: 0, t: 1 } });
    assert.notEqual(it.vi, 0);
  }
});

test('«أعد محاولة الأخطاء» تبني أسئلة من المجموعات نفسها', () => {
  const t = makeTest(L, defaultCfg());
  const r = retryTest(L, t.slice(0, 4), {});
  assert.deepEqual(r.map((c) => c.gid), t.slice(0, 4).map((c) => c.gid));
});

test('محاولة الاختبار: الشكل والمجاميع', () => {
  const t = makeTest(L, defaultCfg());
  const oks = t.map((_, i) => i % 3 !== 0);
  const a = makeAttempt(L.id, t, oks, 61.4, false);
  assert.match(a.id, /^[0-9a-f-]{36}$/);
  assert.equal(a.answers.length, 15);
  assert.equal(a.secs, 61);
  assert.equal(Object.values(a.sections).reduce((s, x) => s + x[1], 0), 15);
  assert.deepEqual(a.answers[0], { g: t[0].gid, v: t[0].vi, ok: false });
});

test('الإحصاء المحلي والزائر ثم نقله إلى الحساب', () => {
  store.clear();
  const t = makeTest(L, defaultCfg());
  const a1 = makeAttempt(L.id, t, t.map(() => true), 30, false);
  recordAttempt('guest', a1);
  assert.equal(statsOf('guest', L.id)[t[0].gid].n, 1);
  assert.equal(pendingCount('guest'), 1);
  migrateGuest('u1');
  assert.equal(pendingCount('guest'), 0);
  assert.equal(pendingCount('u1'), 1);
  assert.equal(statsOf('u1', L.id)[t[0].gid].l, 1);
  migrateGuest('u1'); // لا شيء ليُنقل
  assert.equal(pendingCount('u1'), 1);
});

test('رفع الطابور: ينجح، لا يتكرر، ويتحمّل الأعطال المؤقتة', async () => {
  store.clear();
  const sent = [];
  let fail = true;
  const db = {
    rpc: async (fn, { p }) => (fail ? { error: { message: 'TypeError: Failed to fetch' } } : (sent.push(p.id), { data: true })),
    from: () => ({ select: () => ({ eq: async () => ({ data: [{ gid: 'c01', seen: 4, wrong: 1, last_ok: true, last_var: 2, last_at: '2026-12-01T00:00:00Z' }], error: null }) }) }),
  };
  const t = makeTest(L, defaultCfg());
  recordAttempt('u1', makeAttempt(L.id, t, t.map(() => true), 10, false));
  recordAttempt('u1', makeAttempt(L.id, t, t.map(() => false), 10, false));
  assert.equal(await syncQuiz(db, 'u1', L.id), false); // عطل شبكة: تبقى المحاولتان
  assert.equal(pendingCount('u1'), 2);
  fail = false;
  await syncQuiz(db, 'u1', L.id);
  assert.equal(pendingCount('u1'), 0);
  assert.equal(sent.length, 2);
  assert.equal(statsOf('u1', L.id).c01.n, 4); // إحصاء الخادم
  assert.equal(await syncQuiz(null, 'u1', L.id), false); // بلا عميل
  assert.equal(await syncQuiz(db, 'guest', L.id), false); // الزائر لا يُرفع
});

test('رفض الخادم لمحاولة (بيانات غير صالحة) لا يعلّق الطابور', async () => {
  store.clear();
  const db = { rpc: async () => ({ error: { message: 'الدرس غير موجود', status: 400 } }), from: () => ({ select: () => ({ eq: async () => ({ data: [], error: null }) }) }) };
  const t = makeTest(L, defaultCfg());
  recordAttempt('u2', makeAttempt('nope', t, t.map(() => true), 5, false));
  await syncQuiz(db, 'u2', null);
  assert.equal(pendingCount('u2'), 0);
});

test('applyAttempt لا يعدّل المدخل', () => {
  const st = { a: { n: 1, w: 0, l: 1, v: 0, t: 1 } };
  const out = applyAttempt(st, { at: '2026-12-01T00:00:00Z', answers: [{ g: 'a', v: 1, ok: false }, { g: 'b', v: 0, ok: true }] });
  assert.equal(st.a.n, 1);
  assert.deepEqual([out.a.n, out.a.w, out.a.l, out.a.v, out.b.n], [2, 1, 0, 1, 1]);
});

test('قاموس كبير (30 ألف كلمة): تُقرأ مفاتيحه مرة واحدة ولا يُمسح كله عند بناء أسئلة الكلمات المفتاحية', async () => {
  const { withDict } = await import('../src/lib/quizBank.js');
  const al = 'abcdefghijklmnopqrstuvwxyz';
  const D = {};
  for (let i = 0; i < 30000; i++) {
    let w = '', x = i + 1000;
    while (x > 0) { w += al[x % 26]; x = Math.floor(x / 26); }
    D[w.padEnd(5, 'q')] = 'معنى' + i;
  }
  let keysCalls = 0, reads = 0;
  const P = new Proxy(D, {
    ownKeys: (t) => (keysCalls++, Reflect.ownKeys(t)),
    get: (t, k, r) => (typeof k === 'string' && reads++, Reflect.get(t, k, r)),
  });
  const LD = withDict({ ...L, K: [L.K[0]], W: {} }, P); // كلمة مفتاحية واحدة: كل مشتتاتها من القاموس
  for (let i = 0; i < 20; i++) { limitsOf(LD); makeTest(LD, defaultCfg()); }
  assert.equal(keysCalls, 1, 'مفاتيح القاموس تُقرأ مرة واحدة فقط');
  assert.ok(reads < 3000, 'قُرئت ' + reads + ' كلمة: القاموس يُمسح كله'); // قبل الإصلاح كان يُقرأ 30 ألفاً في كل دورة
});
