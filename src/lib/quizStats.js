// إحصاء الأسئلة ومحاولات الاختبار: محلياً أولاً (يعمل بلا إنترنت)، ثم يُرفع إلى Supabase للمسجّلين.
//
//   stats[lessonId][gid] = { n: مرات الظهور, w: مرات الخطأ, l: آخر نتيجة (1 صحيحة · 0 خاطئة), v: آخر صيغة, t: الوقت }
//   queue = محاولات لم تُرفع بعد (كل محاولة لها معرّف فريد، فلا تُحتسب مرتين إن أُعيد رفعها)
//
// عميل Supabase يُمرَّر من الخارج (db) ليسهل اختبار هذا الملف بلا اتصال.
// الزائر (guest): كل شيء محلي. عند إنشاء حساب أو تسجيل الدخول تُنقل محاولاته إلى الحساب وتُرفع.
import { PREVIEW_OWNER } from './sandbox.js';

const GUEST = 'guest';
const isLocalOnly = (owner) => owner === GUEST || owner === PREVIEW_OWNER; // لا يُرفع إلى الخادم
const keyOf = (owner) => 'kalima:v3:quiz:' + owner;
const MAX_QUEUE = 100;

function read(owner) {
  try {
    const d = JSON.parse(localStorage.getItem(keyOf(owner)));
    if (d && typeof d === 'object') return { stats: d.stats && typeof d.stats === 'object' ? d.stats : {}, queue: Array.isArray(d.queue) ? d.queue : [] };
  } catch {}
  return { stats: {}, queue: [] };
}
function write(owner, d) {
  try {
    localStorage.setItem(keyOf(owner), JSON.stringify(d));
  } catch {}
}

// يطبّق محاولة على إحصاء درس (بلا تعديل المدخل)
export function applyAttempt(stats, attempt) {
  const out = { ...stats };
  const t = Date.parse(attempt.at) || Date.now();
  (attempt.answers || []).forEach((a) => {
    const s = out[a.g] || { n: 0, w: 0, l: 1, v: 0, t: 0 };
    out[a.g] = { n: s.n + 1, w: s.w + (a.ok ? 0 : 1), l: a.ok ? 1 : 0, v: a.v || 0, t: Math.max(s.t || 0, t) };
  });
  return out;
}

export const statsOf = (owner, lessonId) => read(owner).stats[lessonId] || {};
export const pendingCount = (owner) => read(owner).queue.length;

export function recordAttempt(owner, attempt) {
  const d = read(owner);
  d.stats[attempt.lesson] = applyAttempt(d.stats[attempt.lesson] || {}, attempt);
  d.queue.push(attempt);
  if (d.queue.length > MAX_QUEUE) d.queue = d.queue.slice(-MAX_QUEUE);
  write(owner, d);
}

// ينقل ما سجّله الزائر على هذا الجهاز إلى حساب (مرة واحدة)
export function migrateGuest(uid) {
  if (!uid || isLocalOnly(uid)) return;
  const g = read(GUEST);
  if (!Object.keys(g.stats).length && !g.queue.length) return;
  const d = read(uid);
  Object.entries(g.stats).forEach(([lesson, st]) => {
    const cur = d.stats[lesson] || {};
    Object.entries(st).forEach(([gid, s]) => {
      const c = cur[gid];
      cur[gid] = !c ? s : { n: c.n + s.n, w: c.w + s.w, ...((s.t || 0) >= (c.t || 0) ? { l: s.l, v: s.v, t: s.t } : { l: c.l, v: c.v, t: c.t }) };
    });
    d.stats[lesson] = cur;
  });
  d.queue = d.queue.concat(g.queue).slice(-MAX_QUEUE);
  write(uid, d);
  try {
    localStorage.removeItem(keyOf(GUEST));
  } catch {}
}

// فشل مؤقت (شبكة أو خادم) ← نُبقي المحاولة ونعيد لاحقاً. غير ذلك (رفض الخادم للبيانات) ← نتخلى عنها حتى لا تعلق الطابور
const isTransient = (e) => !e || /blocked_version/.test(String(e.message || '')) || e.status === 0 || e.status === 401 || e.status === 429 || /^PGRST30/.test(e.code || '') || /JWT/i.test(String(e.message || '')) || e.status >= 500 || /fetch|network|timeout|Failed/i.test(String(e.message || ''));

let inflight = null;

