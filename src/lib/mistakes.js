import { buildItem, groupMap, secFor, withDict } from './quizBank.js';

// «راجع أخطائي»: اختبار من أضعف أسئلة الطالب في كل الدروس (من إحصاء الأسئلة).
export const MIN_WEAK = 3; // أقل عدد يستحق عرض الميزة
export const MAX_ITEMS = 10;
export const WEAK_RATIO = 0.4; // سؤال آخر إجابته صحيحة يبقى ضعيفاً فقط إن كانت نسبة خطئه بهذا الحد

const groupsCache = new WeakMap();
const groupsOf = (L) => {
  if (!groupsCache.has(L)) groupsCache.set(L, groupMap(L));
  return groupsCache.get(L);
};
const usable = (L) => L && !L.locked && (L.QB || L.Q || L.K);

// المرشّحون مرتّبون: ما أخطأ فيه آخر مرة أولاً، ثم الأعلى نسبة خطأ، ثم الأكثر خطأً، ثم الأقدم.
// تُهمل المجموعات التي لم تعد موجودة في الدرس، والدروس غير المحمّلة، وما لم يُخطئ فيه الطالب قط.
export function weakList(allStats, lessons) {
  const byId = new Map(lessons.filter(usable).map((L) => [L.id, L]));
  const rows = [];
  for (const [lid, st] of Object.entries(allStats || {})) {
    const L = byId.get(lid);
    if (!L) continue;
    const gm = groupsOf(L);
    for (const [gid, s] of Object.entries(st || {})) {
      if (gm.has(gid) && s && s.w > 0 && s.n > 0 && (s.l === 0 || s.w / s.n >= WEAK_RATIO)) rows.push({ lid, gid, n: s.n, w: s.w, l: s.l, t: s.t || 0 });
    }
  }
  const lastWrong = (r) => (r.l === 0 ? 0 : 1);
  return rows.sort((a, b) => lastWrong(a) - lastWrong(b) || b.w / b.n - a.w / a.n || b.w - a.w || a.t - b.t || (a.gid < b.gid ? -1 : 1));
}

const shuffle = (a) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

// يبني الاختبار: { items, retry(wrongItems), count } أو null إن لم يوجد ما يكفي
export function buildMistakes({ stats, lessons, dict, limit = MAX_ITEMS }) {
  const weak = weakList(stats, lessons);
  const byId = new Map(lessons.filter(usable).map((L) => [L.id, withDict(L, dict)]));
  const make = (row) => {
    const L = byId.get(row.lid);
    const g = L && groupsOf(lessons.find((x) => x.id === row.lid)).get(row.gid);
    if (!g) return null;
    const it = buildItem(L, g, secFor(g), (stats && stats[row.lid]) || {}, null);
    return it ? { ...it, lid: row.lid, lbl: L.short || L.label || '' } : null;
  };
  const items = [];
  const rows = [];
  for (const r of weak) {
    if (items.length >= limit) break;
    const it = make(r);
    if (it) {
      items.push(it);
      rows.push(r);
    }
  }
  if (!items.length) return null;
  const rowOf = new Map(items.map((it, i) => [it.gid + '@' + it.lid, rows[i]]));
  return {
    items: shuffle(items),
    count: weak.length,
    // إعادة محاولة الأخطاء داخل الجولة: صيغ جديدة لنفس المجموعات
    retry: (wrong) => shuffle(wrong.map((c) => rowOf.get(c.gid + '@' + c.lid)).filter(Boolean).map(make).filter(Boolean)),
  };
}
