// معاني الكلمات المحفوظة (S.wm): نحفظ المعنى مع الكلمة حتى لا يضيع إذا غيّر الطالب الصف.
// الكلمات المحفوظة قبل ذلك: نملأ معانيها من الدروس المحمّلة عند توفرها.
export const missingMeanings = (saved, wm, mean) => {
  const out = {};
  for (const k of saved) {
    if (wm && wm[k]) continue;
    const m = mean(k);
    if (m) out[k] = m;
  }
  return out;
};

// معنى العرض: المحفوظ أولاً، ثم معنى الدروس الحالية
export const meaningOf = (k, wm, mean) => (wm && wm[k]) || mean(k) || '';
