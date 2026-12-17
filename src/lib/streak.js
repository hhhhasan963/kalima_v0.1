// سلسلة الأيام: اليوم بتوقيت دمشق، ولا يُحسب إلا عند بلوغ الهدف اليومي.
export const DEFAULT_GOAL = 30;
export const GOALS = [20, 30, 50, 80];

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
  if (tp >= (S.g || DEFAULT_GOAL) && S.d !== td) {
    out.d = td;
    out.st = S.d === prevDay(td) ? (S.st || 0) + 1 : 1;
  }
  return out;
}
