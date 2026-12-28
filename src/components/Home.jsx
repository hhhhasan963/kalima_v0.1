import WeekStreak from './WeekStreak.jsx';
import { DEFAULT_GOAL, todayPoints } from '../lib/streak.js';
import { useLessons } from '../hooks/useLessons.jsx';
import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useContext } from 'react';
import Hero, { UiContext } from './Hero.jsx';
import { hideNotice, useInbox, useNoticeHidden } from '../lib/inbox.js';
import { useMistakes } from '../hooks/useMistakes.js';
import { usePending } from '../lib/assignments.js';
import { dueInfo } from '../lib/assignmentsView.js';
import { latestUnread } from '../lib/inboxView.js';
import { catOf } from '../lib/pushCats.js';
import { ago } from '../lib/usersView.js';
import { canEnterGrade } from '../lib/lessonsApi.js';
import { gradeNumberOf, subjectLabel } from '../lib/lessonFile.js';
import { ICON_PATHS, Ico } from './Icons.jsx';
import logo from '../assets/logo.svg';
import { isDone } from '../lib/score.js';

const APP = 'كلمة';
const TAB_NAMES = { read: 'النص', cmp: 'الترجمة', quiz: 'التمرين' };
const BOOK_ICON = { sb: ICON_PATHS.lesson, wb: ICON_PATHS.words };

export function Stats() {
  const { S, saved } = useStore();
  return (
    <div className="st3">
      <div><b><Ico n="fire" /> {S.st}</b><small>أيام متتالية</small><small>هدف اليوم <bdi dir="ltr">{Math.min(todayPoints(S), S.g || DEFAULT_GOAL)}/{S.g || DEFAULT_GOAL}</bdi></small></div>
      <div><b><Ico n="star" /> {S.xp}</b><small>نقطة XP</small></div>
      <div><b><Ico n="book" /> {saved.length}</b><small>كلمة محفوظة</small></div>
    </div>
  );
}

// يرى الإشعارات من له حساب فقط (لا الزائر ولا معاينة المعلم)
function useInboxAccess() {
  const { user, guest, preview } = useAuth();
  return !!user && !guest && !preview;
}

function HomeHero() {
  const access = useInboxAccess();
  const { go } = useContext(UiContext);
  const { unread } = useInbox();
  return (
    <Hero back={false} title={APP} bell={access ? { count: unread, onClick: () => go('inbox') } : null}>
      <div className="hh">
        <div className="logo">
          <img src={logo} alt="كلمة" />
        </div>
        <div>
          <h1>{APP}</h1>
          <p>تعلّم الإنكليزية كلمة بكلمة</p>
        </div>
      </div>
    </Hero>
  );
}

// بطاقة تحية بحسب الوقت، باسم المستخدم، مع رسالة عن تقدّمه
function Greeting() {
  const { S } = useStore();
  const h = new Date().getHours();
  const hi = h < 5 ? 'مساء النور' : h < 12 ? 'صباح الخير' : h < 17 ? 'مرحباً' : h < 21 ? 'مساء الخير' : 'مساء النور';
  const msg = S.st > 1 ? S.st + ' أيام متتالية، استمر!' : S.xp > 0 ? 'لديك ' + S.xp + ' نقطة، أكمل التقدّم.' : 'يلا نبدأ أول درس.';
  return (
    <div className="greet">
      <div className="gl">
        <h2>{hi}{S.name ? ' يا ' + S.name : ''}</h2>
        <p>{msg}</p>
      </div>
      <span className="ga"><Ico n={S.st > 1 ? 'fire' : 'spark'} /></span>
    </div>
  );
}

function GuestBar() {
  const { guest, leaveGuest } = useAuth();
  if (!guest) return null;
  return (
    <div className="card guestbar">
      <div>
        <b><Ico n="user" /> أنت تتصفح كزائر</b>
        <span className="mu">الدرس الأول مفتوح لك. أنشئ حساباً مجانياً لفتح بقية الدروس وحفظ تقدّمك.</span>
      </div>
      <button className="btn p" onClick={leaveGuest}>إنشاء حساب</button>
    </div>
  );
}