// يرفع الطابور ثم (إن أُعطي lessonId) يجلب إحصاء الدرس من الخادم ويدمجه. يرجع true إن تغيّر الإحصاء المحلي
export function syncQuiz(db, owner, lessonId = null) {
  if (!db || !owner || isLocalOnly(owner)) return Promise.resolve(false);
  if (inflight) return inflight.then(() => syncQuiz(db, owner, lessonId));
  inflight = (async () => {
    let changed = false;
    try {
      const d = read(owner);
      const left = [];
      let stop = false;
      // بلا جلسة صالحة لهذا الحساب يرفض الخادم الطلب: نُبقي الطابور إلى وقت لاحق
      if (db.auth) {
        const { data } = await db.auth.getSession();
        if (data?.session?.user?.id !== owner) return false;
      }
      for (const att of d.queue) {
        if (stop) {
          left.push(att);
          continue;
        }
        const { error, status } = await db.rpc('record_quiz', { p: att });
        if (!error) continue;
        if (isTransient({ status, code: error.code, message: error.message })) {
          stop = true;
          left.push(att);
        } else console.warn('[kalima] رُفضت محاولة اختبار وتم تجاهلها', error.message);
      }
      // محاولات أُضيفت أثناء الرفع تبقى في الطابور
      const sent = new Set(d.queue.map((a) => a.id));
      const now = read(owner);
      now.queue = left.concat(now.queue.filter((a) => !sent.has(a.id)));
      write(owner, now);

      if (lessonId && !stop) {
        const { data, error } = await db
          .from('question_stats')
          .select('gid,seen,wrong,last_ok,last_var,last_at')
          .eq('lesson_id', lessonId);
        if (!error && Array.isArray(data)) {
          let st = {};
          data.forEach((r) => {
            st[r.gid] = { n: r.seen, w: r.wrong, l: r.last_ok ? 1 : 0, v: r.last_var, t: Date.parse(r.last_at) || 0 };
          });
          // محاولات لم تُرفع بعد تُطبَّق فوق ما في الخادم
          read(owner).queue.filter((a) => a.lesson === lessonId).forEach((a) => (st = applyAttempt(st, a)));
          const d2 = read(owner);
          d2.stats[lessonId] = st;
          write(owner, d2);
          changed = true;
        }
      }
    } catch (e) {
      console.warn('[kalima] تعذّرت مزامنة إحصاء الاختبارات', e);
    }
    return changed;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

// إحصاء كل الدروس (لـ «راجع أخطائي»): {lessonId: {gid: {n,w,l,v,t}}}
export const allStats = (owner) => read(owner).stats;

// يرفع الطابور ثم يجلب إحصاء كل دروس الطالب من الخادم دفعة واحدة (صفحات 1000)، ليشمل ما درسه على جهاز آخر.
// الدروس التي لا صفوف لها في الخادم تبقى كما هي محلياً. يرجع true إن تغيّر شيء
export async function syncAllQuiz(db, owner) {
  if (!db || !owner || isLocalOnly(owner)) return false;
  await syncQuiz(db, owner, null); // يرفع الطابور أولاً (ويُسلسل مع أي مزامنة جارية)
  try {
    if (db.auth) {
      const { data } = await db.auth.getSession();
      if (data?.session?.user?.id !== owner) return false;
    }
    const rows = [];
    for (let from = 0; from < 10000; from += 1000) {
      const { data, error } = await db
        .from('question_stats')
        .select('lesson_id,gid,seen,wrong,last_ok,last_var,last_at')
        .order('lesson_id')
        .order('gid')
        .range(from, from + 999);
      if (error || !Array.isArray(data)) return false;
      rows.push(...data);
      if (data.length < 1000) break;
    }
    const byLesson = {};
    rows.forEach((r) => {
      (byLesson[r.lesson_id] ||= {})[r.gid] = { n: r.seen, w: r.wrong, l: r.last_ok ? 1 : 0, v: r.last_var, t: Date.parse(r.last_at) || 0 };
    });
    const d = read(owner);
    Object.entries(byLesson).forEach(([lid, st0]) => {
      let st = st0;
      d.queue.filter((a) => a.lesson === lid).forEach((a) => (st = applyAttempt(st, a))); // ما لم يُرفع بعد يُطبَّق فوق الخادم
      d.stats[lid] = st;
    });
    write(owner, d);
    return rows.length > 0;
  } catch (e) {
    console.warn('[kalima] تعذّرت مزامنة كل الإحصاءات', e);
    return false;
  }
}
