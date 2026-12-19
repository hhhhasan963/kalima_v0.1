import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Splash from './components/Splash.jsx';
import Stepper from './components/Stepper.jsx';
import { SideNav, TabBar } from './components/Nav.jsx';
import Home from './pages/Home.jsx';
import Faculty from './pages/Faculty.jsx';
import Department from './pages/Department.jsx';
import StudentId from './pages/StudentId.jsx';
import Searching from './pages/Searching.jsx';
import Result from './pages/Result.jsx';
import NotFound from './pages/NotFound.jsx';
import Profile from './pages/Profile.jsx';
import Settings from './pages/Settings.jsx';
import Privacy from './pages/Privacy.jsx';
import Onboarding from './components/Onboarding.jsx';
import ClaimSheet from './components/ClaimSheet.jsx';
import LicenseSheet from './components/LicenseSheet.jsx';
import logo from './assets/logo.png';
import { FACULTIES, findDepartment, loadCatalog } from './data/faculties.js';
import { BoundNotice, SwitchPrompt } from './components/BoundSheets.jsx';
import UpdateGate from './components/UpdateGate.jsx';
import NoticeSheet from './components/NoticeSheet.jsx';
import CaptchaSheet from './components/CaptchaSheet.jsx';
import { APP_VERSION } from './version.js';
import { useAndroidBack } from './hooks/useAndroidBack.js';
import { useOnline } from './hooks/useOnline.js';
import { useToast } from './hooks/useToast.js';
import { BoundError, LimitError, OfflineError, claimStudent, fetchStudent, getBinding, lookupStudent, releaseDevice } from './lib/api.js';
import { clearCache, loadCache, saveCache } from './lib/cache.js';
import { handleBack } from './lib/backStack.js';
import { useSettings } from './lib/SettingsContext.jsx';
import { clearSelection, loadSelection, saveSelection } from './lib/storage.js';
import { useLock } from './lib/LockContext.jsx';
import { isFirstLaunch, markLaunched, markOnboarded, needsOnboarding } from './lib/firstRun.js';
import { decide, studentKey } from './lib/lock.js';

const SEARCH_MS = 3000; // مدة «جاري البحث» عند أول بحث

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// اختيار محفوظ + نسخة محفوظة من النتيجة؟ نبدأ من صفحة النتيجة مباشرة (تحت شاشة البداية)
function initial() {
  const saved = loadSelection();
  if (!saved) return { saved: null, data: null };
  const cache = loadCache(saved.studentId);
  return { saved, data: cache ? { student: cache.student, fetchedAt: cache.fetchedAt } : null };
}

const fmtWait = (s) => (s < 60 ? `${Math.max(1, s)} ثانية` : s < 3600 ? `${Math.ceil(s / 60)} دقيقة` : `${Math.ceil(s / 3600)} ساعة`);
const limitText = (e) => (e.status === 'blocked_version' ? 'يلزم تحديث التطبيق للمتابعة' : e.status === 'wait' ? `حاول بعد ${fmtWait(e.retryAfter)}` : 'تعذّر إكمال الطلب');

