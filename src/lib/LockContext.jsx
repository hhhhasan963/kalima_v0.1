import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadDeviceCode, readStores, writeStores } from './deviceLock.js';
import { PUBLIC_JWK, IS_DEMO_KEY } from './licensePublic.js';
import { verifyLicense, dayNumber } from './license.js';
import { FREE_LIMIT, addStudent, decide, emptyLock, mergeLocks, planFor } from './lock.js';

const Ctx = createContext(null);

// يحمّل القفل عند الإقلاع، ويعرض: الخطة، الطلاب المربوطين، رمز الجهاز، وأوامر decide/claim/activate
export function LockProvider({ children }) {
  const [state, setState] = useState({ ready: false, lock: emptyLock(), plan: { plan: 'free', limit: FREE_LIMIT }, deviceCode: '', source: 'web', bsAvailable: false, bsWritten: false });
  const ref = useRef(state);
  ref.current = state;
  const gate = useRef(null);
  if (!gate.current) {
    let resolve;
    const promise = new Promise((r) => (resolve = r));
    gate.current = { promise, resolve };
  }

  const commit = useCallback(async (lock, extra = {}) => {
    const s = ref.current;
    const plan = await planFor(lock, { publicJwk: PUBLIC_JWK, deviceCode: s.deviceCode || extra.deviceCode });
    // نسجّل أكبر يوم شوهد (للكشف عن إرجاع الساعة)
    const withSeen = lock.seen >= plan.today ? lock : { ...lock, seen: plan.today };
    const bsAvail = extra.bsAvailable ?? s.bsAvailable;
    const written = await writeStores(withSeen, { bsAvailable: bsAvail });
    const next = { ...s, ...extra, ready: true, lock: withSeen, plan, bsAvailable: bsAvail, bsWritten: written };
    ref.current = next;
    setState(next);
    gate.current.resolve();
    return next;
  }, []);

  useEffect(() => {
    let dead = false;
    (async () => {
      const [{ code, source }, stores] = await Promise.all([loadDeviceCode(), readStores()]);
      if (dead) return;
      const merged = mergeLocks(stores.local, stores.bs ?? null);
      await commit(merged, { deviceCode: code, source, bsAvailable: stores.bsAvailable });
    })();
    return () => {
      dead = true;
    };
  }, [commit]);

  const api = useMemo(
    () => ({
      ...state,
      isDemoKey: IS_DEMO_KEY,
      // ينتظر اكتمال التحميل ثم يرجع الحالة الحالية
      whenReady: async () => {
        await gate.current.promise;
        return ref.current;
      },
      // قرار البحث عن طالب: allowed | new | blocked
      decide: (key) => decide(ref.current.lock, key, ref.current.plan.limit),
      // ربط طالب بالجهاز (بعد تأكيد المستخدم)
      claim: (meta) => commit(addStudent(ref.current.lock, meta)),
      // للتجربة (حذف الحساب): يفك ارتباط الطلاب ويُبقي الاشتراك
      reset: () => commit({ ...ref.current.lock, students: [] }),
      // تفعيل رمز ترخيص. يرجع { ok } أو { ok:false, reason }
      activate: async (token) => {
        const s = ref.current;
        const v = await verifyLicense(token, { publicJwk: PUBLIC_JWK, deviceCode: s.deviceCode, today: Math.max(dayNumber(), s.lock.seen) });
        if (!v.ok) return { ok: false, reason: v.reason };
        await commit({ ...s.lock, license: v.license.token });
        return { ok: true, license: v.license };
      },
      // لأغراض الاختبار والدعم: يعيد قراءة السجل
      refresh: () => commit(ref.current.lock),
    }),
    [state, commit]
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export const useLock = () => useContext(Ctx);
