import { APP_VERSION } from '../version.js';

// V1.00 للإطلاق، وV1.001 … V1.009 للتطوير، ثم V1.01 للطلاب.
// من 1.x: ما بعد النقطة كسر من ثلاث خانات (01 = 010). إصدارات 0.x كما كانت (V0.79 ← 79).
// نفس الحساب في android/app/build.gradle وفي القاعدة (teacher_save_app_version)
export function versionCode(v = APP_VERSION) {
  const m = /^V(\d+)\.(\d{1,3})$/.exec(String(v).trim());
  if (!m) return 0;
  const major = +m[1];
  if (major === 0) return m[2].length > 2 ? 0 : +m[2];
  return m[2].length < 2 ? 0 : major * 1000 + +m[2].padEnd(3, '0');
}
