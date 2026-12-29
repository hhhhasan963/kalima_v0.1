import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { deviceId, readJSON, writeJSON } from '../lib/storage.js';
import { PREVIEW_OWNER } from '../lib/sandbox.js';
import {
  DEVICE_ONLY,
  PREFS,
  adoptGuest,
  fetchProgress,
  mergeProgress,
  rollStreak,
  sanitizeRemote,
  saveProgress,
  trackXp,
} from '../lib/progressApi.js';

// مفاتيح تقدّم الزائر (بلا حساب). عند أول تسجيل دخول يُنقل هذا التقدّم إلى الحساب مرة واحدة.
const GUEST_S = 'u1s';
const GUEST_W = 'u1w';
// معاينة المعلم (sandbox): مفاتيح منفصلة ولا مزامنة مع الخادم
const keysFor = (uid, sandbox = false) =>
  sandbox
    ? { S: 'u1s:' + PREVIEW_OWNER, W: 'u1w:' + PREVIEW_OWNER, D: null }
    : uid
      ? { S: 'u1s:' + uid, W: 'u1w:' + uid, D: 'u1d:' + uid }
      : { S: GUEST_S, W: GUEST_W, D: null };

const DEFAULTS = { xp: 0, st: 0, d: '', mute: false };
const PUSH_DELAY = 2500; // نجمّع التغييرات ونرسلها دفعة واحدة (يوفر حدود الكتابة المجانية)

function loadLocal(uid, sandbox) {
  const k = keysFor(uid, sandbox);
  let S = { ...DEFAULTS, ...readJSON(k.S, {}) };
  let saved = readJSON(k.W, []);
  if (!Array.isArray(saved)) saved = [];
  let dirty = uid ? localStorage.getItem(k.D) === '1' : false;

  // نقل تقدّم الزائر إلى هذا الحساب (مرة واحدة)
  if (uid) {
    const gS = readJSON(GUEST_S, null);
    const gW = readJSON(GUEST_W, null);
    if (gS || gW) {
      const m = adoptGuest({ S, saved }, gS, gW);
      S = m.S;
      saved = m.saved;
      dirty = true;
      writeJSON(k.S, S);
      writeJSON(k.W, saved);
      try {
        localStorage.setItem(k.D, '1');
        localStorage.removeItem(GUEST_S);
        localStorage.removeItem(GUEST_W);
      } catch {}
    }
  }

  const rolled = rollStreak(S);
  if (rolled !== S) {
    S = rolled;
    if (uid) dirty = true;
  }
  return { S, saved, dirty };
}

const StoreContext = createContext(null);

