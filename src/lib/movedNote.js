// الطالب كان مع معلم اختاره، ثم صار بلا معلم بعد تغيّر صفه: أعاده الخادم إلى المعلم الأساسي
export function movedNote(last, now, grade) {
  if (!last || !now || now.chosen || !grade || last.grade === grade) return '';
  return `${last.name} لا يدرّس صفك الجديد، فعُدت إلى المعلم الأساسي «كلمة».`;
}
