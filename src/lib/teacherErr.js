// رسالة خطأ مفهومة لعمليات المعلم على القاعدة (رفع، تعديل، حذف…)
export function uploadError(err) {
  if (err && err.code === '42501') return 'ليس لديك صلاحية معلم.';
  const msg = (err && err.message) || '';
  if (/fetch|network/i.test(msg)) return 'تعذّر الاتصال بالإنترنت.';
  return msg || 'حدث خطأ غير متوقع.';
}
