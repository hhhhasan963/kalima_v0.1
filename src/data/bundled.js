// النسخة المضمّنة في التطبيق: تُستعمل فقط عند أول تشغيل بلا إنترنت (قبل أن يُحفظ أي محتوى من Supabase).
//   lessons = الدرس الأول المفتوح من كل كتاب في كل الصفوف، كاملاً (لا يُضمَّن غير المفتوح: نصه سيظهر لمن يفكّ الحزمة)
//   stubs   = مكان الوحدتين 2 و3 في كل كتاب: صفّان مقفلان باسم الوحدة فقط (Unit 2)، يسجّل الزائر الدخول ليفتح الدروس
// تُولَّد من content/ بالأمر npm run build:bundled (يُشغَّل تلقائياً قبل dev و build و test). والباقي يأتي من Supabase ويُحفظ على الجهاز.
import { LESSONS, STUBS } from './lessons.generated.js';

export const BUNDLED = { lessons: LESSONS, stubs: STUBS };

// الصفوف والكتب (نسخة احتياطية تُستخدم عند أول تشغيل بدون إنترنت)
export const BUNDLED_CATALOG = {
  grades: [
    { id: 'g7', title: 'الصف السابع', available: true, access: 'open', order: 7 },
    { id: 'g8', title: 'الصف الثامن', available: true, access: 'open', order: 8 },
    { id: 'g9', title: 'الصف التاسع', available: true, access: 'open', order: 9 },
  ],
  books: [
    ...['g7', 'g8'].flatMap((g) => [
      { id: g + '-sb', grade: g, code: 'sb', title: 'Student’s Book', titleAr: 'كتاب الطالب', subtitle: 'كتاب الطالب', listTitle: 'الوحدات', order: 1 },
      { id: g + '-wb', grade: g, code: 'wb', title: 'Workbook', titleAr: 'كتاب النشاط', subtitle: 'كتاب النشاط', listTitle: 'الوحدات', order: 2 },
    ]),
    { id: 'g9-sb', grade: 'g9', code: 'sb', title: 'Student’s Book', titleAr: 'كتاب الطالب', subtitle: 'كتاب الطالب · 12 وحدة ودرسا مراجعة', listTitle: 'الوحدات ودروس المراجعة', order: 1 },
    { id: 'g9-wb', grade: 'g9', code: 'wb', title: 'Workbook', titleAr: 'كتاب النشاط', subtitle: 'كتاب النشاط · 12 وحدة واختبارا تقدّم', listTitle: 'الوحدات واختبارا التقدّم', order: 2 },
  ],
};
