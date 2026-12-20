import { useContext, useEffect, useState } from 'react';
import Hero, { HeroText, UiContext } from '../components/Hero.jsx';
import { studentOverview } from '../lib/usersApi.js';
import { levelOf } from '../lib/statsView.js';
import { saveTextFile } from '../lib/saveFile.js';
import { ago, csvName, studentCsv, userName, usersError } from '../lib/usersView.js';

const Box = ({ label, value, c }) => (
  <div className="stc-box" style={{ '--c': c }}>
    <small>{label}</small>
    <b>{value}</b>
  </div>
);

// تقدّم طالب واحد: نقاطه ودروسه (محاولات ومتوسط وأفضل نتيجة) وآخر محاولاته
export default function StudentView({ id }) {
  const { v } = useContext(UiContext);
  const active = v === 'student/' + id;
  const [st, setSt] = useState({ id: '', data: null, error: '' });

  useEffect(() => {
    if (!active) return;
    let alive = true;
    studentOverview(id)
      .then((data) => alive && setSt({ id, data, error: '' }))
      .catch((e) => alive && setSt({ id, data: null, error: usersError(e) }));
    return () => {
      alive = false;
    };
  }, [active, id]);

  const ready = st.id === id;
  const d = ready ? st.data : null;
  const u = d && d.user;
  const title = u ? userName(u) : '…';
  const attempts = d ? d.lessons.reduce((a, l) => a + l.attempts, 0) : 0;

  return (
    <div id="stu" className="vw">
      <Hero title={title} sig={'student' + id} back>
        <HeroText badge="تقدّم طالب" title={title} sub={u ? u.email : ''} />
      </Hero>
      {ready && st.error && <div className="card stc-err">{st.error}</div>}
      {!ready && <div className="card">جارٍ التحميل…</div>}
      {u && (
        <>
          <div className="stc-boxes">
            <Box label="نقطة" value={u.xp} c="#d89b00" />
            <Box label="أيام متتالية" value={u.streak} c="#e07a1f" />
            <Box label="محاولة" value={attempts} c="#1c8fd6" />
          </div>
          <p className="thm-n">آخر دخول: {ago(u.lastSeen)}</p>
          <b className="stc-h out">الدروس</b>
          {d.lessons.length === 0 && <div className="card">لم يحاول أي درس بعد.</div>}
          {d.lessons.length > 0 && (
            <button type="button" className="btn usr-exp" onClick={() => saveTextFile(csvName(title), studentCsv(d.lessons), 'text/csv;charset=utf-8').catch(() => {})}>
              تصدير تقدّم الطالب CSV
            </button>
          )}
          {d.lessons.map((l) => (
            <div key={l.id} className="card stc-row">
              <span className="stc-t">
                <b dir="ltr">{l.label} · {l.title}</b>
                <small>{l.attempts} محاولة · أفضل نتيجة {l.best}% · آخر محاولة {ago(l.last)}</small>
              </span>
              <span className={'stc-pill ' + levelOf(100 - l.avg)}>{l.avg}%</span>
            </div>
          ))}
          {d.recent.length > 0 && (
            <>
              <b className="stc-h out">آخر المحاولات</b>
              <div className="card">
                {d.recent.map((r, i) => (
                  <div className="stc-sec" key={i}>
                    <span dir="ltr">{r.label}</span>
                    <span className="stc-bar"><i className={levelOf(100 - Math.round((r.correct * 100) / r.total))} style={{ width: Math.round((r.correct * 100) / r.total) + '%' }} /></span>
                    <b dir="ltr">{r.correct}/{r.total}</b>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
