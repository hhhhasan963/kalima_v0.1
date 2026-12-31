// حسابات الحركة (دوال نقية تُختبر دون متصفح)

// تبطئة في النهاية: تبدأ سريعة وتهدأ قبل الوصول
export const easeOut = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);

// القيمة المعروضة في لحظة k من 0 إلى 1 أثناء العدّ من a إلى b (أعداد صحيحة دائماً)
export const countValue = (a, b, k) => (k >= 1 ? b : Math.round(a + (b - a) * easeOut(k)));

// مدة العدّ: قصيرة للفروق الصغيرة وأطول للكبيرة، بين 350 و900 ملّي ثانية
export const countMs = (a, b) => Math.round(Math.min(900, 350 + Math.abs(b - a) * 3));

// هل يستحق تغيّر المستوى احتفالاً؟ فقط إن زاد المستوى وزادت نقاط هذا الجهاز نفسه
// (دمج نقاط جهاز آخر عند المزامنة لا يستدعي احتفالاً عند كل دخول)
export const shouldCelebrate = (prev, now) => !!prev && now.lv > prev.lv && now.mine > prev.mine;
