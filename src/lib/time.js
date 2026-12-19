// نص «منذ ...» بالعربية مع صيغ المثنى والجمع الصحيحة
const unit = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);

export function ago(ts, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 45) return 'الآن';
  const m = Math.round(s / 60);
  if (m < 60) return 'منذ ' + unit(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة');
  const h = Math.round(m / 60);
  if (h < 24) return 'منذ ' + unit(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
  const d = Math.round(h / 24);
  return 'منذ ' + unit(d, 'يوم', 'يومين', 'أيام', 'يوماً');
}

// تاريخ ووقت بأرقام لاتينية
export function stamp(ts) {
  try {
    return new Date(ts).toLocaleString('ar-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
  }
}

// عدّ عربي: 1 مادة راسبة · 2 مادتان راسبتان · 3-10 مواد راسبة · 11+ مادة راسبة
export function failedPhrase(n) {
  if (n === 1) return 'مادة راسبة واحدة';
  if (n === 2) return 'مادتين راسبتين';
  if (n <= 10) return `${n} مواد راسبة`;
  return `${n} مادة راسبة`;
}
