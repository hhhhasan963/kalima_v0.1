import { useSyncExternalStore } from 'react';

// حالة طلب تغيير الصف، مشتركة بين المزامنة وبطاقة «معلوماتي»
let state = { pending: null, rejected: false };
const subs = new Set();
export const setGradeState = (v) => {
  state = { pending: v?.pending || null, rejected: !!v?.rejected };
  subs.forEach((f) => f());
};
export const useGradeState = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state
  );
