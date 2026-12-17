import { useEffect, useRef } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useRoute } from '../hooks/useRoute.js';
import { useAppearance } from '../hooks/useAppearance.js';
import { useEdgeBack } from '../hooks/useEdgeBack.js';
import { listenBack } from '../lib/native.js';
import { UiContext } from '../components/Hero.jsx';
import BottomNav from '../components/BottomNav.jsx';
import TeacherView from '../components/TeacherView.jsx';
import UploadLessonView from '../components/UploadLessonView.jsx';
import StatsView from '../components/StatsView.jsx';
import LessonEditor from '../components/LessonEditor.jsx';
import TeacherHome from './TeacherHome.jsx';
import UsersView from './UsersView.jsx';
import StudentView from './StudentView.jsx';
import TeacherMore from './TeacherMore.jsx';
import './teacher.css';

const ITEMS = [
  ['home', 'الرئيسية'],
  ['teach', 'الدروس'],
  ['users', 'المستخدمون'],
  ['stats', 'الإحصاءات'],
  ['me', 'المزيد'],
];

// لوحة المعلم (تُحمَّل بالطلب): شريط سفلي بخمس صفحات. تعيد استعمال شاشات الدروس والرفع والتعديل والإحصاءات الموجودة.
//   v = home · teach · users · stats · me · upload · edit/<id> · stats/<id> (درس) · student/<id>
export default function TeacherApp() {
  const { S, patch } = useStore();
  const { toast } = useFx();
  const guardRef = useRef({ open: false, back: () => {} });
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const { v, go, back, nav } = useRoute({ guardRef, toastRef });
  const dark = useAppearance(S);

  const m = /^(edit|stats|student)\/(.+)$/.exec(v);
  const editId = m && m[1] === 'edit' ? m[2] : null;
  const statsId = m && m[1] === 'stats' ? m[2] : null;
  const studentId = m && m[1] === 'student' ? m[2] : null;

  // صفحات الطالب لا وجود لها هنا ← الرئيسية
  useEffect(() => {
    if (/^(words|ach)$|^(book|lesson)\//.test(v)) go('home');
  }, [v]);

  // هوية اللوحة (ألوان داكنة) ومفتاح التنسيق لإظهار الصفحة الحالية
  useEffect(() => {
    document.body.classList.add('tm', 'home');
    return () => document.body.classList.remove('tm');
  }, []);
  useEffect(() => {
    document.body.dataset.v = editId ? 'edit' : statsId ? 'stats' : studentId ? 'student' : v === 'home' ? 'thome' : v;
  }, [v, editId, statsId, studentId]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [v, nav]);

  // الصفحات الثقيلة تُحمَّل عند أول زيارة وتبقى (فلا تُعاد عند التنقل بين التبويبات)
  const seen = useRef(new Set());
  seen.current.add(v);
  const visited = (k) => seen.current.has(k) || v === k;

  // حماية الخروج من المحرّر إن كان فيه تعديل غير محفوظ
  const leaveGuard = useRef(null);
  const canLeave = () => !leaveGuard.current || leaveGuard.current();
  const ui = {
    goBack: () => {
      if (canLeave()) back();
    },
    go: (t, o) => {
      if (canLeave()) go(t, o);
    },
    leaveGuard,
    dark,
    toggleTheme: () => patch({ theme: dark ? 'light' : 'dark' }),
    v,
    nav,
  };

  const handleBack = () => {
    if (v === 'home') return false;
    ui.goBack();
    return true;
  };
  useEdgeBack(handleBack);
  const backRef = useRef(handleBack);
  backRef.current = handleBack;
  // listenBack دالة async: لا يجوز إرجاع الـPromise من useEffect (React يعامله كدالة تنظيف فينهار التطبيق)
  useEffect(() => {
    let off = () => {};
    let dead = false;
    listenBack(
      () => backRef.current(),
      () => toastRef.current('اضغط رجوع مرة أخرى للإغلاق')
    ).then((f) => (dead ? f() : (off = f)));
    return () => {
      dead = true;
      off();
    };
  }, []);

  const selected =
    v === 'teach' || v === 'upload' || editId ? 'teach' : v === 'users' || studentId ? 'users' : v === 'stats' || statsId ? 'stats' : v === 'me' ? 'me' : 'home';

  return (
    <UiContext.Provider value={ui}>
      <div id="app">
        <TeacherHome />
        {visited('teach') && <TeacherView />}
        {visited('users') && <UsersView />}
        {(visited('stats') || statsId) && <StatsView lessonId={statsId} />}
        {visited('upload') && <UploadLessonView />}
        {visited('me') && <TeacherMore />}
        {editId && <LessonEditor key={editId} id={editId} />}
        {studentId && <StudentView key={studentId} id={studentId} />}
      </div>
      <BottomNav items={ITEMS} selected={selected} onGo={(k) => ui.go(k)} />
    </UiContext.Provider>
  );
}
