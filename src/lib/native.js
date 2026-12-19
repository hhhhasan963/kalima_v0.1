// جسر التطبيق الأصلي (Capacitor). على الويب تعمل كل الدوال بدائل آمنة أو لا تفعل شيئاً.
import { Capacitor } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();

// تهيئة عند الإقلاع: إخفاء شاشة البداية.
// شريط الحالة: على أندرويد 15+ تُرسم الصفحة تحته دائماً (edge-to-edge)،
// فلونه يأتي من CSS (:root::before في base.css)، وألوان أيقونات الشريط من SystemBars في capacitor.config.json.
export async function initNative() {
  if (!isNative) return;
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  } catch {}
}

// لون أيقونات شريطي الحالة والتنقل حسب السمة (داكنة على فاتح، فاتحة على داكن)
export async function setBarsTheme(theme) {
  if (!isNative) return;
  try {
    const core = await import('@capacitor/core');
    await core.SystemBars?.setStyle?.({ style: theme === 'dark' ? 'DARK' : 'LIGHT' });
  } catch {}
}

// زر الرجوع في أندرويد. handle() ترجع true إذا عالجت الرجوع (إغلاق نافذة أو صفحة)،
// وإلا فنحن في الرئيسية: الضغطة الأولى تعرض تنبيهاً، والثانية خلال ثانيتين تغلق التطبيق.
export async function listenBack(handle, onFirstExit) {
  if (!isNative) return () => {};
  const { App } = await import('@capacitor/app');
  let armed = false;
  let timer = 0;
  const sub = await App.addListener('backButton', () => {
    if (handle()) {
      armed = false;
      return;
    }
    if (armed) {
      App.exitApp();
      return;
    }
    armed = true;
    onFirstExit && onFirstExit();
    clearTimeout(timer);
    timer = setTimeout(() => (armed = false), 2000);
  });
  return () => {
    clearTimeout(timer);
    sub.remove();
  };
}
