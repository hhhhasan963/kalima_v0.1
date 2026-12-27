// بنك الأسئلة (schema 3): يحوّل بيانات الدرس إلى اختبار جديد في كل مرة.
//
// بيانات الدرس:
//   QB = مجموعات أسئلة { id, c: 'comp'|'vocab', r: [أرقام الجمل], v: [صيغ] }  (صيغة = { q, o, oa?, a, e, qa? } أو { q, tf:1, a, e, qa? })
//   K  = كلمات مفتاحية [{ w, d, a }] ← تُولَّد أسئلتها هنا وقت التشغيل
//   Q  = الأسئلة المسطّحة (schema 2). إن لم يكن في الدرس QB فكل سؤال منها يصير مجموعة بصيغة واحدة (معرّفها q1 و q2... كما في القاعدة).
//
// الاختبار: أقسام ثلاثة (صح/خطأ · اختيار من متعدد · مفردات وكلمات مفتاحية)، لكل قسم تفعيل وعدد.
// من كل مجموعة تظهر صيغة واحدة فقط في الاختبار الواحد، والأولوية لما لم يره الطالب أو أخطأ فيه.
import { shuffle } from './shuffle.js';

export const MIN_Q = 5; // أقل عدد أسئلة لقسم مفعّل
const MAX_Q = 10; // أكثر عدد أسئلة لقسم واحد

export const SECTIONS = [
  { k: 'tf', t: 'صح أو خطأ' },
  { k: 'mcq', t: 'اختر الإجابة الصحيحة' },
  { k: 'words', t: 'مفردات وكلمات مفتاحية' },
];

// نوع السؤال ← [اسم الشارة، التلميح]
export const KIND = {
  tf: ['صح / خطأ', 'صح أم خطأ؟'],
  mcq: ['اختيار من متعدد', 'اختر الإجابة الصحيحة'],
  vocab: ['مفردات', 'اختر الكلمة المناسبة للفراغ'],
  key: ['كلمات مفتاحية', 'اختر الإجابة الصحيحة'],
};

export const bankOf = (L) =>
  Array.isArray(L.QB) && L.QB.length ? L.QB : (L.Q || []).map((q, i) => ({ id: 'q' + (i + 1), c: 'comp', r: [], v: [q] }));

const keywordGroups = (L) =>
  (Array.isArray(L.K) ? L.K : []).map((k) => ({ id: 'k:' + k.w, c: 'key', kw: k, v: [] }));

// المجموعات التي تصلح لقسم ما
export function eligible(L, sec) {
  const bank = bankOf(L);
  if (sec === 'words') return bank.filter((g) => g.c === 'vocab').concat(keywordGroups(L).filter((g) => canBuildKey(L, g.kw)));
  return bank.filter((g) => g.c !== 'vocab' && g.v.some((v) => (sec === 'tf') === !!v.tf));
}

// حدود كل قسم لهذا الدرس: avail = هل يوجد ما يكفي؟ min/max = نطاق العدد المسموح للطالب
export function limitsOf(L) {
  const out = {};
  SECTIONS.forEach(({ k }) => {
    const n = eligible(L, k).length;
    out[k] = { avail: n, min: Math.min(MIN_Q, n), max: Math.min(MAX_Q, n) };
  });
  return out;
}

export const defaultCfg = () => ({ tf: { on: true, n: MIN_Q }, mcq: { on: true, n: MIN_Q }, words: { on: true, n: MIN_Q } });

// يضبط إعداد الطالب على حدود الدرس: قسم لا أسئلة له يُعطَّل، والعدد داخل النطاق
export function normalizeCfg(L, cfg) {
  const lim = limitsOf(L);
  const base = defaultCfg();
  const out = {};
  SECTIONS.forEach(({ k }) => {
    const c = (cfg && cfg[k]) || base[k];
    const l = lim[k];
    const n = Math.max(l.min, Math.min(l.max, Number.isFinite(c.n) ? Math.round(c.n) : MIN_Q));
    out[k] = { on: l.avail > 0 && c.on !== false, n };
  });
  return out;
}

