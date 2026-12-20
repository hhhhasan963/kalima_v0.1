import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from './useAuth.jsx';
import { migrateGuest, recordAttempt, statsOf, syncQuiz } from '../lib/quizStats.js';
import { PREVIEW_OWNER } from '../lib/sandbox.js';

// إحصاء أسئلة درس لهذا المستخدم (أو الزائر). يقرأ محلياً فوراً، ويزامن مع الخادم في الخلفية للمسجّلين.
export function useQuizStats(lessonId) {
  const { user, preview } = useAuth();
  const owner = preview ? PREVIEW_OWNER : (user && user.id) || 'guest'; // معاينة المعلم: محلي ومؤقت
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const run = () =>
      syncQuiz(supabase, owner, lessonId).then((changed) => {
        if (alive && changed) setTick((t) => t + 1);
      });
    migrateGuest(owner);
    run();
    window.addEventListener('online', run);
    return () => {
      alive = false;
      window.removeEventListener('online', run);
    };
  }, [owner, lessonId]);

  return useMemo(
    () => ({
      owner,
      stats: () => statsOf(owner, lessonId),
      // يحفظ المحاولة محلياً ثم يحاول رفعها (إن كان مسجّلاً وهناك اتصال)
      record: (attempt) => {
        recordAttempt(owner, attempt);
        syncQuiz(supabase, owner, null);
      },
    }),
    [owner, lessonId, tick]
  );
}
