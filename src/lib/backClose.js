// نافذة تملأ الشاشة (الماسح) تسجّل هنا إغلاقها، فيغلقها زر الرجوع قبل أي تنقّل
let close = null;
export const setBackClose = (fn) => (close = fn);
export function runBackClose() {
  if (!close) return false;
  close();
  return true;
}
