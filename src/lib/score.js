// نتيجة الدرس: النسبة المئوية لأفضل اختبار (bp). النتائج القديمة (bs) كانت عدد الإجابات الصحيحة من أسئلة الدرس.
export const bestPct = (S, L) => {
  const p = (S.bp || {})[L.id] || 0;
  if (p) return p;
  const b = (S.bs || {})[L.id] || 0;
  return b ? Math.min(100, Math.round((b / Math.max(1, (L.Q || []).length)) * 100)) : 0;
};
export const isDone = (S, id) => ((S.bp || {})[id] || 0) > 0 || ((S.bs || {})[id] || 0) > 0;
// «علامة كاملة»: اختبار من 10 أسئلة فأكثر بدرجة 100%، أو علامة قديمة كاملة
export const hasFullMark = (S, lessons) =>
  Object.keys(S.bf || {}).length > 0 || lessons.some((l) => (l.Q || []).length > 0 && (S.bs || {})[l.id] === l.Q.length);
export const FULL_MARK_MIN_Q = 10;
