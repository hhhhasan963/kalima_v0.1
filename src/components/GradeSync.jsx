import { useEffect } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { call } from '../lib/teacherApi.js';
import { setGradeState } from '../lib/myGrade.js';

// صف الطالب المسجّل يقرره الخادم: أول اختيار له، وبعده بموافقة المعلم
export default function GradeSync() {
  const { S, patch } = useStore();
  const { user, guest, preview } = useAuth();
  const active = !!user && !guest && !preview;
  useEffect(() => {
    if (!active) return setGradeState(null);
    const run = () =>
      call('my_grade', { p_current: S.grade || null })
        .then((r) => {
          setGradeState(r);
          if (r?.grade && r.grade !== S.grade) patch({ grade: r.grade });
          // قد يكون الخادم نقل الطالب إلى المعلم الأساسي بعد تغيّر الصف
          else if (r) window.dispatchEvent(new Event('kalima:grade-synced'));
        })
        .catch(() => {});
    run();
    const onShow = () => document.visibilityState === 'visible' && run();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [active, user?.id, S.grade]);
  return null;
}
