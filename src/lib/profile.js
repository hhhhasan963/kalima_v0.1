// رقم الواتساب: '' للحذف، والرقم المنظَّف إن كان صالحاً، وnull إن كان غير صالح
export function cleanPhone(v) {
  const s = String(v || '').replace(/[\s\-()]/g, '');
  if (!s) return '';
  return /^\+?\d{8,15}$/.test(s) ? s : null;
}

// «درس منجز»: اختبار أول (لا إعادة أخطاء) بـ15 سؤالاً على الأقل ونتيجة أكثر من 60%
export const lessonFinished = (correct, total) => total >= 15 && correct / total > 0.6;
