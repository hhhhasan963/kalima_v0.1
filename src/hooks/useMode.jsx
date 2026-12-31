import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './useAuth.jsx';
import { clearPreviewData, PREVIEW_OWNER } from '../lib/sandbox.js';

// وضع التطبيق للمعلم: 'teacher' (لوحة المعلم، الافتراضي بعد تسجيل الدخول) أو معاينة تطبيق الطالب: 'guest' (بدون تسجيل) · 'student' (مسجّل) · 'all' (طالب مسجّل يرى كل الدروس حتى المخفية والمقفلة).
// يُحفظ على الجهاز فيبقى كما هو بعد إغلاق التطبيق. لغير المعلم لا أثر له.
const KEY = 'kalima:mode';
const MODES = ['teacher', 'guest', 'student', 'all'];
const ModeContext = createContext(null);

const readMode = () => {
  try {
    const m = localStorage.getItem(KEY);
    return MODES.includes(m) ? m : 'teacher';
  } catch {
    return 'teacher';
  }
};

export function ModeProvider({ children }) {
  const { user, isTeacher } = useAuth();
  const [mode, setModeState] = useState(readMode);

  const setMode = useCallback((m) => {
    setModeState(m);
    try {
      if (m === 'teacher') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, m);
    } catch {}
  }, []);

  // بعد تسجيل الخروج نعود للوضع الافتراضي، فيدخل المعلم التالي لوحة المعلم مباشرة
  useEffect(() => {
    if (!user) {
      clearPreviewData();
      setMode('teacher');
    }
  }, [user, setMode]);

  const value = useMemo(() => {
    const preview = isTeacher && mode !== 'teacher' ? mode : null;
    return {
      teacherMode: isTeacher && !preview,
      preview, // null | 'guest' | 'student' | 'all'
      startPreview: (kind) => {
        clearPreviewData(); // كل معاينة تبدأ من الصفر
        try {
          // بمظهر المعلم نفسه، ويمكن تغييره داخل المعاينة
          const theme = localStorage.getItem('kalima:theme');
          if (theme === 'dark' || theme === 'light') localStorage.setItem('u1s:' + PREVIEW_OWNER, JSON.stringify({ theme }));
        } catch {}
        setMode(kind);
      },
      exitPreview: () => {
        clearPreviewData();
        setMode('teacher');
      },
    };
  }, [isTeacher, mode, setMode]);

  return <ModeContext.Provider value={value}>{children}</ModeContext.Provider>;
}

export const useMode = () => useContext(ModeContext);
