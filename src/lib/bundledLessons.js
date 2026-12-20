// الدروس المضمّنة في التطبيق لصف معيّن (نسخة احتياطية لأول تشغيل بلا إنترنت)
//   المسجّل: الدرس الأول من كل كتاب كاملاً (ينزّل الباقي بعد تسجيل الدخول، وهو متصل بالإنترنت)
//   الزائر:  الدرس المفتوح منها كاملاً، وغير المفتوح مقفلاً، ثم مكان الوحدتين التاليتين مقفلين باسم الوحدة فقط (يظهران بلا إنترنت)
const lockedCopy = (l) => ({ ...l, SS: [], Q: [], QB: [], K: [], W: {}, locked: true });

export function bundledLessonsFor(bundled, audience, grade) {
  const full = bundled.lessons.filter((l) => l.grade === grade);
  if (audience === 'user' || audience === 'all') return full;
  return full.map((l) => (l.free ? l : lockedCopy(l))).concat((bundled.stubs || []).filter((l) => l.grade === grade));
}
