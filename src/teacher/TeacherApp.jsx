import { runBackClose } from '../lib/backClose.js';
import { isUpdateBlocked } from '../lib/update.js';
import { registerPush } from '../lib/notify.js';
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useRoute } from '../hooks/useRoute.js';
import { useAppearance } from '../hooks/useAppearance.js';
import { useEdgeBack } from '../hooks/useEdgeBack.js';
import { useBackButton } from '../hooks/useBackButton.js';
import { UiContext } from '../components/Hero.jsx';
import BottomNav from '../components/BottomNav.jsx';
import TeacherView from '../components/TeacherView.jsx';
import UploadLessonView from '../components/UploadLessonView.jsx';
import StatsView from '../components/StatsView.jsx';
import LessonEditor from '../components/LessonEditor.jsx';
import TeacherHome from './TeacherHome.jsx';
import UsersView from './UsersView.jsx';
import NotifyView from './NotifyView.jsx';
import ReportsView from './ReportsView.jsx';
import AssignmentsView from './AssignmentsView.jsx';
import StudentView from './StudentView.jsx';
import TeacherMore from './TeacherMore.jsx';
import './teacher.css';
import { usePullRefresh } from './usePullRefresh.js';

const ITEMS = [
  ['home', 'الرئيسية'],
  ['teach', 'الدروس'],
  ['users', 'طلابي'],
  ['stats', 'الإحصاءات'],
  ['me', 'المزيد'],
];

// لوحة المعلم (تُحمَّل بالطلب): شريط سفلي بخمس صفحات (الإشعارات تُفتح من الجرس في الرئيسية). تعيد استعمال شاشات الدروس والرفع والتعديل والإحصاءات الموجودة.
//   v = home · teach · users · notify · stats · me · upload · edit/<id> · stats/<id> (درس) · student/<id>
export default function TeacherApp() {
  const { S, patch } = useStore();
  const { toast } = useFx();
  const guardRef = useRef({ open: false, back: () => {} });
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const { v, go, back, nav } = useRoute({ guardRef, toastRef });
  const dark = useAppearance(S);
  // جهاز المعلم يُسجَّل لإشعارات البلاغات الجديدة، والضغط على الإشعار يفتح «بلاغات المحتوى»
  useEffect(() => {
    registerPush().catch(() => {});
  }, []);
  useEffect(() => {
    const open = (e) => e.detail === 'reports' && go('reports');
    window.addEventListener('kalima:open-target', open);
    return () => window.removeEventListener('kalima:open-target', open);
  });
  const [preset, setPreset] = useState(null); // رسالة جاهزة تنتقل من «المستخدمون» إلى «الإشعارات»

  const m = /^(edit|stats|student)\/(.+)$/.exec(v);
  const editId = m && m[1] === 'edit' ? m[2] : null;
  const statsId = m && m[1] === 'stats' ? m[2] : null;
  const studentId = m && m[1] === 'student' ? m[2] : null;

  // صفحات الطالب لا وجود لها هنا ← الرئيسية
  useEffect(() => {
    if (/^(words|set|ach)$|^(book|lesson)\//.test(v)) go('home');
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

  // السحب للتحديث: يعيد تركيب الشاشة الحالية فتجلب بياناتها من جديد (لا في شاشات الكتابة)
  const [tick, setTick] = useState(0);
  const { pull, ready } = usePullRefresh(!editId && v !== 'upload' && v !== 'notify', () => {
    seen.current = new Set([v]);
    setTick((t) => t + 1);
  });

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
    if (runBackClose()) return true; // نافذة مفتوحة تُغلق أولاً
    if (isUpdateBlocked()) return true;
    if (v === 'home') return false;
    ui.goBack();
    return true;
  };
  useEdgeBack(handleBack);
  useBackButton(handleBack, () => toastRef.current('اضغط رجوع مرة أخرى للإغلاق'));

  const selected =
    v === 'teach' || v === 'upload' || editId ? 'teach' : v === 'users' || studentId ? 'users' : v === 'notify' ? 'home' : v === 'stats' || statsId ? 'stats' : v === 'me' || v === 'reports' || v === 'assignments' ? 'me' : 'home';

  return (
    <UiContext.Provider value={ui}>
      {pull > 10 && <div className="ptr">{ready ? 'أفلت للتحديث' : 'اسحب للتحديث ↓'}</div>}
      <div id="app" key={tick}>
        <TeacherHome />
        {visited('teach') && <TeacherView />}
        {visited('users') && <UsersView onRemind={(p) => { setPreset(p); ui.go('notify'); }} />}
        {visited('notify') && <NotifyView preset={preset} onUsed={() => setPreset(null)} />}
        {(visited('stats') || statsId) && <StatsView lessonId={statsId} />}
        {visited('upload') && <UploadLessonView />}
        {visited('me') && <TeacherMore />}
        {visited('reports') && <ReportsView />}
        {visited('assignments') && <AssignmentsView />}
        {editId && <LessonEditor key={editId} id={editId} />}
        {studentId && <StudentView key={studentId} id={studentId} />}
      </div>
      <BottomNav items={ITEMS} selected={selected} onGo={(k) => ui.go(k)} />
    </UiContext.Provider>
  );
}
