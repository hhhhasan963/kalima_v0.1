import { useSyncExternalStore } from 'react';

// حالة الهيرو الحالي للشريط الجانبي (الشاشة العريضة): { title, back, p } حيث p من 0 إلى 1 = مقدار ما خرج الهيرو من الشاشة
let state = null;
const subs = new Set();

export const setHeroState = (next) => {
  const a = state;
  if (a === next || (a && next && a.title === next.title && a.back === next.back && Math.abs(a.p - next.p) < 0.02)) return;
  state = next;
  subs.forEach((f) => f());
};

export const useHeroState = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state
  );

// نفس شرط تخطيط الشاشة العريضة في CSS (شريط جانبي بدل الشريط السفلي)
export const isWideLayout = () =>
  typeof matchMedia === 'function' && matchMedia('(min-width:900px), (orientation:landscape) and (min-width:560px)').matches;