// سحب موزون بلا تكرار: وزن 3 لما لم يُرَ أو أخطأ فيه آخر مرة، ووزن 1 لغيره
function weightedPick(pool, n, stats) {
  pool = pool.slice();
  const res = [];
  while (res.length < n && pool.length) {
    const w = pool.map((g) => {
      const s = stats[g.id];
      return !s || s.l === 0 ? 3 : 1;
    });
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    let k = 0;
    while (k < pool.length - 1 && r >= w[k]) {
      r -= w[k];
      k++;
    }
    res.push(pool.splice(k, 1)[0]);
  }
  return res;
}

// «سؤال جديد» = مجموعة لم يُجب الطالب عنها صحيحاً قط (لم تظهر، أو ظهرت وأُخطئ فيها كل مرة). النقاط لهذه الأسئلة فقط
export const isFresh = (s) => !s || (s.n || 0) - (s.w || 0) <= 0;

// نقاط الاختبار: 10 لكل إجابة صحيحة على سؤال جديد. و+20 عند 80% فأكثر بشرط أن يكون في الاختبار MIN_Q أسئلة جديدة فأكثر.
// «أعد محاولة أخطائك» بلا نقاط. تُحسب من حقل fresh الذي يُثبَّت عند بناء الاختبار (قبل تسجيل المحاولة)
export function quizXp(items, oks, retry) {
  const newN = items.filter((c) => c.fresh).length;
  const newOk = items.reduce((a, c, i) => a + (oks[i] && c.fresh ? 1 : 0), 0);
  const n = items.length;
  const pc = n ? Math.round((oks.filter(Boolean).length / n) * 100) : 0;
  const xp = retry ? 0 : newOk * 10 + (pc >= 80 && newN >= MIN_Q ? 20 : 0);
  return { xp, newN, newOk };
}

// قاموس كلمات الدروس المحمَّلة (كلمة ← معنى عربي) يُمرَّر مع الدرس كحقل DICT ليُستعمل مصدراً لمشتتات الكلمات المفتاحية
export const withDict = (L, dict) => (dict ? { ...L, DICT: dict } : L);

// ====== أسئلة الكلمات المفتاحية: لا حد أدنى لعدد الكلمات في الدرس ======
const normAr = (x) => String(x || '').replace(/[\u064B-\u065F\u0670]/g, '').replace(/\s+/g, '');
const arParts = (x) => String(x || '').split(/[/،,؛;]/).map(normAr).filter(Boolean);
const sameArabic = (a, b) => {
  const y = arParts(b);
  return arParts(a).some((p) => y.includes(p));
};
// نفس الجذر التقريبي (praise ~ praised ~ praises): لا يصلح مشتتاً لأن الإجابة تصير ملتبسة
const stem = (w) => String(w).toLowerCase().replace(/[^a-z]/g, '').replace(/(ing|ed|es|s|d)$/, '');
const sameWord = (a, b) => {
  const x = stem(a);
  const y = stem(b);
  return x === y || (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x)));
};
// كلمة من كلمات الدرس أو القاموس العام تصلح مشتتاً: كلمة إنكليزية حقيقية (لا أداة ولا اسم علم ولا اختصار ولا كلمة قصيرة جداً)
const usableWord = (w, a) => /^[a-z]{4,}$/.test(w) && !!a && !/اسم|أداة|اختصار|مساعد|ملكية/.test(a);

// كلمات القاموس العام تُقرأ مفاتيحها مرة واحدة لكل قاموس (القاموس الكبير فيه آلاف الكلمات)
const keyCache = new WeakMap();
const keysOf = (obj) => {
  let k = keyCache.get(obj);
  if (!k) keyCache.set(obj, (k = Object.keys(obj)));
  return k;
};
// يزور مفاتيح كائن بترتيب عشوائي ويتوقف حين تُرجع fn القيمة true. القواميس الصغيرة تُمسح كلها،
// والكبيرة يُسحب منها عشوائياً بحد محاولات بدل خلط كل المفاتيح (خلط 30 ألف كلمة بطيء على الجوال)
function eachRandomKey(obj, fn) {
  const keys = keysOf(obj);
  if (keys.length <= 300) {
    for (const k of shuffle(keys)) if (fn(k)) return;
    return;
  }
  const tried = new Set();
  for (let i = 0; i < 400 && tried.size < keys.length; i++) {
    const k = keys[Math.floor(Math.random() * keys.length)];
    if (tried.has(k)) continue;
    tried.add(k);
    if (fn(k)) return;
  }
}

