// نقاط وقت الدراسة: 10 نقاط لكل دقيقة فعلية، دون حد يومي
export const MINUTE_XP = 10;
export const IDLE_MS = 90_000;

// acc: الميلي ثانية المتراكمة. لا يُحسب الوقت في الخلفية، ولا في غير شاشات الدراسة،
// ولا بعد 90 ثانية دون لمس إلا إن كان الصوت يعمل
export function tickStudy(acc, { visible, active, idle, playing }, dt) {
  if (!visible || !active || (idle > IDLE_MS && !playing)) return { acc, xp: 0 };
  const t = acc + Math.min(dt, 2000); // لا نحسب قفزات نوم الجهاز
  return t >= 60_000 ? { acc: t - 60_000, xp: MINUTE_XP } : { acc: t, xp: 0 };
}
