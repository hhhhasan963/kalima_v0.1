// محتوى رمز QR للمعلم: نص يقرؤه تطبيق كلمة فقط (رابط الويب مؤجل)
export const qrPayload = (code) => 'KALIMA:' + code;
export function parseQr(text) {
  const m = /^\s*KALIMA:([A-Z0-9]{6})\s*$/i.exec(String(text || ''));
  return m ? m[1].toUpperCase() : null;
}