// مشتتات كلمة مفتاحية بالترتيب: بقية كلمات K ثم كلمات الدرس W ثم كلمات الدروس المحمَّلة DICT. بلا تكرار ولا الكلمة نفسها ولا كلمة بمعنى مطابق.
// wantDefs: للاتجاه «كلمة ← شرح» فلا تُؤخذ إلا كلمات K التي لها شرح (كلمات DICT ليس لها شروح إنكليزية). need: نكتفي بهذا العدد
function keyDistractors(L, k, wantDefs, need = 3) {
  const seen = [k.w];
  const out = [];
  const add = (w, d, a) => {
    if (out.length >= need || !w || seen.some((x) => sameWord(x, w))) return;
    if (!wantDefs && a && k.a && sameArabic(a, k.a)) return;
    seen.push(w);
    out.push({ w, d: d || '', a: a || '' });
  };
  shuffle((Array.isArray(L.K) ? L.K : []).filter((x) => x && x.w !== k.w && (!wantDefs || x.d))).forEach((x) => add(x.w, x.d, x.a));
  if (!wantDefs) {
    const W = L.W && typeof L.W === 'object' ? L.W : {};
    eachRandomKey(W, (w) => {
      if (usableWord(w, W[w])) add(w, '', W[w]);
      return out.length >= need;
    });
    const D = L.DICT && typeof L.DICT === 'object' ? L.DICT : {};
    eachRandomKey(D, (w) => {
      if (usableWord(w, D[w])) add(w, '', D[w]);
      return out.length >= need;
    });
  }
  return out;
}

// الكلمة تصلح لسؤال إن وُجد لها مشتتان على الأقل (ثلاثة خيارات فأكثر). تستعملها eligible و buildKey
export const canBuildKey = (L, k) => keyDistractors(L, k, false, 2).length >= 2;

function buildKey(L, g, stats) {
  const k = g.kw;
  const words = keyDistractors(L, k, false, 3);
  if (words.length < 2) return null;
  const defs = keyDistractors(L, k, true, 3);
  const s = stats[g.id];
  // الاتجاه 1 (كلمة ← شرح) لا يجوز إلا إن وُجدت 3 شروح أخرى، ولو تعارض ذلك مع تفضيل الاتجاه الذي لم يظهر آخر مرة
  const canDef = defs.length >= 3;
  const dirs = canDef ? [0, 1].filter((x) => !s || x !== s.v) : [0];
  const pool = dirs.length ? dirs : canDef ? [0, 1] : [0];
  const d = pool[Math.floor(Math.random() * pool.length)]; // 0: شرح ← كلمة · 1: كلمة ← شرح
  const opts = shuffle([k].concat((d ? defs : words).slice(0, 3)));
  return {
    gid: g.id, sec: 'words', kind: 'key', vi: d, tf: false, fresh: isFresh(s),
    q: d ? 'What does “' + k.w + '” mean?' : 'Which word means: “' + k.d + '”?',
    o: opts.map((x) => (d ? x.d : x.w)),
    oa: opts.map((x) => (d ? x.w + (x.a ? ' = ' + x.a : '') : x.a || '')),
    a: opts.indexOf(k),
    e: 'الكلمة: ' + k.w + (k.a ? ' = ' + k.a : '') + '. المعنى: ' + k.d,
    qa: null, // لا ترجمة للسؤال: ستكشف الإجابة
  };
}

// يبني سؤالاً واحداً من مجموعة. target (0/1) لموازنة صح/خطأ: يفضّل صيغة إجابتها كذلك
export function buildItem(L, g, sec, stats = {}, target = null) {
  if (g.c === 'key') return buildKey(L, g, stats);
  const s = stats[g.id];
  const wantTf = sec === 'tf';
  let vs = g.v.map((v, i) => [v, i]).filter(([v]) => !!v.tf === wantTf);
  if (!vs.length) vs = g.v.map((v, i) => [v, i]);
  if (target !== null && wantTf) {
    const m = vs.filter(([v]) => v.a === target);
    if (m.length) vs = m;
  }
  const alt = vs.filter(([, i]) => !s || i !== s.v);
  const pool = alt.length ? alt : vs;
  const [v, vi] = pool[Math.floor(Math.random() * pool.length)];
  const kind = v.tf ? 'tf' : g.c === 'vocab' ? 'vocab' : 'mcq';
  if (v.tf) {
    return { gid: g.id, sec, kind, vi, tf: true, fresh: isFresh(s), q: v.q, o: ['True', 'False'], oa: ['صح', 'خطأ'], a: v.a, e: v.e || '', qa: v.qa || null };
  }
  const order = shuffle(v.o.map((_, i) => i));
  return {
    gid: g.id, sec, kind, vi, tf: false, fresh: isFresh(s), q: v.q,
    o: order.map((i) => v.o[i]),
    oa: order.map((i) => (v.oa && v.oa[i]) || ''),
    a: order.indexOf(v.a), e: v.e || '', qa: v.qa || null,
  };
}

