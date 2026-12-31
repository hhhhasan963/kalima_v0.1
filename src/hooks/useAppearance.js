import { useEffect } from 'react';

// المظهر (الوضع المظلم وحجم الخط) من إعدادات المستخدم. يُستعمل في تطبيق الطالب ولوحة المعلم. يعيد dark.
export function useAppearance(S) {
  const prefersDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = S.theme === 'dark' || (S.theme !== 'light' && prefersDark());
  useEffect(() => {
    const r = document.documentElement;
    if (S.theme === 'dark' || S.theme === 'light') r.setAttribute('data-theme', S.theme);
    else r.removeAttribute('data-theme');
    r.setAttribute('data-boot', dark ? 'd' : 'l'); // خلفية html من index.html
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = dark ? '#0d2420' : '#1f4d45';
    // يقرؤه سكربت index.html عند الإقلاع القادم ليظهر #boot بالثيم الصحيح قبل تحميل JavaScript
    try {
      localStorage.setItem('kalima:theme', S.theme === 'dark' || S.theme === 'light' ? S.theme : 'system');
    } catch {}
  }, [S.theme, dark]);

  useEffect(() => {
    document.documentElement.style.setProperty('--fs', (S.fs || 21) + 'px');
  }, [S.fs]);

  return dark;
}
