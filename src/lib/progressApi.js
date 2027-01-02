import { supabase } from './supabase.js';
import { rollStreak } from './streak.js';

// إعدادات خاصة بالجهاز لا تُرسل للخادم (عرض الشريط الجانبي)
export const DEVICE_ONLY = ['sbw', 'sbl', 'rm', 'rh', 'ui'];

export { rollStreak };

function toServer(S) {
  const o = { ...S };
  DEVICE_ONLY.forEach((k) => delete o[k]);
  return o;
}

export function sanitizeRemote(row) {
  const S = row && row.state && typeof row.state === 'object' && !Array.isArray(row.state) ? row.state : {};
  const saved = row && Array.isArray(row.saved) ? row.saved.filter((x) => typeof x === 'string') : [];
  const out = { xp: 0, st: 0, d: '', mute: false, ...S };
  // تنظيف عدّادات النقاط القادمة من الخادم (قيم غريبة أو كثيرة)
  if (out.xd !== undefined || out.xb !== undefined) {
    const N = normXp(out);
    Object.assign(out, { xb: N.xb, xd: N.xd, xp: totalXp(N) });
  }
  return { S: out, saved };
}

// ===== النقاط (XP): عدّاد لكل جهاز بدل «الأكبر» =====
// الحالة: xb (أساس قديم) + xd {معرّف الجهاز: ما كسبه هذا الجهاز}، والمجموع xp = xb + مجموع xd.
// الدمج: الأكبر لكل جهاز على حدة، فلا تضيع نقاط جهاز بسبب آخر، والدمج يعطي النتيجة نفسها بأي ترتيب وعند تكراره.
const MAX_DEVICES = 50;
const cleanNum = (v) => (Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), 1e7) : 0);

export function normXp(S) {
  const hasNew = (S.xd && typeof S.xd === 'object') || S.xb !== undefined;
  // حالة قديمة (قبل هذا التعديل): كل نقاطها تصير أساساً
  if (!hasNew) return { xb: cleanNum(S.xp), xd: {} };
  const xd = {};
  Object.entries(S.xd && typeof S.xd === 'object' && !Array.isArray(S.xd) ? S.xd : {})
    .slice(0, MAX_DEVICES)
    .forEach(([k, v]) => {
      if (k.length <= 24 && cleanNum(v) > 0) xd[k] = cleanNum(v);
    });
  // نسخة قديمة من التطبيق تكتب xp فقط: ما زاد عن المجموع يصير أساساً بدل أن يضيع
  const sum = Object.values(xd).reduce((t, v) => t + v, 0);
  const xp = cleanNum(S.xp);
  const xb0 = cleanNum(S.xb);
  return { xb: xp > xb0 + sum ? xp - sum : xb0, xd };
}

export const totalXp = ({ xb, xd }) => xb + Object.values(xd).reduce((s, v) => s + v, 0);

function mergeXp(a, b) {
  const A = normXp(a);
  const B = normXp(b);
  const xd = { ...B.xd };
  Object.entries(A.xd).forEach(([k, v]) => (xd[k] = Math.max(xd[k] || 0, v)));
  const m = { xb: Math.max(A.xb, B.xb), xd };
  return { ...m, xp: totalXp(m) };
}

// يُستدعى عند أي تغيير في xp (داخل patch): يسجّل الزيادة باسم هذا الجهاز
export function trackXp(s, change, dev) {
  const gain = (change.xp || 0) - (s.xp || 0);
  if (!(gain > 0)) return change;
  const N = normXp(s);
  const xd = { ...N.xd, [dev]: (N.xd[dev] || 0) + gain };
  return { ...change, xb: N.xb, xd, xp: totalXp({ xb: N.xb, xd }) };
}

// تقدّم الزائر يُضاف إلى الحساب: نقاطه تدخل بمفتاح فريد فتُجمع مع نقاط الحساب بدل أن يغلب الأكبر
export function foldGuestXp(S, stamp) {
  const xp = totalXp(normXp(S));
  return { ...S, xb: 0, xd: xp > 0 ? { ['g' + stamp]: xp } : {}, xp };
}

// نقل تقدّم الزائر إلى الحساب. «مسح كل التقدّم» عند الزائر يخصّه وحده: لا يُمسح به تقدّم الحساب
export function adoptGuest(account, gS, gW, stamp = Date.now().toString(36)) {
  const g = { xp: 0, st: 0, d: '', mute: false, ...(gS || {}) };
  delete g.rs;
  if (account.S.rs) g.rs = account.S.rs;
  const guest = { S: foldGuestXp(g, stamp), saved: Array.isArray(gW) ? gW : [] };
  return mergeProgress(guest, account);
}

export const PREFS = ['name', 'theme', 'fs', 'rate', 'pt', 'mute', 'slow', 'nb', 'ob', 'hap', 'g', 'fn', 'ln', 'phone', 'tg'];