// موازنة صح/خطأ: لكل مجموعة نعرف أيّ الإجابتين تتيحه صيغها. ما يتيح واحدة فقط يُثبَّت، والباقي (يتيح الاثنتين) يُوزَّع ليتقارب عدد الصحيح والخاطئ
function balanceTargets(groups) {
  const has = groups.map((g) => new Set(g.v.filter((v) => v.tf).map((v) => v.a)));
  const tg = has.map((h) => (h.size === 1 ? [...h][0] : null));
  let t = tg.filter((x) => x === 0).length;
  let f = tg.filter((x) => x === 1).length;
  shuffle(tg.map((x, i) => i).filter((i) => tg[i] === null)).forEach((i) => {
    const pick = t < f || (t === f && Math.random() < 0.5) ? 0 : 1;
    tg[i] = pick;
    pick === 0 ? t++ : f++;
  });
  return tg;
}

// اختبار كامل. cfg = { tf:{on,n}, mcq:{on,n}, words:{on,n} } ← مصفوفة أسئلة مرتبة بالأقسام
export function makeTest(L, cfg, stats = {}) {
  const c = normalizeCfg(L, cfg);
  const used = new Set();
  const out = [];
  SECTIONS.forEach(({ k }) => {
    if (!c[k].on) return;
    const elig = eligible(L, k);
    const fresh = elig.filter((g) => !used.has(g.id));
    const chosen = weightedPick(fresh.length >= c[k].n ? fresh : fresh.concat(elig.filter((g) => used.has(g.id))), c[k].n, stats);
    chosen.forEach((g) => used.add(g.id));
    let tg = null;
    if (k === 'tf') tg = balanceTargets(chosen);
    chosen.forEach((g, i) => {
      const it = buildItem(L, g, k, stats, tg ? tg[i] : null);
      if (it) out.push(it);
    });
  });
  return out;
}

// «أعد محاولة أخطائك»: اختبار جديد من مجموعات الأسئلة الخاطئة بصيغ جديدة
export function retryTest(L, items, stats = {}) {
  const groups = new Map();
  bankOf(L).concat(keywordGroups(L)).forEach((g) => groups.set(g.id, g));
  return items.map((c) => groups.get(c.gid) && buildItem(L, groups.get(c.gid), c.sec, stats, null)).filter(Boolean);
}

// ====== محاولة الاختبار (للإحصاء والرفع) ======
const uuid = () => {
  try {
    if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  } catch {}
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 3) | 8).toString(16);
  });
};

export function makeAttempt(lessonId, items, oks, secs, retry) {
  const sections = {};
  items.forEach((c, i) => {
    const s = (sections[c.sec] = sections[c.sec] || [0, 0]);
    s[1]++;
    if (oks[i]) s[0]++;
  });
  return {
    id: uuid(),
    lesson: lessonId,
    at: new Date().toISOString(),
    secs: Math.max(0, Math.min(86400, Math.round(secs))),
    retry: !!retry,
    sections,
    answers: items.map((c, i) => ({ g: c.gid, v: c.vi, ok: !!oks[i] })),
  };
}

// ===== راجع أخطائي: أسئلة من عدة دروس =====
// خريطة مجموعات الدرس (gid ← مجموعة)، والقسم المناسب لبناء سؤال من مجموعة
export function groupMap(L) {
  const m = new Map();
  bankOf(L).concat(keywordGroups(L)).forEach((g) => m.set(g.id, g));
  return m;
}
export const secFor = (g) => (g.c === 'key' || g.c === 'vocab' ? 'words' : g.v.some((v) => !v.tf) ? 'mcq' : 'tf');
