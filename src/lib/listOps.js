// عمليات بسيطة على القوائم (تُرجع قائمة جديدة ولا تعدّل الأصل) — يستعملها محرّر الدروس
export const move = (arr, i, d) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const a = arr.slice();
  [a[i], a[j]] = [a[j], a[i]];
  return a;
};
export const setAt = (arr, i, patch) => arr.map((x, k) => (k === i ? { ...x, ...patch } : x));
export const removeAt = (arr, i) => arr.filter((_, k) => k !== i);
export const insertAt = (arr, i, item) => [...arr.slice(0, i), item, ...arr.slice(i)];
