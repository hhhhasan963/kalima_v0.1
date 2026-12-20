// نتيجة الدرس: النسبة المئوية لأفضل اختبار (bp)، و«علامة كاملة» = اختبار من 10 أسئلة فأكثر بدرجة 100% (bf)
export const FULL_MARK_MIN_Q = 10;
export const bestPct = (S, id) => (S.bp || {})[id] || 0;
export const isDone = (S, id) => bestPct(S, id) > 0;
export const hasFullMark = (S) => Object.keys(S.bf || {}).length > 0;
