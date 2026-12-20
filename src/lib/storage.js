// قراءة/كتابة JSON في localStorage. تفشل بصمت (وضع خاص، أو امتلاء الحصة، أو JSON تالف) وترجع القيمة الاحتياطية
export function readJSON(key, fallback = null) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON(key, v) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {}
}
