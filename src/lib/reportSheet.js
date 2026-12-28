import { useSyncExternalStore } from 'react';

// حالة نافذة «أبلغ عن خطأ» مشتركة: نافذة واحدة في App، تفتحها شاشة التمرين وتبويب الترجمة،
// ويغلقها زر الرجوع (App.handleBack) قبل أي تنقّل
let info = null;
const subs = new Set();
const set = (v) => {
  info = v;
  subs.forEach((f) => f());
};
export const openReport = (i) => set(i);
export const closeReport = () => set(null);
export const isReportOpen = () => info !== null;
export const useReportInfo = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => info
  );
