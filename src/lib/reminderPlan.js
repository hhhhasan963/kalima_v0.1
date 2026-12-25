import { dayKey } from './streak.js';

// أيام التذكير بعد اليوم: أسبوع كامل ثم تباعد (9، 13، 20، 29). بعد شهر يتوقف عمداً حتى لا نزعج الطالب
export const OFFSETS = [0, 1, 2, 3, 4, 5, 6, 9, 13, 20, 29];
export const REMINDER_IDS = OFFSETS.map((_, i) => i + 1);

// خطة التذكيرات: يتخطى ما فات وقته، واليوم إن تحقق هدفه. late = بعد انقطاع أسبوع (نص مختلف)
export function reminderPlan({ time, doneToday, now = new Date() }) {
  let [h, m] = String(time || '19:00').split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) [h, m] = [19, 0];
  const out = [];
  OFFSETS.forEach((off, i) => {
    const at = new Date(now);
    at.setDate(at.getDate() + off);
    at.setHours(h, m, 0, 0);
    if (at <= now) return;
    if (doneToday && dayKey(at.getTime()) === dayKey(now.getTime())) return;
    out.push({ id: REMINDER_IDS[i], at, late: off >= 7 });
  });
  return out;
}
