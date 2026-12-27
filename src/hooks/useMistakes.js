import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from './useAuth.jsx';
import { useLessons } from './useLessons.jsx';
import { allStats, syncAllQuiz } from '../lib/quizStats.js';
import { PREVIEW_OWNER } from '../lib/sandbox.js';
import { MIN_WEAK, weakList } from '../lib/mistakes.js';

export const ownerOf = (user, preview) => (preview ? PREVIEW_OWNER : (user && user.id) || 'guest');

const synced = new Set(); // مزامنة كل الإحصاءات مرة واحدة لكل جلسة وحساب

// عدد الأسئلة الضعيفة عند الطالب (من كل دروسه)، ويجلب إحصاءه من الخادم مرة لتشمل ما درسه على جهاز آخر
export function useMistakes() {
  const { user, preview } = useAuth();
  const { lessons } = useLessons();
  const owner = ownerOf(user, preview);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!user || preview || synced.has(owner)) return;
    synced.add(owner);
    syncAllQuiz(supabase, owner)
      .then((changed) => changed && setTick((t) => t + 1))
      .catch(() => synced.delete(owner));
  }, [owner]);

  const count = weakList(allStats(owner), lessons).length; // قراءة محلية رخيصة، تُحدَّث مع كل رسم للرئيسية
  return { owner, count, enough: count >= MIN_WEAK };
}
