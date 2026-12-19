// نسخة محفوظة من آخر نتيجة لعرضها بدون إنترنت
const KEY = 'alamati-lite.cache.v4';

export function saveCache({ studentId, student, fetchedAt }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ studentId, student, fetchedAt }));
  } catch {}
}

export function loadCache(studentId) {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!c || c.studentId !== studentId || !c.student || !Array.isArray(c.student.subjects) || !Number.isFinite(c.fetchedAt)) return null;
    return { student: c.student, fetchedAt: c.fetchedAt };
  } catch {
    return null;
  }
}

export function clearCache() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
