import { hasFullMark } from './score.js';

// الإنجازات: لكل إنجاز معرّف ثابت. عند تحققه يُسجَّل تاريخه في S.ach فلا يُسحب بعد ذلك
// (انقطاع السلسلة أو مسح الكلمات لا يلغيه). «مسح كل التقدم» وحده يمحوها.
const DAY = 864e5;

// أطول سلسلة متتالية في سجل الأيام المحققة (آخر 60 يوماً)، أو السلسلة الحالية إن كانت أكبر
export function bestStreak(S) {
  const days = [...new Set(S.days || [])].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of days) {
    const t = Date.parse(d + 'T12:00:00Z');
    if (Number.isNaN(t)) continue;
    run = prev !== null && t - prev === DAY ? run + 1 : 1;
    prev = t;
    if (run > best) best = run;
  }
  return Math.max(best, S.st || 0);
}

export const ACHS = [
  { id: 'first', icon: 'spark', title: 'أول خطوة', desc: 'أنهِ أول تمرين', test: (S) => Object.values(S.bp || {}).some((v) => v > 0) },
  { id: 'word1', icon: 'bulb', title: 'أول كلمة', desc: 'احفظ كلمة', test: (S, saved) => saved.length >= 1 },
  { id: 'word10', icon: 'book', title: '10 كلمات', desc: 'احفظ 10 كلمات', test: (S, saved) => saved.length >= 10 },
  { id: 'st3', icon: 'fire', title: '3 أيام', desc: 'ادرس 3 أيام متتالية', test: (S) => bestStreak(S) >= 3 },
  { id: 'st7', icon: 'fire', title: '7 أيام', desc: 'ادرس 7 أيام متتالية', test: (S) => bestStreak(S) >= 7 },
  { id: 'xp100', icon: 'star', title: '100 نقطة', desc: 'اجمع 100 XP', test: (S) => (S.xp || 0) >= 100 },
  { id: 'xp500', icon: 'star', title: '500 نقطة', desc: 'اجمع 500 XP', test: (S) => (S.xp || 0) >= 500 },
  { id: 'full', icon: 'trophy', title: 'علامة كاملة', desc: 'جاوب كل أسئلة درس صح', test: (S) => hasFullMark(S) },
];

// الإنجازات المتحققة الآن ولم تُسجَّل بعد: {id: تاريخ ISO}، أو null إن لم يجدّ شيء
export function newAchievements(S, saved, now = new Date()) {
  const have = S.ach || {};
  const add = {};
  for (const a of ACHS) if (!have[a.id] && a.test(S, saved || [])) add[a.id] = now.toISOString();
  return Object.keys(add).length ? add : null;
}

export const isUnlocked = (a, S, saved) => !!(S.ach && S.ach[a.id]) || a.test(S, saved || []);
