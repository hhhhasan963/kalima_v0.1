// سلسلة الأيام: اليوم بتوقيت دمشق، ولا يُحسب إلا عند بلوغ الهدف اليومي.
export const DEFAULT_GOAL = 300;
export const GOALS = [100, 200, 300, 500];
// الأهداف القديمة (أقل من 100) تُضرب بـ10، والحد الأعلى 500
export const goalOf = (S) => {
  const g = S.g || DEFAULT_GOAL;
  return Math.min(g < 100 ? g * 10 : g, 500);
};
export const VIP_POINTS = 500;
export const VIP_DAYS = 7;

const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus', year: 'numeric', month: '2-digit', day: '2-digit' });
export const dayKey = (now = Date.now()) => fmt.format(now);
const prevDay = (key) => new Date(Date.parse(key + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);

export const todayPoints = (S, now) => (S.td === dayKey(now) ? S.tp || 0 : 0);

// يصفّر السلسلة إذا فات يوم كامل بدون بلوغ الهدف (فتح التطبيق وحده لا يزيدها)
export function rollStreak(S, now) {
  const td = dayKey(now);
  if (!S.st || S.d === td || S.d === prevDay(td)) return S;
  return { ...S, st: 0 };
}

// يضيف نقاط دراسة اليوم، ويزيد السلسلة مرة واحدة عند بلوغ الهدف
export function addDaily(S, points, now) {
  if (!(points > 0)) return {};
  const td = dayKey(now);
  const tp = todayPoints(S, now) + points;
  const out = { td, tp };
  if (tp >= VIP_POINTS && !(S.vd || []).includes(td)) out.vd = [...(S.vd || []), td].slice(-60);
  if (tp >= goalOf(S) && S.d !== td) {
    out.d = td;
    out.days = [...new Set([...(S.days || []), td])].slice(-60);
    out.st = S.d === prevDay(td) ? (S.st || 0) + 1 : 1;
  }
  return out;
}

const NAMES = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

export function weekDays(S, now) {
  const today = dayKey(now);
  const noon = Date.parse(today + 'T12:00:00Z');
  const fromSat = (new Date(noon).getUTCDay() + 1) % 7;
  // السلسلة الحالية تغطي أياماً قبل بدء تسجيل الأيام
  const first = S.st && S.d ? new Date(Date.parse(S.d + 'T12:00:00Z') - (S.st - 1) * 864e5).toISOString().slice(0, 10) : null;
  return Array.from({ length: 7 }, (_, i) => {
    const t = noon + (i - fromSat) * 864e5;
    const key = new Date(t).toISOString().slice(0, 10);
    const done = (S.days || []).includes(key) || (!!first && key >= first && key <= S.d);
    return { key, name: NAMES[new Date(t).getUTCDay()], today: key === today, done };
  });
}

// طالب متميز: 500 نقطة على الأقل في 7 أيام متتالية، تنتهي اليوم أو أمس
export function isDistinguished(S, now) {
  const days = new Set(S.vd || []);
  let key = dayKey(now);
  if (!days.has(key)) key = prevDay(key);
  let n = 0;
  while (days.has(key)) {
    n++;
    key = prevDay(key);
  }
  return n >= VIP_DAYS;
}
