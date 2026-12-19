// أول تشغيل: شاشة بداية 3 ثوانٍ (ثم ثانية واحدة)، وشرح قصير يظهر مرة واحدة فقط.
const K_LAUNCHED = 'alamati-lite.launched.v1';
const K_ONBOARDED = 'alamati-lite.onboarded.v1';

const get = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k) => {
  try {
    localStorage.setItem(k, '1');
  } catch {}
};

// هل لدى المستخدم بيانات من نسخ سابقة؟ (طالب محفوظ أو طالب مربوط) ← ليس مستخدماً جديداً
function hasHistory() {
  if (get('alamati-lite.selection.v1')) return true;
  try {
    return (JSON.parse(get('alamati-lite.lock.v3') || 'null')?.students?.length ?? 0) > 0;
  } catch {
    return false;
  }
}

export const isFirstLaunch = () => !get(K_LAUNCHED) && !hasHistory();
export const markLaunched = () => set(K_LAUNCHED);

export function needsOnboarding() {
  if (get(K_ONBOARDED)) return false;
  if (hasHistory()) {
    set(K_ONBOARDED); // مستخدم قديم رقّى التطبيق: لا نزعجه بالشرح
    return false;
  }
  return true;
}
export const markOnboarded = () => set(K_ONBOARDED);
