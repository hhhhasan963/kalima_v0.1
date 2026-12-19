// طبقات «الرجوع»: النوافذ المفتوحة (Sheet) تسجّل نفسها هنا، فزر الرجوع في أندرويد يغلق أعلى نافذة أولاً.
const stack = [];

export function pushBack(fn) {
  stack.push(fn);
  return () => {
    const i = stack.lastIndexOf(fn);
    if (i >= 0) stack.splice(i, 1);
  };
}

export function handleBack() {
  const fn = stack.pop();
  if (!fn) return false;
  fn();
  return true;
}
