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

// معرّف عشوائي ثابت لهذا التثبيت، يُستعمل لعدّاد نقاطه (يُنشأ أول مرة)
export function deviceId() {
  try {
    let v = localStorage.getItem('kalima:dev');
    if (!v) {
      v = (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 8);
      localStorage.setItem('kalima:dev', v);
    }
    return v;
  } catch {
    return 'x';
  }
}
