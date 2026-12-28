// معاينة المعلم لتطبيق الطالب: كل ما يُحفظ تحت هذا المعرّف محلي ومؤقت ولا يصل إلى الخادم أبداً
// (لا تقدّم ولا نقاط ولا محاولات تمارين)، فلا يلوّث إحصاءات الطلاب ولا تقدّم المعلم نفسه.
export const PREVIEW_OWNER = 'preview';

// يمسح بيانات المعاينة المحلية: مفاتيح التقدّم (u1s:preview · u1w:preview) وإحصاء التمارين (kalima:v3:quiz:preview)
export function clearPreviewData() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.endsWith(':' + PREVIEW_OWNER))
      .forEach((k) => localStorage.removeItem(k));
  } catch {}
}
