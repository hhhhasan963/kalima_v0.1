import GradeSync from './components/GradeSync.jsx';
import { runBackClose } from './lib/backClose.js';
import { missingMeanings } from './lib/wordMeanings.js';
import { buildMistakes } from './lib/mistakes.js';
import { startAssignments, stopAssignments } from './lib/assignments.js';
import { allStats } from './lib/quizStats.js';
import { ownerOf } from './hooks/useMistakes.js';
import { newAchievements } from './lib/achievements.js';
import { isUpdateBlocked } from './lib/update.js';
import { closeReport, isReportOpen } from './lib/reportSheet.js';
import ReportSheet from './components/ReportSheet.jsx';
import InboxView from './components/InboxView.jsx';
import NotifSettingsView from './components/NotifSettingsView.jsx';
import PrivacyView from './components/PrivacyView.jsx';
import { startInbox, stopInbox } from './lib/inbox.js';
import { ensureChannels } from './lib/notify.js';
import { createPortal } from 'react-dom';
import { useTabsSlot, useWideLayout } from './lib/heroBus.js';
import { registerPush, scheduleReminders } from './lib/notify.js';
import { addDaily, dayKey } from './lib/streak.js';
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { StoreProvider, useStore } from './hooks/useStore.jsx';
import { AuthProvider, PreviewAuth, useAuth } from './hooks/useAuth.jsx';
import { ModeProvider, useMode } from './hooks/useMode.jsx';
import { useAppearance } from './hooks/useAppearance.js';
import { LessonsProvider, useLessons } from './hooks/useLessons.jsx';
import AuthScreen from './components/AuthScreen.jsx';
import ResetPasswordScreen from './components/ResetPasswordScreen.jsx';
import LockPrompt from './components/LockPrompt.jsx';
import SoonPrompt from './components/SoonPrompt.jsx';
import { FxProvider, useFx } from './hooks/useFx.jsx';
import { levelOf } from './lib/level.js';
import { shouldCelebrate } from './lib/motion.js';
import { deviceId } from './lib/storage.js';
import { SpeechProvider, useSpeech } from './hooks/useSpeech.jsx';
import { useRoute } from './hooks/useRoute.js';
import { useStudyTime } from './hooks/useStudyTime.js';
import { useTabSwipe } from './hooks/useTabSwipe.js';
import { useEdgeBack } from './hooks/useEdgeBack.js';
import { useReadPos } from './hooks/useReadPos.js';
import ReadPlayer from './components/ReadPlayer.jsx';
import Onboarding from './components/Onboarding.jsx';
import { useBackButton } from './hooks/useBackButton.js';
import BottomNav from './components/BottomNav.jsx';
import Home from './components/Home.jsx';
import BookView from './components/BookView.jsx';
import Hero, { HeroText, UiContext, shortT } from './components/Hero.jsx';
import ReadTab from './components/ReadTab.jsx';
import CompareTab from './components/CompareTab.jsx';
import QuizTab from './components/QuizTab.jsx';
import WordSheet from './components/WordSheet.jsx';
import QuizOverlay from './components/QuizOverlay.jsx';
import ReviewOverlay from './components/ReviewOverlay.jsx';
import WordsView from './components/WordsView.jsx';
import SettingsView from './components/SettingsView.jsx';
import { AchievementsPage } from './components/Achievements.jsx';
import ProfileView from './components/ProfileView.jsx';
import { Icon, Ico } from './components/Icons.jsx';

// لوحة المعلم تُحمَّل بالطلب: لا تُقرأ ولا تُحلَّل على جهاز الطالب أبداً
const TeacherApp = lazy(() => import('./teacher/TeacherApp.jsx'));

const TABS = [
  ['read', 'النص'],
  ['cmp', 'الترجمة'],
  ['quiz', 'الأسئلة'],
];
const TAB_IDS = TABS.map((t) => t[0]);
const EMPTY_L = { id: '', book: '', unit: 0, kind: 'unit', label: '', short: '', t: '', a: '', SS: [], Q: [], W: {}, locked: false };