// آخر إشعار غير مقروء مع «عرض الكل» و«إخفاء» (يظهر فقط إن وُجد غير مقروء، والإخفاء حتى فتح التطبيق من جديد)
function LatestNotice() {
  const access = useInboxAccess();
  const { go } = useContext(UiContext);
  const { items, unread } = useInbox();
  const hidden = useNoticeHidden();
  const n = latestUnread(items);
  if (!access || hidden || !unread || !n) return null;
  const c = catOf(n.category);
  return (
    <div className="card nbx-last" style={{ '--c': c.color }}>
      <span className="nbx-e" aria-hidden="true">{c.emoji}</span>
      <div className="nbx-t">
        <small>{ago(n.at)}{unread > 1 ? ` · +${unread - 1} أخرى` : ''}</small>
        <b>{n.title}</b>
        <span>{n.body}</span>
      </div>
      <div className="nbx-act">
        <button type="button" className="btn" onClick={hideNotice}>إخفاء</button>
        <button type="button" className="btn p" onClick={() => go('inbox')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 19a2 2 0 0 0 4 0" /></svg> عرض الكل
        </button>
      </div>
    </div>
  );
}

// أول مرة: اختيار الصف
function GradePicker() {
  const { grades, audience } = useLessons();
  const { patch } = useStore();
  const { toast } = useFx();
  return (
    <>
      <p className="sec">اختر صفّك</p>
      {grades.map((g, i) => {
        const can = canEnterGrade(g, audience);
        const membersOnly = g.access === 'members' && !can; // مقفل للزوار: يفتح بتسجيل الدخول
        return (
          <button
            key={g.id}
            className={'un on' + (can ? '' : ' lock')}
            style={{ '--i': i }}
            onClick={() =>
              can
                ? patch({ grade: g.id })
                : toast(membersOnly ? 'هذا الصف للمسجّلين فقط. أنشئ حساباً لفتحه' : 'هذا الصف سيتوفر قريباً')
            }
          >
            <span className="n">{gradeNumberOf(g.id)}</span>
            <div className="t">
              <b style={{ direction: 'rtl' }}>{g.title}</b>
              <span>{subjectLabel(g.subject || 'english')}</span>
            </div>
            <span className="go">
              {can ? 'اختيار ›' : <><Ico n="lock" /> {membersOnly ? 'للمسجّلين' : 'قريباً'}</>}
            </span>
          </button>
        );
      })}
    </>
  );
}

// واجبات المعلم غير المنجزة (أقربها موعداً أولاً)
function AssignmentsCard({ onOpen }) {
  const access = useInboxAccess();
  const pending = usePending();
  if (!access || !pending.length) return null;
  return (
    <div className="card asg">
      <b>📝 واجباتك ({pending.length})</b>
      {pending.slice(0, 3).map((a) => {
        const d = dueInfo(a.dueAt);
        return (
          <div className="asg-i" key={a.id}>
            <div className="nbx-t">
              <b dir="auto">{a.label} — {a.lessonTitleAr || a.lessonTitle}</b>
              {a.note && <span>{a.note}</span>}
              <small className={'due ' + d.tone}>{d.text}</small>
              <small>الشرط: حلّ 5 أسئلة على الأقل في اختبار الدرس{a.minPct ? `، بنسبة نجاح ${a.minPct}٪ فأكثر` : ''}</small>
            </div>
            <button type="button" className="btn p" onClick={() => onOpen(a)}>ابدأ</button>
          </div>
        );
      })}
      {pending.length > 3 && <small className="nbx-h">و{pending.length - 3} واجباً آخر</small>}
    </div>
  );
}

// «راجع أخطائي»: يظهر عند وجود 3 أسئلة ضعيفة فأكثر من أي دروس
function MistakesCard({ onMistakes }) {
  const { count, enough } = useMistakes();
  if (!enough) return null;
  return (
    <div className="card mst">
      <span className="nbx-e" aria-hidden="true">🎯</span>
      <div className="nbx-t">
        <b>راجع أخطائي</b>
        <span>{count} سؤالاً يحتاج مراجعة من دروسك. نختار لك أضعفها.</span>
      </div>
      <button type="button" className="btn p" id="mstb" onClick={onMistakes}>ابدأ</button>
    </div>
  );
}

export default function Home({ onBook, onReview, onResume, onMistakes, onAssignment }) {
  const { S, patch, dueList } = useStore();
  const { grade, gradeInfo, books, lessons, lessonsOf } = useLessons();
  const n = dueList.length;
  const rl = S.last && lessons.find((l) => 'lesson/' + l.id === S.last && !l.locked);
  const rbook = rl && books.find((b) => b.id === rl.book);

  // لم يُختر صف بعد
  if (!grade) {
    return (
      <div id="home">
        <HomeHero />
        <GuestBar />
        <GradePicker />
      </div>
    );
  }

  return (
    <div id="home">
      <HomeHero />
      <Greeting />
      <LatestNotice />
      <AssignmentsCard onOpen={onAssignment} />
      <Stats />
      <WeekStreak />
      <MistakesCard onMistakes={onMistakes} />
      <GuestBar />
      {rl && (
        <button className="un on" id="rsm" style={{ '--i': 0 }} onClick={onResume}>
          <span className="n">▶</span>
          <div className="t">
            <b style={{ direction: 'rtl' }}>تابع من حيث توقفت</b>
            <span>
              {rbook && rbook.code === 'wb' ? 'Workbook · ' : ''}
              {rl.label} · {rl.t} — {TAB_NAMES[S.lt] || 'النص'}
            </span>
          </div>
          <span className="go">تابع ›</span>
        </button>
      )}
      {n > 0 && (
        <button className="un on" id="rvh" style={{ '--i': 0 }} onClick={onReview}>
          <span className="n"><Ico n="cards" /></span>
          <div className="t">
            <b style={{ direction: 'rtl' }}>مراجعة الكلمات</b>
            <span>{n} كلمة جاهزة اليوم</span>
          </div>
          <span className="go">راجع ›</span>
        </button>
      )}
      <p className="sec">{gradeInfo ? gradeInfo.title : ''} · الإنكليزية</p>
      {books.map((b, i) => {
        const ls = lessonsOf(b.id);
        const done = ls.filter((l) => isDone(S, l.id)).length;
        return (
          <button key={b.id} className="bk on" style={{ '--i': i }} onClick={() => onBook(b.id)}>
            <span className="ic">
              <svg viewBox="0 0 24 24">{BOOK_ICON[b.code] || BOOK_ICON.sb}</svg>
            </span>
            <div className="t">
              <b>{b.title}</b>
              <span>{b.subtitle}</span>
              <div className="prog-wrap">
                <div className="bar"><i style={{ width: (ls.length ? Math.round((done / ls.length) * 100) : 0) + '%' }} /></div>
                <span className="prog-pct">{ls.length ? Math.round((done / ls.length) * 100) : 0}%</span>
              </div>
            </div>
            <span className="go">{done}/{ls.length} ›</span>
          </button>
        );
      })}
      <button className="btn" id="chg" onClick={() => patch({ grade: null })}>
        تغيير الصف
      </button>
    </div>
  );
}
