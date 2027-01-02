import { useStudentGrades } from './grades.jsx';
import { useContext, useEffect, useState } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import Hero, { HeroText, UiContext } from '../components/Hero.jsx';
import { loadOverview } from '../lib/statsApi.js';
import { listUsers } from '../lib/usersApi.js';
import { levelOf, statsError, studentsText } from '../lib/statsView.js';
import { needsAttention, reasonTexts, summary, userName } from '../lib/usersView.js';
import PreviewCard from './PreviewCard.jsx';
import { reportCount } from '../lib/reportsApi.js';

const Box = ({ label, value, c }) => (
  <div className="stc-box" style={{ '--c': c }}>
    <small>{label}</small>
    <b>{value}</b>
  </div>
);

// الرئيسية: أرقام سريعة (آخر 7 أيام)، ومعاينة الطالب، وأنشط الدروس
export default function TeacherHome() {
  const { v, go } = useContext(UiContext);
  const { S } = useStore();
  const { lessons } = useLessons();
  const active = v === 'home';
  const [st, setSt] = useState({ ov: null, users: null, error: '', done: false });
  const [nRep, setNRep] = useState(0);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    reportCount().then((n) => alive && setNRep(Number(n) || 0)).catch(() => {});
    Promise.allSettled([loadOverview(7), listUsers()]).then(([a, b]) => {
      if (!alive) return;
      setSt({
        ov: a.status === 'fulfilled' ? a.value : null,
        users: b.status === 'fulfilled' ? b.value : null,
        error: a.status === 'rejected' && b.status === 'rejected' ? statsError(a.reason) : '',
        done: true,
      });
    });
    return () => {
      alive = false;
    };
  }, [active]);

  const sm = st.users ? summary(st.users) : null;
  const top = st.ov ? st.ov.lessons.slice(0, 3) : [];
  const attn = st.users ? needsAttention(st.users) : [];
  const name = (S.name || '').trim();
  const asks = useStudentGrades('home')[0].filter((s) => s.pending).length;

  return (
    <div id="thm" className="vw">
      <Hero title="لوحة المعلم" sig="thome" bell={{ count: 0, onClick: () => go('notify') }}>
        <HeroText badge="وضع المعلم" title={name ? 'مرحباً، ' + name : 'مرحباً، معلّمنا'} sub="الدروس والطلاب والإحصاءات" />
      </Hero>

      {st.error && <div className="card stc-err">{st.error}</div>}
      <div className="thm-boxes">
        <Box label="عدد الطلاب" value={sm ? sm.students : st.done ? '—' : '…'} c="#1f8a5b" />
        <Box label="نشط هذا الأسبوع" value={sm ? sm.active : st.done ? '—' : '…'} c="#1f8a5b" />
        <Box label="عدد المحاولات (7 أيام)" value={st.ov ? st.ov.attempts : st.done ? '—' : '…'} c="#1f8a5b" />
        <Box label="متوسط الدقة" value={st.ov ? (st.ov.avg == null ? '—' : st.ov.avg + '%') : st.done ? '—' : '…'} c="#1f8a5b" />
      </div>

      {nRep > 0 && (
        <button type="button" className="card nbx-set" id="threp" onClick={() => go('reports')}>
          <span aria-hidden="true">🚩</span>
          <b>{nRep} {nRep === 1 ? 'بلاغ جديد' : 'بلاغات جديدة'} من الطلاب</b>
          <span className="go">عرض ›</span>
        </button>
      )}

      {asks > 0 && (
        <button type="button" className="card nbx-set" id="thgr" onClick={() => go('users')}>
          <span aria-hidden="true">🎓</span>
          <b>{asks} طلب تغيير صف</b>
          <span className="go">عرض ›</span>
        </button>
      )}

      <PreviewCard />

      {attn.length > 0 && (
        <>
          <b className="stc-h out">يحتاجون متابعة ({attn.length})</b>
          {attn.slice(0, 5).map(({ user: u, reasons }) => (
            <button key={u.id} type="button" className="card stc-row" onClick={() => go('student/' + u.id, { deep: true })}>
              <span className="stc-t">
                <b>{userName(u)}</b>
                <small>{reasonTexts(u, reasons).join(' · ')}</small>
              </span>
              <span className={'att-r' + (reasons.includes('weak') ? ' bad' : '')}>{reasons.includes('weak') ? 'ضعيف' : 'منقطع'}</span>
            </button>
          ))}
          {attn.length > 5 && (
            <button type="button" className="btn thm-all" onClick={() => go('users')}>عرض الجميع ({attn.length - 5} آخرون)</button>
          )}
        </>
      )}

      <b className="stc-h out">الأنشط هذا الأسبوع</b>
      {st.done && top.length === 0 && <div className="card">لا توجد محاولات في آخر 7 أيام.</div>}
      {top.map((l) => (
        <button key={l.id} type="button" className="card stc-row" onClick={() => go('stats/' + l.id, { deep: true })}>
          <span className="stc-t">
            <b dir="ltr">{l.label} · {l.title}</b>
            <small>{l.attempts} محاولة · {studentsText(l.students)}</small>
          </span>
          <span className={'stc-pill ' + levelOf(100 - l.avg)}>{l.avg}%</span>
        </button>
      ))}
      <p className="thm-n">{lessons.length} درساً منشوراً في هذا الصف</p>
    </div>
  );
}
