// النطق: على الجوال (Capacitor) نستخدم محرّك النظام عبر إضافة Text-to-Speech، وعلى الويب speechSynthesis.
// على الجوال: نجرّب en-US ثم en-GB ثم en (بعض المحرّكات لا تدعم en-US وحدها)، ونعيد المحاولة إن كان المحرّك لم يكتمل تشغيله،
// وإن فشل كل شيء نجرّب speechSynthesis داخل الـWebView، وإن فشل أيضاً نُبلغ التطبيق برسالة السبب (حدث kalima-tts-error).
import { Capacitor } from '@capacitor/core';
import { isNative } from './native.js';

const LANGS = ['en-US', 'en-GB', 'en'];
// ⚠ مهم: كائن إضافة Capacitor (Proxy) يرد على أي خاصية بما فيها `then`، فإذا أعدناه من دالة async أو مرّرناه إلى await
// عدّه JavaScript وعداً واستدعى then عليه فيعلّق إلى الأبد (هذا كان سبب تعطّل النطق في APK).
// لذلك نحمله دائماً داخل حاوية عادية { T } ولا نرجعه مباشرة.
let gen = 0; // يُلغي المحاولات المتأخرة عند طلب نطق جديد أو إيقاف
let holder = null;
const getPlugin = async () => {
  if (!holder) holder = { T: (await import('@capacitor-community/text-to-speech')).TextToSpeech };
  return holder;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const msg = (e) => (e && (e.message || e.errorMessage)) || String(e);

function webSpeak(text, rate, onend, onerror) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = rate;
  if (onend) u.onend = onend;
  if (onerror) u.onerror = onerror;
  speechSynthesis.speak(u);
}

// مهلة لأي استدعاء أصلي: بعض حالات الفشل في الإضافة لا ترفض الوعد أبداً بل يبقى معلّقاً
const withTimeout = (p, ms, label) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('لا استجابة خلال ' + ms / 1000 + ' ثوانٍ (' + label + ')')), ms))]);

// هل إضافة النطق الأصلية تستجيب فعلاً؟ نفحصها مرة واحدة ونحتفظ بالنتيجة: 'ok' أو 'dead'
let nativeState = 'unknown';
let nativeWhy = '';
async function checkNative(force) {
  if (!force && nativeState !== 'unknown') return nativeState === 'ok';
  try {
    const { T } = await withTimeout(getPlugin(), 4000, 'تحميل الإضافة');
    await withTimeout(T.isLanguageSupported({ lang: 'en-US' }), 3000, 'isLanguageSupported');
    nativeState = 'ok';
    nativeWhy = '';
  } catch (e) {
    nativeState = 'dead';
    nativeWhy = msg(e);
  }
  return nativeState === 'ok';
}

async function nativeSpeak(text, rate, onend, onerror) {
  const my = ++gen;
  let last = '';
  // 1) إضافة لا تستجيب (تعلّق بلا خطأ): ننتقل فوراً إلى speechSynthesis داخل الـWebView ونُبلغ بالسبب مرة واحدة
  if (!(await checkNative())) {
    if (my !== gen) return;
    window.dispatchEvent(new CustomEvent('kalima-tts-error', { detail: 'الإضافة الأصلية لا تستجيب: ' + nativeWhy }));
    try {
      if (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') {
        webSpeak(text, rate, onend, onerror);
        return;
      }
    } catch {}
    if (onerror) onerror();
    return;
  }
  // 2) الإضافة تستجيب: en-US ثم en-GB ثم en، مع إعادة محاولة (المحرّك قد لا يكون جاهزاً عند أول طلب)
  try {
    const { T } = await getPlugin();
    for (const lang of LANGS) {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (my !== gen) return;
        try {
          await T.speak({ text, lang, rate, pitch: 1, volume: 1, category: 'ambient' });
          if (my === gen && onend) onend();
          return;
        } catch (e) {
          last = msg(e);
          if (my !== gen) return;
          if (attempt === 0) await sleep(400);
        }
      }
    }
  } catch (e) {
    last = msg(e);
  }
  if (my !== gen) return;
  try {
    if (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') {
      webSpeak(text, rate, onend, onerror);
      return;
    }
  } catch (e) {
    last += ' | ' + msg(e);
  }
  window.dispatchEvent(new CustomEvent('kalima-tts-error', { detail: last || 'unknown' }));
  if (onerror) onerror();
}

// ينطق نصاً إنكليزياً. onend عند الانتهاء، onerror عند الفشل.
export function speakText(text, rate, onend, onerror) {
  if (isNative) {
    nativeSpeak(text, rate, onend, onerror);
    return;
  }
  webSpeak(text, rate, onend, onerror);
}

export function cancelSpeech() {
  gen++;
  if (isNative) {
    getPlugin().then(({ T }) => T.stop()).catch(() => {});
    return;
  }
  speechSynthesis.cancel();
}
