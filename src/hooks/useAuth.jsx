import { cancelReminders, unregisterPush } from '../lib/notify.js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authStorageKey, startedAsRecovery, supabase } from '../lib/supabase.js';
import { PREVIEW_OWNER } from '../lib/sandbox.js';

const AuthContext = createContext(null);
const GUEST_KEY = 'kalima:guest';

// المستخدم المحفوظ على الجهاز (من جلسة supabase-js في localStorage). نقرؤه فوراً بلا شبكة.
// يُستعمل لأمرين: (1) نفتح التطبيق مباشرة من النسخة المحلية دون انتظار المصادقة، (2) بلا إنترنت وبجلسة منتهية يبقى التطبيق يعمل.
// عند عودة الاتصال يجدّد supabase-js الجلسة تلقائياً.
function storedUser() {
  try {
    const s = JSON.parse(localStorage.getItem(authStorageKey));
    return s && s.user && s.user.id ? s.user : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = لم يُحسم بعد
  // مستخدم محفوظ ← نفتح التطبيق فوراً. السبب: عند وجود جلسة منتهية الصلاحية وبلا إنترنت تنتظر getSession() إعادات محاولة تجديد
  // الرمز حتى 30 ثانية (AUTO_REFRESH_TICK_DURATION_MS في supabase-js)، فلو انتظرناها لعلقت شاشة «جارٍ التحميل» هذه المدة.
  const [offlineUser, setOfflineUser] = useState(() => (supabase ? storedUser() : null));
  const [authReady, setAuthReady] = useState(false); // انتهى getSession فعلاً (يُستعمل لعرض «غير متصل» بدقة)
  const [recovery, setRecovery] = useState(startedAsRecovery); // يفتح شاشة «كلمة مرور جديدة»
  const [guest, setGuest] = useState(() => {
    try {
      return localStorage.getItem(GUEST_KEY) === '1';
    } catch {
      return false;
    }
  });

  const setGuestMode = useCallback((on) => {
    setGuest(on);
    try {
      if (on) localStorage.setItem(GUEST_KEY, '1');
      else localStorage.removeItem(GUEST_KEY);
    } catch {}
  }, []);

  useEffect(() => {
    if (!supabase) {
      setSession(null);
      setAuthReady(true);
      return;
    }
    let alive = true;
    // سقف انتظار 3 ثوانٍ لمن ليس عنده مستخدم محفوظ (لا نترك الشاشة معلّقة). لا سقف عند فتح رابط استعادة كلمة المرور.
    const cap = startedAsRecovery
      ? 0
      : setTimeout(() => {
          if (alive) setSession((s) => (s === undefined ? null : s));
        }, 3000);
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!alive) return;
        clearTimeout(cap);
        setAuthReady(true);
        if (data.session) {
          setOfflineUser(null);
          setSession(data.session);
        } else {
          // خطأ شبكة: نبقي المستخدم المحفوظ. بلا خطأ: الجلسة ملغاة فعلاً (مثلاً رمز التجديد مرفوض) ← شاشة الدخول
          setOfflineUser(error ? storedUser() : null);
          setSession(null);
        }
      })
      .catch(() => {
        if (!alive) return;
        clearTimeout(cap);
        setAuthReady(true);
        setOfflineUser(storedUser());
        setSession(null);
      });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (s) {
        setOfflineUser(null);
        setGuestMode(false); // سجّل دخوله: انتهى وضع الزائر
      }
      setSession(s);
    });
    return () => {
      alive = false;
      clearTimeout(cap);
      data.subscription.unsubscribe();
    };
  }, [setGuestMode]);

  const signIn = useCallback((email, password) => supabase.auth.signInWithPassword({ email, password }), []);
  const signUp = useCallback((email, password) => supabase.auth.signUp({ email, password }), []);
  // يرسل رابط استعادة كلمة المرور إلى البريد (لا يكشف إن كان البريد مسجّلاً أم لا)
  const requestReset = useCallback(
    (email) => supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }),
    []
  );
  // التحقق برمز البريد داخل التطبيق. type: 'signup' (تأكيد الحساب) أو 'recovery' (كلمة مرور جديدة)
  const verifyCode = useCallback(async (email, token, type) => {
    const r = await supabase.auth.verifyOtp({ email, token, type });
    if (!r.error && type === 'recovery') setRecovery(true);
    return r;
  }, []);
  const resendSignup = useCallback((email) => supabase.auth.resend({ type: 'signup', email }), []);
  const updatePassword = useCallback(async (password) => {
    const r = await supabase.auth.updateUser({ password });
    if (!r.error) setRecovery(false);
    return r;
  }, []);
  // يمسح الدروس المحفوظة بالجهاز عند الخروج حتى لا تبقى لمن لم يعد مسجّلاً
  const clearContentCache = () => {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith('kalima:v2:') || k.startsWith('kalima:teacher:'))
        .forEach((k) => localStorage.removeItem(k));
    } catch {}
  };
  const cancelRecovery = useCallback(async () => {
    setRecovery(false);
    await supabase.auth.signOut();
    clearContentCache();
  }, []);
  const signOut = useCallback(async () => {
    setOfflineUser(null);
    await unregisterPush().catch(() => {});
    await cancelReminders().catch(() => {});
    await supabase.auth.signOut();
    clearContentCache();
  }, []);

  const user = (session && session.user) || offlineUser || null;

  // هل هذا الحساب معلم؟ (الصلاحية الفعلية يفرضها الخادم؛ هذا فقط لإظهار صفحة الإدارة)
  const uid = user && user.id;
  // نتيجة التحقق مرتبطة بمعرّف الحساب نفسه، حتى لا تتسرب صلاحية حساب سابق ولا نُخرج المعلم قبل اكتمال التحقق
  const [tinfo, setTinfo] = useState({ uid: null, value: false });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const again = () => setRetry((n) => n + 1);
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, []);
  useEffect(() => {
    if (!supabase || !uid) return;
    const key = 'kalima:teacher:' + uid;
    let cached = null;
    try {
      cached = localStorage.getItem(key); // '1' معلم، '0' طالب، null غير معروف
    } catch {}
    let alive = true;
    let timer = 0;
    // لا نعرف شيئاً عن الحساب: نفترض «طالب» دون تغيير نتيجة موجودة
    const assumeStudent = () => setTinfo((t) => (t.uid === uid ? t : { uid, value: false }));
    if (cached !== null) setTinfo({ uid, value: cached === '1' });
    else if (navigator.onLine === false) assumeStudent();
    else timer = setTimeout(assumeStudent, 2000); // نت ضعيف أو وهمي
    // التحقق في الخلفية
    supabase
      .from('teachers')
      .select('user_id')
      .eq('user_id', uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return;
        clearTimeout(timer);
        if (error) return assumeStudent();
        setTinfo({ uid, value: !!data });
        try {
          localStorage.setItem(key, data ? '1' : '0');
        } catch {}
      });
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [uid, retry]);
  const isTeacher = !!uid && tinfo.uid === uid && tinfo.value;
  const teacherReady = !uid || tinfo.uid === uid;
  const value = useMemo(
    () => ({
      configured: !!supabase,
      loading: session === undefined && !offlineUser,
      user,
      isTeacher,
      teacherReady,
      guest: guest && !user,
      enterGuest: () => setGuestMode(true),
      leaveGuest: () => setGuestMode(false),
      offline: authReady && !session && !!offlineUser,
      recovery,
      requestReset,
      verifyCode,
      resendSignup,
      updatePassword,
      cancelRecovery,
      signIn,
      signUp,
      signOut,
    }),
    [session, authReady, user, isTeacher, teacherReady, guest, offlineUser, recovery, requestReset, verifyCode, resendSignup, updatePassword, cancelRecovery, signIn, signUp, signOut, setGuestMode]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

// معاينة المعلم لتطبيق الطالب: يرى من بداخله حالة «زائر» أو «طالب مسجّل» لا معلماً، ولا يستطيع تعديل الحساب الحقيقي.
// kind = 'guest' | 'student' | 'all'. تسجيل الخروج يعني هنا الخروج من المعاينة.
export function PreviewAuth({ kind, onExit, children }) {
  const real = useContext(AuthContext);
  const value = useMemo(
    () => ({
      ...real,
      preview: kind,
      isTeacher: false,
      teacherReady: true,
      user: kind !== 'guest' ? { id: PREVIEW_OWNER, email: 'معاينة طالب' } : null,
      guest: kind === 'guest',
      offline: false,
      enterGuest() {},
      leaveGuest() {},
      signOut: async () => onExit(),
    }),
    [real, kind, onExit]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