// userId = null  → وضع محلي فقط (بدون حساب)
// userId = "..." → التقدم يُحفظ محلياً ويُزامَن مع Supabase
// sandbox       → معاينة المعلم: محلي ومؤقت بمفاتيح خاصة (userId يجب أن يكون null)
export function StoreProvider({ userId = null, sandbox = false, children }) {
  const cloud = !!(userId && supabase);
  const k = keysFor(userId, sandbox);

  const [init] = useState(() => loadLocal(userId, sandbox));
  const [S, setS] = useState(init.S);
  const [saved, setSaved] = useState(init.saved);
  const [sync, setSync] = useState(cloud ? 'loading' : 'off');

  const latest = useRef({ S, saved });
  latest.current = { S, saved };
  const dirty = useRef(init.dirty);
  const seq = useRef(0);
  const pulled = useRef(false);
  const pushing = useRef(false);
  const timer = useRef(0);
  const pushRef = useRef(null);

  useEffect(() => writeJSON(k.S, S), [S]);
  useEffect(() => writeJSON(k.W, saved), [saved]);

  const schedule = useCallback((delay = PUSH_DELAY) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => pushRef.current && pushRef.current(), delay);
  }, []);

  const mark = useCallback(() => {
    if (!cloud) return;
    dirty.current = true;
    seq.current++;
    try {
      localStorage.setItem(k.D, '1');
    } catch {}
    schedule();
  }, [cloud, schedule]);

  // جلب تقدم الخادم ودمجه
  const pull = useCallback(async () => {
    try {
      const row = await fetchProgress(userId);
      if (row) {
        const remote = sanitizeRemote(row);
        let next = dirty.current ? mergeProgress(latest.current, remote) : remote;
        const rolled = rollStreak(next.S);
        if (rolled !== next.S) {
          next = { ...next, S: rolled };
          dirty.current = true;
          try {
            localStorage.setItem(k.D, '1');
          } catch {}
        }
        // إعدادات الجهاز تبقى كما هي
        DEVICE_ONLY.forEach((key) => {
          if (latest.current.S[key] !== undefined) next.S[key] = latest.current.S[key];
        });
        latest.current = next;
        setS(next.S);
        setSaved(next.saved);
      } else if (!dirty.current) {
        // حساب جديد وبلا بيانات محلية: لا شيء يُرفع الآن
      }
      pulled.current = true;
      return true;
    } catch {
      setSync(navigator.onLine ? 'error' : 'offline');
      return false;
    }
  }, [userId]);

  const push = useCallback(async () => {
    if (!cloud || pushing.current) return;
    if (pulled.current && !dirty.current) return;
    pushing.current = true;
    try {
      if (!pulled.current) {
        const ok = await pull();
        if (!ok) {
          schedule(30000);
          return;
        }
      }
      if (!dirty.current) {
        setSync('synced');
        return;
      }
      setSync('saving');
      // ندمج ما في الخادم قبل الرفع حتى لا نكتب فوق تقدّم جهاز آخر
      const row = await fetchProgress(userId);
      if (row) {
        const next = mergeProgress(latest.current, sanitizeRemote(row));
        DEVICE_ONLY.forEach((key) => {
          if (latest.current.S[key] !== undefined) next.S = { ...next.S, [key]: latest.current.S[key] };
        });
        latest.current = next;
        setS(next.S);
        setSaved(next.saved);
      }
      const startSeq = seq.current;
      await saveProgress(userId, latest.current.S, latest.current.saved);
      if (seq.current === startSeq) {
        dirty.current = false;
        try {
          localStorage.removeItem(k.D);
        } catch {}
      } else {
        schedule(300); // تغيّر شيء أثناء الحفظ
      }
      setSync('synced');
    } catch {
      setSync(navigator.onLine ? 'error' : 'offline');
      schedule(30000);
    } finally {
      pushing.current = false;
    }
  }, [cloud, userId, pull, schedule]);
  pushRef.current = push;

  // عند الدخول: اسحب ثم ارفع ما تغيّر. وارفع فوراً عند مغادرة التطبيق أو عودة الاتصال.
  useEffect(() => {
    if (!cloud) return;
    push();
    const flushNow = () => {
      clearTimeout(timer.current);
      pushRef.current && pushRef.current();
    };
    const onVis = () => document.visibilityState === 'hidden' && flushNow();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('online', flushNow);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('online', flushNow);
      clearTimeout(timer.current);
    };
  }, [cloud]);

  const patch = useCallback(
    (p) => {
      setS((s) => {
        let change = typeof p === 'function' ? p(s) : p;
        if (change.xp !== undefined) change = trackXp(s, change, deviceId());
        const pref = Object.keys(change).some((key) => PREFS.includes(key));
        return { ...s, ...change, ...(pref ? { pa: Date.now() } : {}) };
      });
      if (typeof p === 'function' || Object.keys(p).some((key) => !DEVICE_ONLY.includes(key))) mark();
    },
    [mark]
  );
  const addWord = useCallback(
    (w) => {
      setSaved((a) => (a.includes(w) ? a : [...a, w]));
      setS((s) => ({ ...s, wa: { ...(s.wa || {}), [w]: Date.now() } }));
      mark();
    },
    [mark]
  );
  const removeWord = useCallback(
    (w) => {
      setSaved((a) => a.filter((x) => x !== w));
      setS((s) => {
        // الكلمة المحذوفة لا تعطي نقاطاً إذا حُفظت من جديد
        const wx = { ...(s.wx || {}), [w]: 1 };
        const wd = { ...(s.wd || {}), [w]: Date.now() };
        const wm = { ...(s.wm || {}) };
        delete wm[w];
        if (!s.bx) return { ...s, wx, wd, wm };
        const bx = { ...s.bx };
        delete bx[w];
        return { ...s, bx, wx, wd, wm };
      });
      mark();
    },
    [mark]
  );
  const clearWords = useCallback(() => {
    setSaved([]);
    setS((s) => ({ ...s, bx: {}, wm: {}, wd: { ...(s.wd || {}), ...Object.fromEntries(latest.current.saved.map((w) => [w, Date.now()])) }, wx: { ...(s.wx || {}), ...Object.fromEntries(latest.current.saved.map((w) => [w, 1])) } }));
    mark();
  }, [mark]);
  const resetAll = useCallback(() => {
    setS((s) => ({ xp: 0, st: 0, d: '', days: [], rs: Date.now(), g: s.g, rm: s.rm, rh: s.rh, mute: s.mute, slow: s.slow, ob: s.ob }));
    setSaved([]);
    mark();
  }, [mark]);

  // رفع فوري (قبل تسجيل الخروج)
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (pushRef.current) await pushRef.current();
  }, []);

  // الكلمات المستحقة للمراجعة (التكرار المتباعد)
  const dueList = useMemo(() => {
    const now = Date.now();
    return saved.filter((w) => {
      const b = (S.bx || {})[w];
      return !b || b.d <= now;
    });
  }, [saved, S.bx]);

  const value = { S, patch, saved, addWord, removeWord, clearWords, resetAll, dueList, sync, cloud, flush };
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