// دمج تقدّم محلي (فيه تغييرات لم تُرفع) مع تقدّم الخادم، بدون خسارة أي إنجاز:
// النقاط: عدّاد لكل جهاز (انظر mergeXp) — النتائج: الأكبر — الكلمات: اتحاد — الإعدادات: الخادم ثم المحلي
export function mergeProgress(local, remote) {
  // «مسح كل التقدم» على أحد الجهازين: الأحدث مسحاً يلغي ما قبله
  const ra = local.S.rs || 0;
  const rb = remote.S.rs || 0;
  if (ra !== rb) return ra > rb ? local : remote;
  const a = local.S;
  const b = remote.S;
  const out = { ...b };

  PREFS.forEach((k) => {
    out[k] = b[k] !== undefined ? b[k] : a[k];
    if (out[k] === undefined) delete out[k];
  });
  // إعدادات غُيّرت على هذا الجهاز بعد آخر تغيير في الخادم تبقى
  if ((a.pa || 0) > (b.pa || 0)) {
    PREFS.forEach((k) => {
      if (a[k] !== undefined) out[k] = a[k];
    });
    out.pa = a.pa;
  }
  const X = mergeXp(a, b);
  const vd = [...new Set([...(a.vd || []), ...(b.vd || [])])].sort().slice(-60);
  if (vd.length) out.vd = vd;
  const ld = { ...(b.ld || {}), ...(a.ld || {}) };
  if (Object.keys(ld).length) out.ld = ld;
  out.xp = X.xp;
  out.xb = X.xb;
  out.xd = X.xd;

  // السلسلة: الأحدث يفوز، وعند التساوي الأكبر
  if ((a.d || '') > (b.d || '')) {
    out.st = a.st || 0;
    out.d = a.d;
  } else if ((a.d || '') === (b.d || '')) {
    out.st = Math.max(a.st || 0, b.st || 0);
    out.d = a.d || b.d || '';
  } else {
    out.st = b.st || 0;
    out.d = b.d || '';
  }

  // نقاط اليوم: الأحدث، وعند التساوي الأكبر — والكلمات التي أُخذت نقاطها: اتحاد
  const td = (a.td || '') > (b.td || '') ? a.td : b.td;
  if (td) {
    out.td = td;
    out.tp = Math.max(a.td === td ? a.tp || 0 : 0, b.td === td ? b.tp || 0 : 0);
  }
  const wx = { ...(b.wx || {}), ...(a.wx || {}) };
  if (Object.keys(wx).length) out.wx = wx;

  const days = [...new Set([...(b.days || []), ...(a.days || [])])].sort().slice(-60);
  if (days.length) out.days = days;

  // أفضل نسبة مئوية لكل درس (bp): الأكبر — وعلامات «النتيجة الكاملة» (bf): اتحاد
  const bp = { ...(b.bp || {}) };
  Object.entries(a.bp || {}).forEach(([k, v]) => {
    bp[k] = Math.max(bp[k] || 0, v || 0);
  });
  if (Object.keys(bp).length) out.bp = bp;
  const bf = { ...(b.bf || {}), ...(a.bf || {}) };
  if (Object.keys(bf).length) out.bf = bf;

  // الكلمات: اتحاد، إلا ما حُذف (wd) بعد آخر إضافة (wa)
  const latestOf = (x = {}, y = {}) => {
    const o = { ...x };
    Object.entries(y).forEach(([k, v]) => (o[k] = Math.max(o[k] || 0, v)));
    return o;
  };
  const wa = latestOf(a.wa, b.wa);
  const wd = latestOf(a.wd, b.wd);
  if (Object.keys(wa).length) out.wa = wa;
  if (Object.keys(wd).length) out.wd = wd;
  // معاني الكلمات المحفوظة: اتحاد (المحلي يغلب)
  const wm = { ...(b.wm || {}), ...(a.wm || {}) };
  if (Object.keys(wm).length) out.wm = wm;

  // الإنجازات: اتحاد، والتاريخ الأقدم يبقى
  const ach = { ...(b.ach || {}) };
  Object.entries(a.ach || {}).forEach(([id, t]) => {
    if (!ach[id] || t < ach[id]) ach[id] = t;
  });
  if (Object.keys(ach).length) out.ach = ach;
  const saved = [...new Set([...remote.saved, ...local.saved])].filter((w) => !(wd[w] > (wa[w] || 0)));

  const bx = {};
  const bxa = a.bx || {};
  const bxb = b.bx || {};
  saved.forEach((w) => {
    const x = bxa[w];
    const y = bxb[w];
    // آخر مراجعة تفوز (t)، وللبيانات القديمة الموعد الأبعد
    const newer = x && y && ((x.t || 0) !== (y.t || 0) ? (x.t || 0) > (y.t || 0) : x.d >= y.d);
    const pick = x && y ? (newer ? x : y) : x || y;
    if (pick) bx[w] = pick;
  });
  out.bx = bx;

  // مكان القراءة لكل درس: الأحدث يفوز
  const rp = { ...(b.rp || {}) };
  Object.entries(a.rp || {}).forEach(([k, v]) => {
    if (!rp[k] || (v.t || 0) > (rp[k].t || 0)) rp[k] = v;
  });
  if (Object.keys(rp).length) out.rp = rp;

  // آخر درس وتبويب: من هذا الجهاز (الأحدث نشاطاً)
  if (a.last) out.last = a.last;
  if (a.lt) out.lt = a.lt;
  if (a.grade !== undefined) out.grade = a.grade; // آخر صف اخترته على هذا الجهاز
  return { S: out, saved };
}

export async function fetchProgress(userId) {
  const { data, error } = await supabase
    .from('progress')
    .select('state,saved,updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveProgress(userId, S, saved) {
  const { error } = await supabase
    .from('progress')
    .upsert({ user_id: userId, state: toServer(S), saved }, { onConflict: 'user_id' });
  if (error) throw error;
}