export default function App() {
  const { settings } = useSettings();
  const [init] = useState(initial);
  const saved = init.saved;

  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState('home'); // home | grades | profile | settings
  const [step, setStep] = useState(saved ? (init.data ? 'result' : 'searching') : 'faculty'); // faculty → department → id → searching → result
  const [faculty, setFaculty] = useState(saved?.faculty ?? null);
  const [department, setDepartment] = useState(saved?.department ?? '');
  const [studentId, setStudentId] = useState(saved?.studentId ?? '');
  const [registered, setRegistered] = useState(!!saved);
  const [data, setData] = useState(init.data); // { student|null, fetchedAt } أو { error:'offline' }
  const [refreshing, setRefreshing] = useState(false);
  const [toast, showToast] = useToast();
  const online = useOnline();
  const lock = useLock();
  const [pending, setPending] = useState(null); // نتيجة بانتظار تأكيد ربط الجهاز بالطالب
  const [licenseSheet, setLicenseSheet] = useState(null); // { reason }
  const [boundNotice, setBoundNotice] = useState(null); // الرقم المرتبط بالجهاز بعد محاولة بحث عن رقم آخر
  const [switchPrompt, setSwitchPrompt] = useState(null); // عرض الانتقال إلى الرقم المرتبط عند فتح التطبيق
  const [tick, setTick] = useState(0);
  const [notice, setNotice] = useState(null); // { title, message }
  const [captcha, setCaptcha] = useState(false);

  const student = data?.student ?? null;
  // الكليات والأقسام: طلب واحد عند الإقلاع، ويُعاد عند عودة الاتصال
  useEffect(() => {
    loadCatalog();
  }, [online]);
  // صفحتا «علاماتي» والملف الشخصي للطالب المسجَّل فقط
  const needsStudent = (t) => t === 'grades' || t === 'profile';
  const go = (t) => {
    if (needsStudent(t) && !student) {
      setTab('home');
      showToast('سجّل أولاً لتفتح هذه الصفحة');
    } else setTab(t);
  };
  useEffect(() => {
    if (!student && needsStudent(tab)) setTab('home');
  }, [student, tab]);
  // ---- الرجوع (السهم وزر الهاتف) يذهب إلى الرئيسية دائماً، ولا يعود إلى خطوات اختيار الطالب
  const goHome = () => {
    if (student) setTab('home');
    else restart();
  };
  // أول تشغيل: 3 ثوانٍ ثم شرح قصير؛ بعده ثانية واحدة فقط
  const [firstLaunch] = useState(isFirstLaunch);
  const [intro, setIntro] = useState(needsOnboarding); // يظهر بعد شاشة البداية
  const onSplashDone = useCallback(() => {
    markLaunched();
    setBooting(false);
  }, []);
  const closeIntro = useCallback(() => {
    markOnboarded();
    setIntro(false);
  }, []);

  // ---- بحث جديد: ننسى الاختيارات والنسخة المحفوظة ونبدأ من اختيار الكلية
  const restart = useCallback(() => {
    clearSelection();
    clearCache();
    setFaculty(null);
    setDepartment('');
    setStudentId('');
    setRegistered(false);
    setData(null);
    setStep('faculty');
    setTab('home');
  }, []);

  // إلغاء اختيار لم يكتمل (طالب غير مؤكَّد أو ممنوع): نرجع لخطوة الرقم الجامعي ونحتفظ بما كُتب
  const revertSelection = useCallback(() => {
    clearSelection();
    clearCache();
    setRegistered(false);
    setData(null);
    setStep('id');
  }, []);

  // ---- العودة إلى الرقم المرتبط بالجهاز على السيرفر (يُعاد البحث به تلقائياً)
  const restoreBound = async (b) => {
    const found = await findDepartment(b.departmentId);
    if (!found) {
      restart();
      showToast('تعذّر تحميل الكليات، حاول مرة أخرى');
      return;
    }
    setFaculty(found.faculty);
    setDepartment(found.department);
    setStudentId(b.universityId);
    saveSelection({ facultyId: found.faculty.id, departmentId: b.departmentId, studentId: b.universityId });
    setRegistered(true);
    setData(null);
    setStep('searching');
    setTab('home');
    setTick((t) => t + 1);
  };
  // بحث عن رقم والجهاز مرتبط بغيره: نخبر المستخدم ثم نعيده للرقم المرتبط
  const handleBound = async () => {
    try {
      const b = await getBinding();
      if (b) {
        setBoundNotice(b);
        return;
      }
    } catch {}
    revertSelection();
    setNotice({ title: 'تعذّر التحقق', message: 'تعذّر التحقق من ارتباط هذا الجهاز. حاول لاحقاً.' });
  };

  // عند فتح التطبيق دون طالب محفوظ: إن كان الجهاز مرتبطاً برقم نعرض الانتقال إليه
  const promptedBound = useRef(false);
  useEffect(() => {
    if (booting || intro || promptedBound.current || saved || !online) return;
    promptedBound.current = true;
    // عند الفشل (دون اتصال مثلاً) نسمح بإعادة المحاولة عند عودة الاتصال
    getBinding().then(
      (b) => b && setSwitchPrompt(b),
      () => {
        promptedBound.current = false;
      },
    );
  }, [booting, intro, saved, online]);

  // ---- أول بحث: ننتظر 3 ثوانٍ على الأقل. السيرفر يعطي الاسم فقط ثم يُربط الجهاز بعد التأكيد
  const lockRef = useRef(lock);
  lockRef.current = lock;
  const keyOf = () => studentKey(`${faculty.id}:${faculty.deptIds[department]}`, studentId);

  // ربط الجهاز على السيرفر وجلب العلامات وعرضها
  // سجل القفل المحلي لا يُكتب إلا بعد نجاح الربط على السيرفر
  const lockRec = useRef(null);
  const finishClaim = async (captchaToken) => {
    try {
      const r = await claimStudent(studentId, faculty.name, department, faculty.deptIds[department], captchaToken);
      if (!r) {
        setData({ student: null, fetchedAt: Date.now() });
        setStep('result');
        return;
      }
      if (lockRec.current) {
        await lockRef.current.claim(lockRec.current);
        lockRec.current = null;
      }
      const d = { student: r, fetchedAt: Date.now() };
      setData(d);
      saveCache({ studentId, student: r, fetchedAt: d.fetchedAt });
      setStep('result');
      setTab('grades');
    } catch (e) {
      if (e instanceof LimitError && e.status === 'captcha_required') {
        setCaptcha(true);
      } else if (e instanceof LimitError) {
        revertSelection();
        showToast(limitText(e));
      } else if (e instanceof BoundError) {
        await handleBound();
      } else {
        setData({ error: e instanceof OfflineError ? 'offline' : 'error' });
        setStep('result');
      }
    }
  };
  const onCaptchaToken = useRef(null);
  onCaptchaToken.current = (t) => {
    setCaptcha(false);
    finishClaim(t);
  };
  const captchaCb = useCallback((t) => onCaptchaToken.current(t), []);

  useEffect(() => {
    if (step !== 'searching') return undefined;
    let dead = false;
    (async () => {
      const [r] = await Promise.all([lookupStudent(studentId, faculty.deptIds[department]).catch((e) => e), sleep(SEARCH_MS)]);
      if (dead) return;
      if (r instanceof LimitError) {
        revertSelection();
        if (r.status === 'wait') setNotice({ title: 'محاولات كثيرة', message: `لقد جرّبت عدة أرقام. حاول مرة أخرى بعد ${fmtWait(r.retryAfter)}.` });
        else showToast(limitText(r));
        return;
      }
      if (r instanceof Error) {
        setData({ error: r instanceof OfflineError ? 'offline' : 'error' });
        setStep('result');
        return;
      }
      if (r.status === 'not_found') {
        setData({ student: null, fetchedAt: Date.now() }); // لا علامات: لا يُربط الجهاز
        setStep('result');
        return;
      }
      if (r.status === 'bound_other') {
        await handleBound();
        return;
      }
      const ls = await lockRef.current.whenReady();
      if (dead) return;
      const key = keyOf();
      const verdict = decide(ls.lock, key, ls.plan.limit);
      if (verdict === 'allowed') {
        await finishClaim();
      } else if (verdict === 'new' && r.bound) {
        // الجهاز مرتبط بهذا الطالب أصلاً على السيرفر (مثلاً بعد مسح بيانات التطبيق)
        lockRec.current = { k: key, id: studentId, f: faculty.id };
        await finishClaim();
      } else if (verdict === 'new') {
        setPending({ key, preview: { id: studentId, name: r.name, faculty: faculty.name, department } }); // نافذة تأكيد الربط
      } else {
        revertSelection();
        setLicenseSheet({ reason: ls.plan.plan === 'expired' ? 'expired' : 'limit' });
      }
    })();
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, tick]);

  const confirmClaim = async () => {
    const p = pending;
    if (!p) return;
    setPending(null);
    lockRec.current = { k: p.key, id: studentId, f: faculty.id };
    await finishClaim();
  };
  const cancelClaim = () => {
    lockRec.current = null;
    setPending(null);
    restart();
  };

  // عند الإقلاع: مستخدم قديم لديه طالب محفوظ ولم يُربط بعد → نربطه تلقائياً؛ وإن كان ممنوعاً (انتهى اشتراكه) نعيده للبداية مع نافذة الاشتراك
  const lockChecked = useRef(false);
  useEffect(() => {
    if (!lock.ready || lockChecked.current) return;
    lockChecked.current = true;
    if (!saved) return;
    const key = studentKey(`${saved.faculty.id}:${saved.faculty.deptIds[saved.department]}`, saved.studentId);
    const v = decide(lock.lock, key, lock.plan.limit);
    if (v === 'new') lock.claim({ k: key, id: saved.studentId, f: saved.faculty.id });
    else if (v === 'blocked') {
      restart();
      setLicenseSheet({ reason: lock.plan.plan === 'expired' ? 'expired' : 'limit' });
    }
  }, [lock, saved, restart]);

  // ---- تحديث النتيجة (زر التحديث، السحب للأسفل، أو تلقائياً عند الفتح)
  const sel = useRef({});
  sel.current = { faculty, department, studentId };
  const busy = useRef(false);
  const refresh = useCallback(
    async ({ silent = false } = {}) => {
      const s = sel.current;
      if (busy.current || !s.faculty || !s.studentId) return;
      busy.current = true;
      setRefreshing(true);
      try {
        const r = await fetchStudent(s.studentId, s.faculty.name, s.department, s.faculty.deptIds[s.department]);
        const d = { student: r, fetchedAt: Date.now() };
        setData(d);
        if (r) saveCache({ studentId: s.studentId, student: r, fetchedAt: d.fetchedAt });
        else clearCache();
        if (!silent) showToast('تم التحديث');
      } catch (e) {
        if (e instanceof BoundError) {
          restart();
          showToast('هذا الجهاز لم يعد مرتبطاً بالطالب');
        } else if (e instanceof LimitError) showToast(limitText(e));
        else showToast(e instanceof OfflineError ? 'لا يوجد اتصال — يعرض آخر نسخة محفوظة' : 'تعذّر التحديث');
      } finally {
        busy.current = false;
        setRefreshing(false);
      }
    },
    [showToast]
  );

  // تحديث تلقائي مرة واحدة بعد شاشة البداية (إن كان مفعّلاً وكان الإنترنت متوفراً)
  const started = useRef(false);
  useEffect(() => {
    if (booting || started.current) return;
    started.current = true;
    if (saved && init.data && settings.autoRefresh && navigator.onLine !== false) refresh({ silent: true });
  }, [booting, saved, init.data, settings.autoRefresh, refresh]);

  // كل صفحة أو تبويب جديد يبدأ من الأعلى (فيعود الهيرو كبيراً)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, step]);

  // ---- زر رجوع أندرويد: يتجاهل أثناء شاشة البداية، يغلق النوافذ أولاً، ثم يعود للعلامات، ثم يرجع خطوة
  const state = useRef({});
  state.current = { booting, step, tab, goHome, setTab, student };
  useAndroidBack(
    () => {
      const s = state.current;
      if (s.booting) return true;
      if (handleBack()) return true;
      if (s.tab === 'privacy') {
        s.setTab('settings');
        return true;
      }
      if (s.tab === 'home' && (s.step === 'faculty' || (s.step === 'result' && s.student))) return false;
      s.goHome();
      return true;
    },
    () => showToast('اضغط مرة أخرى للخروج')
  );

  const homeOn = tab === 'home';
  const selection = registered && faculty && studentId ? { faculty, department, studentId } : null;

  return (
    <>
      <div className="shell">
        <aside className="brand">
          <img src={logo} alt="" draggable="false" />
          <h1>علاماتي لايت</h1>
          <SideNav tab={tab === 'privacy' ? 'settings' : tab} onTab={go} />
          {(tab === 'home' || tab === 'grades') && <Stepper step={step} faculty={faculty} department={department} studentId={studentId} />}
          <small className="brand-ver">الإصدار <bdi dir="ltr">{APP_VERSION}</bdi></small>
        </aside>

        <div className="content">
          <div className="pane" hidden={tab !== 'home'}>
            {step === 'faculty' && (
              <Faculty
                active={homeOn}
                onPick={(name) => {
                  setFaculty(FACULTIES.find((f) => f.name === name));
                  setStep('department');
                }}
              />
            )}
            {step === 'department' && (
              <Department
                active={homeOn}
                faculty={faculty}
                onBack={goHome}
                onPick={(d) => {
                  setDepartment(d);
                  setStep('id');
                }}
              />
            )}
            {step === 'id' && (
              <StudentId
                active={homeOn}
                faculty={faculty}
                department={department}
                initial={studentId}
                onBack={goHome}
                onSubmit={(id) => {
                  setStudentId(id);
                  saveSelection({ facultyId: faculty.id, departmentId: faculty.deptIds[department], studentId: id });
                  setRegistered(true);
                  setData(null);
                  setStep('searching');
                }}
              />
            )}
            {step === 'searching' && <Searching onBack={goHome} active={homeOn} faculty={faculty} department={department} />}
            {step === 'result' &&
              (student ? (
                <Home student={student} active={homeOn} onOpenGrades={() => go('grades')} />
              ) : (
                <NotFound
                  active={homeOn}
                  kind={data?.error}
                  faculty={faculty}
                  department={department}
                  studentId={studentId}
                  onBack={goHome}
                  onEditId={() => setStep('id')}
                  onRetry={() => setStep('searching')}
                  onRestart={restart}
                />
              ))}
          </div>

          <div className="pane" hidden={tab !== 'grades'}>
            {step === 'result' && student && (
              <Result
                key={student.id}
                student={student}
                fetchedAt={data.fetchedAt}
                refreshing={refreshing}
                online={online}
                active={tab === 'grades' && !booting}
                onRefresh={() => refresh()}
                onBack={goHome}
                onNewSearch={restart}
                onToast={showToast}
              />
            )}
          </div>

          <div className="pane" hidden={tab !== 'profile'}>
            <Profile
              onBack={goHome}
              active={tab === 'profile'}
              selection={selection}
              student={student}
              fetchedAt={data?.fetchedAt}
              onOpenGrades={() => go('grades')}
              onSignOut={() => {
                restart();
                showToast('تم تغيير الطالب');
              }}
              onToast={showToast}
            />
          </div>

          <div className="pane" hidden={tab !== 'settings'}>
            <Settings
              onDeleteAccount={async () => {
                try {
                  await releaseDevice();
                } catch {
                  showToast('تعذّر فك الربط، تأكد من الاتصال');
                  return;
                }
                await lock.reset();
                restart();
                showToast('تم حذف الحساب');
              }}
              onBack={goHome}
              active={tab === 'settings'}
              onOpenLicense={() => setLicenseSheet({ reason: 'settings' })}
              onOpenPrivacy={() => setTab('privacy')}
              onShowIntro={() => setIntro(true)}
              onToast={showToast}
              fetchedAt={data?.fetchedAt}
              hasSaved={registered}
              onClearData={() => {
                restart();
                showToast('تم مسح البيانات المحفوظة');
              }}
            />
          </div>

          <div className="pane" hidden={tab !== 'privacy'}>
            <Privacy active={tab === 'privacy'} onBack={() => setTab('settings')} />
          </div>
        </div>
      </div>

      <ClaimSheet open={!!pending} student={pending?.preview} limit={lock.plan.limit} count={lock.lock.students.length} onConfirm={confirmClaim} onCancel={cancelClaim} />
      <UpdateGate ready={!booting} />
      <NoticeSheet open={!!notice} title={notice?.title} message={notice?.message} onClose={() => setNotice(null)} />
      <CaptchaSheet
        open={captcha}
        onToken={captchaCb}
        onClose={() => {
          lockRec.current = null;
          setCaptcha(false);
          restart();
        }}
      />
      <SwitchPrompt
        open={!!switchPrompt}
        binding={switchPrompt}
        onSwitch={() => {
          const b = switchPrompt;
          setSwitchPrompt(null);
          restoreBound(b);
        }}
        onClose={() => setSwitchPrompt(null)}
      />
      <BoundNotice
        open={!!boundNotice}
        binding={boundNotice}
        onContinue={() => {
          const b = boundNotice;
          setBoundNotice(null);
          restoreBound(b);
        }}
      />
      <LicenseSheet open={!!licenseSheet} reason={licenseSheet?.reason} onClose={() => setLicenseSheet(null)} onToast={showToast} />
      <TabBar tab={tab === 'privacy' ? 'settings' : tab} onTab={go} />
      <Onboarding open={intro && !booting} onDone={closeIntro} />
      {booting && <Splash onDone={onSplashDone} duration={firstLaunch ? 2000 : 1000} />}
      {toast && createPortal(<div className="toast" role="status">{toast}</div>, document.body)}
    </>
  );
}
