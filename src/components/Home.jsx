import { goalOf, todayPoints } from '../lib/streak.js';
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
import Num from './Num.jsx';
import logo from '../assets/logo.svg';
import { isDone } from '../lib/score.js';

const APP = 'كلمة';
const BOOK_ICON = { sb: ICON_PATHS.lesson, wb: ICON_PATHS.words };

// view: الشاشة التي يظهر فيها (home أو me)، فلا تتحرّك الأرقام وهي مخفية
export function Stats({ view = 'home' }) {
  const { S, saved } = useStore();
  const { v } = useContext(UiContext);
  const on = v === view;
  return (
    <div className="st3">
      <div><b className={S.st > 0 ? 'lit' : undefined}><Ico n="fire" /> <Num value={S.st} active={on} /></b><small>أيام متتالية</small><small>هدف اليوم <bdi dir="ltr">{Math.min(todayPoints(S), goalOf(S))}/{goalOf(S)}</bdi></small></div>
      <div><b><Ico n="star" /> <Num value={S.xp} active={on} /></b><small>نقطة XP</small></div>
      <div><b><Ico n="book" /> <Num value={saved.length} active={on} /></b><small>كلمة محفوظة</small></div>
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

// ترحيب مختصر بحسب الوقت، مع السلسلة وهدف اليوم في سطر واحد
function Greeting() {
  const { S } = useStore();
  const h = new Date().getHours();
  const hi = h < 5 ? 'مساء النور' : h < 12 ? 'صباح الخير' : h < 17 ? 'مرحباً' : h < 21 ? 'مساء الخير' : 'مساء النور';
  const goal = goalOf(S);
  return (
    <div className="greet">
      <div className="gl">
        <h2>{hi}{S.name ? ' يا ' + S.name : ''}</h2>
        <p>
          <Ico n="fire" /> {S.st} أيام · هدف اليوم <bdi dir="ltr">{Math.min(todayPoints(S), goal)}/{goal}</bdi>
        </p>
      </div>
    </div>
  );
}

function GuestBar() {
  const { guest, leaveGuest } = useAuth();
  if (!guest) return null;
  return (
    <div className="card guestbar">
      <span><Ico n="user" /> تتصفح كزائر</span>
      <button className="btn p" onClick={leaveGuest}>إنشاء حساب</button>
    </div>
  );
}

// الإشعار العاجل غير المقروء فقط (بقية الإشعارات يكفيها عدّاد الجرس)
function LatestNotice() {
  const access = useInboxAccess();
  const { go } = useContext(UiContext);
  const { items } = useInbox();
  const hidden = useNoticeHidden();
  const urgent = items.filter((i) => i.category === 'urgent');
  const n = latestUnread(urgent);
  const unread = urgent.filter((i) => !i.read).length;
  if (!access || hidden || !n) return null;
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

// مهام اليوم في قائمة واحدة: الواجبات ثم مراجعة الكلمات ثم «راجع أخطائي». يظهر الموجود منها فقط
function TodayTasks({ onAssignment, onReview, onMistakes }) {
  const access = useInboxAccess();
  const pending = usePending();
  const { dueList } = useStore();
  const { count, enough } = useMistakes();
  const work = access ? pending : [];
  const due = dueList.length;
  if (!work.length && !due && !enough) return null;
  return (
    <div className="card asg" id="today">
      <b>مهام اليوم</b>
      {work.slice(0, 3).map((a) => {
        const d = dueInfo(a.dueAt);
        return (
          <div className="asg-i" key={a.id}>
            <span className="nbx-e" aria-hidden="true">📝</span>
            <div className="nbx-t">
              <b dir="auto">{a.label} — {a.lessonTitleAr || a.lessonTitle}</b>
              {a.note && <span>{a.note}</span>}
              <small className={'due ' + d.tone}>{d.text}</small>
              <small>الشرط: حلّ 5 أسئلة على الأقل في اختبار الدرس{a.minPct ? `، بنسبة نجاح ${a.minPct}٪ فأكثر` : ''}</small>
            </div>
            <button type="button" className="btn p" onClick={() => onAssignment(a)}>ابدأ</button>
          </div>
        );
      })}
      {work.length > 3 && <small className="nbx-h">و{work.length - 3} واجباً آخر</small>}
      {due > 0 && (
        <div className="asg-i">
          <span className="nbx-e" aria-hidden="true">🃏</span>
          <div className="nbx-t">
            <b>مراجعة الكلمات</b>
            <span>{due} كلمة جاهزة اليوم</span>
          </div>
          <button type="button" className="btn p" id="rvh" onClick={onReview}>راجع</button>
        </div>
      )}
      {enough && (
        <div className="asg-i">
          <span className="nbx-e" aria-hidden="true">🎯</span>
          <div className="nbx-t">
            <b>راجع أخطائي</b>
            <span>{count} سؤالاً يحتاج مراجعة</span>
          </div>
          <button type="button" className="btn p" id="mstb" onClick={onMistakes}>ابدأ</button>
        </div>
      )}
    </div>
  );
}

export default function Home({ onBook, onReview, onResume, onMistakes, onAssignment }) {
  const { S, patch } = useStore();
  const { grade, gradeInfo, books, lessons, lessonsOf } = useLessons();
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
      <button className="un on" id="rsm" style={{ '--i': 0 }} onClick={onResume}>
        <span className="n">▶</span>
        <b>{rl ? 'تابع درسك' : 'ابدأ أول درس'}</b>
        {rl && (
          <span className="rsm-l" dir="auto">
            {rbook && rbook.code === 'wb' ? 'Workbook · ' : ''}
            {rl.label}
          </span>
        )}
        <span className="go">‹</span>
      </button>
      <TodayTasks onAssignment={onAssignment} onReview={onReview} onMistakes={onMistakes} />
      <GuestBar />
      <div className="sec grade-row">
        <span>{gradeInfo ? gradeInfo.title : ''}</span>
        <button type="button" id="chg" onClick={() => patch({ grade: null })}>تغيير الصف</button>
      </div>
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
    </div>
  );
}
