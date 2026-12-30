import { createClient } from '@supabase/supabase-js';
import { makeGuardedFetch } from './guardFetch.js';
import { versionCode } from './versionCode.js';

// رابط «استعادة كلمة المرور» يصل بـ #access_token=...&type=recovery، ويعالجه supabase-js ثم يمسحه.
// نقرأه هنا قبل إنشاء العميل حتى لا يفوتنا.
const hashParams = (() => {
  try {
    return new URLSearchParams(location.hash.slice(1));
  } catch {
    return new URLSearchParams('');
  }
})();
export const startedAsRecovery = hashParams.get('type') === 'recovery';
export const authUrlError = hashParams.get('error_code')
  ? { code: hashParams.get('error_code'), message: hashParams.get('error_description') || '' }
  : null;

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// بدون مفاتيح يعمل التطبيق محلياً (بدون تسجيل دخول) بالدروس المضمّنة
export const supabase =
  url && key ? createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true },
        global: {
          // رقم النسخة مع كل طلب: الخادم يرفض الدوال الحساسة للنسخة المحظورة (blocked_version)
          headers: { 'x-app-version': String(versionCode()) },
          fetch: makeGuardedFetch((...a) => fetch(...a), () => window.dispatchEvent(new Event('kalima:blocked-version'))),
        },
      }) : null;

// عميل بلا حساب: محتوى الزائر يُطلب به حتى في «معاينة الزائر» من حساب المعلم
export const guestDb =
  url && key ? createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'kalima-guest' },
        global: { headers: { 'x-app-version': String(versionCode()) }, fetch: makeGuardedFetch((...a) => fetch(...a), () => window.dispatchEvent(new Event('kalima:blocked-version'))) },
      }) : null;

// المفتاح الذي يحفظ به supabase-js الجلسة في المتصفح
export const authStorageKey = url ? 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token' : null;