function ProgressBar() {
  const [w, setW] = useState(0);
  useEffect(() => {
    const f = () => {
      const h = document.documentElement.scrollHeight - innerHeight;
      setW(h > 0 ? Math.min(100, (scrollY / h) * 100) : 0);
    };
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);
  return <div id="pgb" style={{ width: w + '%' }} />;
}

function Shell() {
  const { S, patch, dueList, saved, sync } = useStore();
  const { lessons, books, grade, ready, mean, dict } = useLessons();
  const { leaveGuest, preview, user, guest } = useAuth();
  const [lockOpen, setLockOpen] = useState(false);
  const [soonOpen, setSoonOpen] = useState(false);
  const { addXP, bigToast, burst, toast } = useFx();
  // ارتقاء المستوى بنقاط كسبها هذا الجهاز: لافتة وقصاصات (لا احتفال عند دمج نقاط جهاز آخر)
  const lvRef = useRef(null);
  useEffect(() => {
    const now = { lv: levelOf(S.xp).lv, mine: (S.xd || {})[deviceId()] || 0 };
    if (shouldCelebrate(lvRef.current, now)) {
      bigToast('مبروك! وصلتَ إلى المستوى ' + now.lv);
      burst();
    }
    lvRef.current = now;
  }, [S.xp, S.xd, bigToast, burst]);
  const sp = useSpeech();
  const guardRef = useRef({ open: false, back: () => {} });
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const { v, go, back, nav } = useRoute({ guardRef, toastRef });

  // v = home | words | ach | me | book/<id> | lesson/<id>
  const m = /^(lesson|book)\/(.+)$/.exec(v);
  const lessonId = m && m[1] === 'lesson' ? m[2] : null;
  const bookRouteId = m && m[1] === 'book' ? m[2] : null;
  const isLesson = !!lessonId;
  const isBook = !!bookRouteId;

  const [lastL, setLastL] = useState(null);
  const [lastB, setLastB] = useState(null);
  const firstOpen = lessons.find((l) => !l.locked) || null;
  const lid = lessonId ?? lastL ?? (firstOpen ? firstOpen.id : null);
  const L = lessons.find((l) => l.id === lid && !l.locked) || firstOpen || EMPTY_L;
  const lessonBook = books.find((b) => b.id === L.book) || null;
  const bid = bookRouteId ?? lastB ?? (lessonBook ? lessonBook.id : null);
  const book = books.find((b) => b.id === bid) || books[0] || null;

  // صفحات المعلم لا وجود لها في تطبيق الطالب (وفي معاينته أيضاً) ← الرئيسية
  useEffect(() => {
    if (/^(teach|upload|stats|users)$|^(edit|stats|student)\//.test(v)) go('home');
  }, [v]);

  // رابط لدرس/كتاب غير موجود ← الرئيسية. ورابط لدرس مقفل (للزائر) ← الرئيسية مع رسالة التسجيل
  useEffect(() => {
    if (!ready) return;
    if (lessonId) {
      const l = lessons.find((x) => x.id === lessonId);
      if (!l) go('home');
      else if (l.locked) {
        go('home');
        if (l.access === 'closed') setSoonOpen(true);
        else setLockOpen(true);
      }
    } else if (bookRouteId && !books.some((b) => b.id === bookRouteId)) go('home');
  }, [lessonId, bookRouteId, lessons, books, ready]);

  const [tab, setTab] = useState('read');
  const keepTab = useRef(false); // عند «تابع من حيث توقفت» لا نرجع للتبويب الأول
  const [overlay, setOverlay] = useState(null); // null | 'quiz' | 'rv'
  const [quizCfg, setQuizCfg] = useState(null); // أقسام التمرين وأعدادها كما اختارها الطالب
  const [sheet, setSheet] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [backTick, setBackTick] = useState(0);
  useEffect(() => closeReport(), [v, tab, overlay]);

  // الانتقال بين الدروس
  useEffect(() => {
    if (lessonId) {
      if (lessonId !== lastL) {
        setLastL(lessonId);
        if (!keepTab.current) setTab('read');
      }
      keepTab.current = false;
      patch({ last: v });
    }
    if (bookRouteId) setLastB(bookRouteId);
  }, [v]);

  // عند كل تنقّل: أوقف النطق وأغلق النوافذ وارجع للأعلى
  useEffect(() => {
    sp.stop();
    setOverlay(null);
    setSheetOpen(false);
    window.scrollTo(0, 0);
  }, [v, nav]);

  // الصفوف على body التي يعتمد عليها التنسيق (home / data-v)
  useEffect(() => {
    document.body.classList.toggle('home', !isLesson);
    const code = isBook ? (books.find((b) => b.id === bookRouteId) || {}).code || 'sb' : null;
    document.body.dataset.v = isLesson ? 'lesson' : code || v;
  }, [isLesson, isBook, v, books]);

  useEffect(() => {
    document.body.style.overflow = overlay ? 'hidden' : '';
  }, [overlay]);

  // الوضع المظلم وحجم الخط
  const dark = useAppearance(S);

  // إغلاق النافذة: إن كانت القراءة أُوقفت مؤقتاً تلقائياً بسبب نقر كلمة نستأنفها (بعد 250ms)
  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    sp.stopIf('sheet');
    setTimeout(sp.resumeAuto, 250);
  }, [sp.stopIf, sp.resumeAuto]);

  const openWord = (w, id, rect) => {
    setSheet((s) => ({ w, id, rect, nonce: (s?.nonce || 0) + 1 }));
    setSheetOpen(true);
    sp.softPause(); // نقر كلمة أثناء القراءة ← إيقاف مؤقت (يُستأنف عند إغلاق النافذة)
    sp.say(w, 'sheet');
  };

  // ثبات الهيرو عند التنقل بين التبويبات: حجم الهيرو دالة في scrollY، والقسم الأقصر يجعل المتصفح يقصّ scrollY إلى 0 فيقفز الهيرو.
  // لذلك نحفظ المكان قبل التبديل، ونضمن ارتفاعاً كافياً للصفحة، ثم نثبّت التمرير (تحت الهيرو المصغّر إن كان مصغّراً).
  const tabFix = useRef(null);
  const changeTab = (t) => {
    sp.stop();
    closeSheet();
    if (t !== tab) {
      const hero = document.querySelector('header.hero2');
      tabFix.current = { y: window.scrollY, hh: hero ? +hero.dataset.hh || 0 : 0 };
    }
    setTab(t);
    patch({ lt: t }); // آخر تبويب فتحته (لزر «تابع من حيث توقفت»)
  };
  useLayoutEffect(() => {
    const f = tabFix.current;
    if (!f) return;
    tabFix.current = null;
    const collapsed = Math.max(0, f.hh - 52);
    const target = f.hh && f.y > collapsed ? collapsed : f.y;
    const mn = document.querySelector('main');
    if (mn) {
      mn.style.minHeight = '0px';
      const rest = document.documentElement.scrollHeight - mn.offsetHeight;
      mn.style.minHeight = Math.max(0, target + innerHeight - rest) + 'px';
    }
    window.scrollTo(0, target);
    // إن بقي فرق بسيط (بكسلات) لأن ارتفاع الصفحة يتأثر بحالة الهيرو، نزيد الحد الأدنى بمقدار الفرق ونعيد التمرير
    const miss = target - window.scrollY;
    if (mn && miss > 0.5) {
      mn.style.minHeight = (parseFloat(mn.style.minHeight) || 0) + miss + 1 + 'px';
      window.scrollTo(0, target);
    }
  }, [tab]);
  // مغادرة الدرس: نزيل الحد الأدنى للارتفاع
  useEffect(() => {
    if (isLesson) return;
    const mn = document.querySelector('main');
    if (mn) mn.style.minHeight = '';
  }, [isLesson]);

  // تذكّر مكان القراءة لكل درس
  useReadPos({ lessonId, tab, S, patch, toast });

  // يفتح آخر درس وعلى نفس التبويب
  const resume = () => {
    if (!grade || !firstOpen) {
      go('home');
      return;
    }
    const target =
      S.last && lessons.some((l) => 'lesson/' + l.id === S.last && !l.locked) ? S.last : 'lesson/' + firstOpen.id;
    keepTab.current = target !== v;
    go(target);
    if (S.lt) setTab(S.lt);
  };

  // السحب الأفقي بين التبويبات مع المعاينة
  // 10 نقاط لكل دقيقة في الدرس وكلماتي والمراجعة (لا في نافذة التمرين)
  const studying = overlay ? overlay === 'rv' : isLesson || v === 'words';
  // حجم الخط: يكبّر الواجهة كلها أو يصغّرها، والمتوسط هو الحجم الأصلي
  useEffect(() => {
    document.documentElement.style.zoom = { s: '0.9', l: '1.12' }[S.ui] || '';
    return () => {
      document.documentElement.style.zoom = '';
    };
  }, [S.ui]);
  useStudyTime(studying, !!sp.playing, (xp) => {
    addXP(xp);
    patch((s) => addDaily(s, xp));
  });
  useTabSwipe(TAB_IDS, (id) => flushSync(() => changeTab(id)));

  // زر الرجوع أثناء التمرين يسأل «تريد الخروج؟»، وأثناء المراجعة يغلقها
  guardRef.current = {
    open: !!overlay,
    back: () => {
      if (overlay === 'quiz' || overlay === 'rv' || overlay === 'mx') setBackTick((t) => t + 1);
      else {
        sp.stop();
        setOverlay(null);
      }
    },
  };

  const openQuiz = (cfg) => {
    sp.stop();
    setQuizCfg(cfg || null);
    setOverlay('quiz');
  };
  // واجب من المعلم: يفتح اختبار الدرس مباشرة
  const openAssignment = (a) => {
    if (!lessons.some((l) => l.id === a.lessonId && !l.locked)) return toast('درس هذا الواجب غير متاح الآن. تأكد من الصف المختار والاتصال.', 3500);
    const target = 'lesson/' + a.lessonId;
    keepTab.current = target !== v;
    go(target);
    setTab('quiz');
  };

  // «راجع أخطائي»: اختبار من أضعف أسئلة الطالب في كل الدروس
  const [mix, setMix] = useState(null);
  const openMistakes = () => {
    const m = buildMistakes({ stats: allStats(ownerOf(user, preview)), lessons, dict });
    if (!m) return toast('لا توجد أسئلة تحتاج مراجعة الآن 👍');
    sp.stop();
    setMix(m);
    setOverlay('mx');
  };

  const openReview = () => {
    if (!dueList.length) return;
    sp.stop();
    setOverlay('rv');
  };

  // الإجابة الصحيحة (ولو على سؤال قديم) تُحسب 10 للهدف اليومي
  const completeQuiz = (xp, correct, finished) => {
    if (xp) addXP(xp);
    if (finished) patch((s) => ({ ld: { ...(s.ld || {}), [finished]: 1 } }));
    patch((s) => addDaily(s, correct * 10));
  };
  const leaveQuiz = (target) => {
    setOverlay(null);
    if (target) go(target);
  };
  // الدرس التالي المفتوح في الكتاب نفسه
  const bookLessons = lessons.filter((l) => l.book === L.book);
  const following = bookLessons[bookLessons.findIndex((l) => l.id === L.id) + 1];
  const nextLesson = following && !following.locked ? following : null;

  // الكلمات المحفوظة قبل هذه النسخة: نملأ معانيها من الدروس المحمّلة (كلمات الصفوف الأخرى تمتلئ عند العودة إليها)
  useEffect(() => {
    if (!ready) return;
    const miss = missingMeanings(saved, S.wm, mean);
    if (Object.keys(miss).length) patch((s) => ({ wm: { ...miss, ...(s.wm || {}) } }));
  }, [ready, saved, S.wm]);

  // تسجيل الإنجازات لحظة تحققها (هنا لا في صفحة الإنجازات، فتُحفظ ولو لم يفتحها الطالب)
  useEffect(() => {
    const add = newAchievements(S, saved);
    if (add) patch((s) => ({ ach: { ...add, ...(s.ach || {}) } }));
  }, [S.xp, S.st, S.bp, S.bf, S.days, saved]);

  // التذكير اليومي: يُعاد جدولته عند تغيّر الإعداد أو تحقق الهدف
  useEffect(() => {
    if (preview) return;
    const run = () => scheduleReminders({ on: S.rm, time: S.rh, doneToday: S.d === dayKey() }).catch(() => {});
    run();
    const onVis = () => document.visibilityState === 'visible' && run();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [S.rm, S.rh, S.d, preview]);
  useEffect(() => {
    if (!preview && user?.id) registerPush().catch(() => {});
  }, [user?.id, preview]);

  // صندوق الإشعارات: يبدأ لمن له حساب، وقنوات أندرويد، وفتح الصندوق عند الضغط على إشعار
  useEffect(() => {
    ensureChannels().catch(() => {});
  }, []);
  useEffect(() => {
    if (user?.id && !guest && !preview) {
      startInbox(user.id);
      startAssignments(user.id);
    } else {
      stopInbox();
      stopAssignments();
    }
  }, [user?.id, guest, preview]);
  useEffect(() => {
    const open = () => user?.id && !guest && !preview && go('inbox');
    window.addEventListener('kalima:open-inbox', open);
    return () => window.removeEventListener('kalima:open-inbox', open);
  });

  // تنبيه لحظة بلوغ الهدف اليومي
  const reached = useRef({ d: S.d, st: S.st });
  useEffect(() => {
    const prev = reached.current;
    reached.current = { d: S.d, st: S.st };
    if (S.d === prev.d || S.d !== dayKey()) return;
    toast('🔥 حققت هدف اليوم! سلسلتك: ' + S.st, 3000);
  }, [S.d]);

  // النقاط تُضاف لحظة انتهاء الجولة الأولى (onEarn)، فلا تضيع بالخروج بـ ✕ أو بالرجوع
  const earnReview = (xp) => {
    if (!xp) return;
    addXP(xp);
    patch((s) => addDaily(s, xp));
  };
  const finishReview = (xp) => {
    setOverlay(null);
    if (xp) toast(<><Ico n="spark" /> تمت إضافة <bdi>+{xp} XP</bdi> · مجموعك <bdi>{S.xp}</bdi></>);
    go('words');
  };

  const paraCount = new Set(L.SS.map((s) => s[2])).size;

  // حارس المغادرة: صفحة التعديل تسأل قبل ترك تعديلات غير محفوظة
  const leaveGuard = useRef(null);
  const canLeave = () => !leaveGuard.current || leaveGuard.current();
  const safeGo = (target, opts) => {
    if (canLeave()) go(target, opts);
  };

  const ui = {
    goBack: () => {
      if (canLeave()) back();
    },
    go: safeGo,
    leaveGuard,
    dark,
    toggleTheme: () => patch({ theme: dark ? 'light' : 'dark' }),
    v,
    nav,
  };

  // فشل النطق على الجوال: نعرض السبب مرة واحدة (غالباً محرّك Text-to-Speech أو بيانات اللغة الإنكليزية غير مثبّتة)
  const ttsErrShown = useRef(false);
  useEffect(() => {
    const f = (e) => {
      if (ttsErrShown.current) return;
      ttsErrShown.current = true;
      toastRef.current('تعذّر النطق: ' + String(e.detail || '').slice(0, 90), 7000);
      console.warn('TTS error:', e.detail);
    };
    window.addEventListener('kalima-tts-error', f);
    return () => window.removeEventListener('kalima-tts-error', f);
  }, []);

  // السحب من الحافة اليمنى = رجوع (داخل التمرين/المراجعة يمرّ عبر حارس الرجوع نفسه)
  const handleBack = () => {
    if (isUpdateBlocked()) return true; // شاشة «يلزم التحديث» لا يتجاوزها زر الرجوع
    if (isReportOpen()) {
      closeReport();
      return true;
    }
    if (runBackClose()) return true;
    const g = guardRef.current;
    if (g && g.open) {
      g.back();
      return true;
    }
    if (v !== 'home') {
      ui.goBack();
      return true;
    }
    return false;
  };
  useEdgeBack(handleBack);

  useBackButton(handleBack, () => toastRef.current('اضغط رجوع مرة أخرى للإغلاق')); // زر الرجوع في أندرويد

  // طالب جديد تماماً (لا اسم ولا تقدّم) ← شاشات الترحيب. ننتظر انتهاء جلب تقدّم الحساب حتى لا تظهر لمن عنده تقدّم على جهاز آخر.
  const needsOb =
    !S.ob && !S.name && !S.xp && !saved.length && !Object.keys(S.bp || {}).length && sync !== 'loading';

  const wide = useWideLayout();
  const tabsSlot = useTabsSlot();
  const tabsNav = (
    <nav role="tablist">
      {TABS.map(([id, label]) => (
        <button key={id} role="tab" data-t={id} aria-selected={tab === id} onClick={() => changeTab(id)}>
          <Icon name={id} />
          {label}
        </button>
      ))}
    </nav>
  );

  return (
    <UiContext.Provider value={ui}>
      <div id="app">
        <Home onBook={(id) => go('book/' + id)} onReview={openReview} onResume={resume} onMistakes={openMistakes} onAssignment={openAssignment} />
        <BookView
          book={book}
          onOpen={(id) => go('lesson/' + id, { deep: true })}
          onLocked={() => setLockOpen(true)}
          onSoon={() => setSoonOpen(true)}
        />
        <WordsView onReview={openReview} onStart={resume} />
        <ProfileView />
        <SettingsView />
        <AchievementsPage />
        <InboxView />
        <NotifSettingsView />
        <PrivacyView />

        <Hero tag="header" title={shortT(L.t, L.label)} sig={L.id}>
          <HeroText
            badge={`${L.label} · ${lessonBook ? lessonBook.titleAr : ''}`}
            title={L.t}
            sub={L.a}
            meta={[`${paraCount} فقرات`, 'نطق صوتي']}
          />
        </Hero>

        {/* الشاشة العريضة: التبويبات تنتقل إلى الشريط الجانبي */}
        {wide && tabsSlot
          ? createPortal(tabsNav, tabsSlot)
          : tabsNav}

        <main>
          <section id="read" className={tab === 'read' ? 'on' : ''}>
            <ReadTab
              key={L.id}
              L={L}
              selId={sheetOpen ? sheet?.id : null}
              onWord={openWord}
              onBackground={closeSheet}
            />
          </section>
          <section id="cmp" className={tab === 'cmp' ? 'on' : ''}>
            <CompareTab key={L.id} L={L} />
          </section>
          <section id="quiz" className={tab === 'quiz' ? 'on' : ''}>
            <QuizTab L={L} onStart={openQuiz} />
          </section>
        </main>
      </div>

      <WordSheet sheet={sheet} open={sheetOpen} onClose={closeSheet} words={L.W} />
      <ReadPlayer />
      <ProgressBar />
      <ReportSheet />
      <GradeSync />

      <BottomNav
        selected={isLesson ? 'lesson' : isBook || v === 'inbox' || v === 'notifset' ? 'home' : v === 'privacy' ? 'set' : v === 'ach' ? 'me' : v}
        onGo={(k) => {
          if (!canLeave()) return;
          if (k === 'lesson') resume();
          else go(k);
        }}
      />

      {overlay === 'quiz' && (
        <QuizOverlay key={L.id} L={L} cfg={quizCfg} backTick={backTick} onClose={() => setOverlay(null)} onComplete={completeQuiz} onLesson={() => leaveQuiz()} onHome={() => leaveQuiz('home')} onNext={nextLesson ? () => leaveQuiz('lesson/' + nextLesson.id) : null} />
      )}
      {overlay === 'mx' && mix && (
        <QuizOverlay key="mx" L={MIX_L} mix={mix} backTick={backTick} onClose={() => setOverlay(null)} onComplete={completeQuiz} onLesson={() => setOverlay(null)} onHome={() => leaveQuiz('home')} onNext={null} />
      )}
      {soonOpen && <SoonPrompt onClose={() => setSoonOpen(false)} />}
      {lockOpen && (
        <LockPrompt
          onClose={() => setLockOpen(false)}
          onSignup={() => {
            setLockOpen(false);
            leaveGuest();
          }}
        />
      )}
      {overlay === 'rv' && <ReviewOverlay backTick={backTick} onClose={() => setOverlay(null)} onFinish={finishReview} onEarn={earnReview} />}
      {needsOb && <Onboarding />}
    </UiContext.Provider>
  );
}

// تسجيل الدخول أولاً، ثم التطبيق. كل مستخدم له نسخة منفصلة من التقدم.
// المعلم يدخل لوحة المعلم مباشرة، ويستطيع معاينة تطبيق الطالب (زائراً أو مسجّلاً) بتقدّم مؤقت معزول لا يصل إلى الخادم.
function Gate() {
  const { configured, loading, user, guest, recovery, teacherReady } = useAuth();
  const { teacherMode, preview, exitPreview } = useMode();
  if (loading) return <div className="splash">جارٍ التحميل…</div>;
  // بدون إعداد Supabase لا يعمل التطبيق (حتى لا يُفتح بكل الدروس بلا دخول)
  if (!configured)
    return (
      <div className="splash" role="alert" style={{ padding: 24, textAlign: 'center' }}>
        خطأ في إعداد التطبيق: لا يوجد اتصال بالخادم. تواصل مع المطوّر.
      </div>
    );
  if (configured && recovery) return <ResetPasswordScreen />; // بعد رابط «نسيت كلمة المرور»
  if (configured && !user && !guest) return <AuthScreen />;
  // لا نرسم شيئاً قبل أن نعرف هل الحساب معلم، حتى لا يظهر تطبيق الطالب لحظة ثم يتبدّل
  if (user && !teacherReady) return <div className="splash">جارٍ التحميل…</div>;

  if (teacherMode)
    return (
      <StoreProvider key={'teacher:' + user.id} userId={user.id}>
        <LessonsProvider key="user" audience="user">
          <FxProvider>
            <SpeechProvider>
              <Suspense fallback={<div className="splash">جارٍ التحميل…</div>}>
                <TeacherApp />
              </Suspense>
            </SpeechProvider>
          </FxProvider>
        </LessonsProvider>
      </StoreProvider>
    );

  // الزائر: الدروس المفتوحة فقط، وتقدّمه على الجهاز بدون مزامنة
  const audience = preview ? (preview === 'guest' ? 'guest' : preview === 'all' ? 'all' : 'user') : configured && !user ? 'guest' : 'user';
  const app = (
    <StoreProvider
      key={preview ? 'preview:' + preview : user ? user.id : 'local'}
      userId={preview || !user ? null : user.id}
      sandbox={!!preview}
    >
      <LessonsProvider key={audience + (preview || '')} audience={audience}>
        <FxProvider>
          <SpeechProvider>
            <Shell />
          </SpeechProvider>
        </FxProvider>
      </LessonsProvider>
    </StoreProvider>
  );
  return preview ? (
    <PreviewAuth kind={preview} onExit={exitPreview}>
      {app}
    </PreviewAuth>
  ) : (
    app
  );
}

const MIX_L = { id: 'mix' }; // درس وهمي لاختبار «راجع أخطائي» (أسئلته تحمل دروسها الحقيقية)

export default function App() {
  return (
    <AuthProvider>
      <ModeProvider>
        <Gate />
      </ModeProvider>
    </AuthProvider>
  );
}
