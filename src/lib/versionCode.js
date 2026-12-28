import { APP_VERSION } from '../version.js';

// V<major>.<minor> ← major*1000 + minor (V0.49 ← 49، V0.99 ← 99، V1.00 ← 1000). نفس حساب android/app/build.gradle.
// لا تغيّر هذه الصيغة بعد إصدار علني: الخادم يقارن هذه الأعداد. الصيغة غير الصالحة ← 0
export function versionCode(v = APP_VERSION) {
  const m = /^V(\d+)\.(\d{1,2})$/.exec(String(v).trim());
  return m ? +m[1] * 1000 + +m[2] : 0;
}
