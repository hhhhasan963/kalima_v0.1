import { useContext, useEffect, useState } from 'react';
import { loadLessonStats, loadOverview } from '../lib/statsApi.js';
import { CAT_NAMES, MIN_SEEN, PERIODS, catsOf, dailyBars, hardest, levelOf, sectionRows, statsError, studentsText, timesText } from '../lib/statsView.js';
import Hero, { HeroText, UiContext } from './Hero.jsx';
import StudentsList from '../teacher/StudentsList.jsx';
import '../stats.css';

const Box = ({ label, value, c }) => (
  <div className="stc-box" style={{ '--c': c }}>
    <small>{label}</small>
    <b>{value}</b>
  </div>
);

// إحصاءات الطلاب للمعلم: ملخّص كل الدروس (stats) وتفاصيل درس واحد (stats/<id>) بأعداد ونسب مجمّعة، وقسم «الطلاب» لتقدّم كل طالب.
export default function StatsView({ lessonId }) {
  const { v, go } = useContext(UiContext);
  const active = v === 'stats' || !!lessonId;
  const [seg, setSeg] = useState('lessons'); // lessons | students (في الملخّص فقط)
  const [days, setDays] = useState(30);
  const [cat, setCat] = useState('');
  const [all, setAll] = useState(false); // إظهار الأسئلة التي أُجيبت أقل من 3 مرات
  const [st, setSt] = useState({ key: '', data: null, error: '' });
  const key = (lessonId || '') + '|' + days;

  useEffect(() => {
    if (!active) return;
    let alive = true;
    (lessonId ? loadLessonStats(lessonId, days) : loadOverview(days))
      .then((data) => alive && setSt({ key, data, error: '' }))
      .catch((e) => alive && setSt({ key, data: null, error: statsError(e) }));
    return () => {
      alive = false;
    };
  }, [active, key]);
  useEffect(() => {
    setCat('');
  }, [lessonId]);

  const ready = st.key === key;
  const d = ready ? st.data : null;
  const err = ready ? st.error : '';
  const title = lessonId ? (d && d.lesson ? d.lesson.title : '…') : 'إحصاءات الطلاب';

  const chips = (
    <div className="stc-chips" role="group" aria-label="الفترة">
      {PERIODS.map((p) => (
        <button key={String(p.days)} type="button" className={days === p.days ? 'on' : ''} onClick={() => setDays(p.days)}>{p.label}</button>
      ))}
    </div>
  );

  const summary = d && (
    <div className="stc-boxes">
      <Box label="محاولة" value={d.attempts} c="#1c8fd6" />
      <Box label="طالب" value={d.students} c="#1f8a5b" />
      <Box label="متوسط الدقة" value={d.avg == null ? '—' : d.avg + '%'} c="#d89b00" />
    </div>
  );

  let body;
  if (err) body = <div className="card stc-err">{err}</div>;
  else if (!d) body = <div className="card">جارٍ التحميل…</div>;
  else if (!lessonId) {
    const bars = dailyBars(d.daily);
    body = (
      <>
        {summary}
        <div className="card">
          <b className="stc-h">المحاولات في آخر 14 يوماً</b>
          <div className="stc-days" dir="ltr">
            {bars.map((b) => (
              <i key={b.d} title={b.d + ' · ' + b.n} style={{ height: b.h + '%' }} data-n={b.n} />
            ))}
          </div>
        </div>
        <b className="stc-h out">الدروس</b>
        {d.lessons.length === 0 && <div className="card">لا توجد محاولات في هذه الفترة بعد.</div>}
        {d.lessons.map((l) => (
          <button key={l.id} type="button" className="card stc-row" onClick={() => go('stats/' + l.id, { deep: true })}>
            <span className="stc-t">
              <b dir="ltr">{l.label} · {l.title}</b>
              <small>{l.attempts} محاولة · {studentsText(l.students)}</small>
            </span>
            <span className={'stc-pill ' + levelOf(100 - l.avg)}>{l.avg}%</span>
          </button>
        ))}
      </>
    );
  } else {
    const secs = sectionRows(d.sections);
    const qs = hardest(d.questions, { cat, minSeen: all ? 1 : MIN_SEEN });
    const cats = catsOf(d.questions);
    body = (
      <>
        {summary}
        {d.attempts === 0 ? (
          <div className="card">لا توجد محاولات لهذا الدرس في هذه الفترة.</div>
        ) : (
          <>
            {secs.length > 0 && (
              <div className="card">
                <b className="stc-h">نتيجة كل قسم</b>
                {secs.map((s) => (
                  <div className="stc-sec" key={s.k}>
                    <span>{s.name}</span>
                    <span className="stc-bar"><i className={levelOf(100 - s.pct)} style={{ width: s.pct + '%' }} /></span>
                    <b dir="ltr">{s.pct}%</b>
                  </div>
                ))}
              </div>
            )}
            <b className="stc-h out">الأسئلة الأكثر خطأً</b>
            <div className="stc-chips">
              <button type="button" className={cat === '' ? 'on' : ''} onClick={() => setCat('')}>الكل</button>
              {cats.map((c) => (
                <button key={c} type="button" className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{CAT_NAMES[c]}</button>
              ))}
            </div>
            <label className="stc-chk">
              <input type="checkbox" checked={!all} onChange={(e) => setAll(!e.target.checked)} />
              <span>إخفاء ما أُجيب أقل من {MIN_SEEN} مرات (نسبته غير موثوقة)</span>
            </label>
            {qs.length === 0 && <div className="card">لا أسئلة بعدد إجابات كافٍ بعد. جرّب «الكل» أو فترة أطول.</div>}
            {qs.map((q) => (
              <div className="card stc-q" key={q.gid}>
                <span className="stc-t">
                  <b dir="ltr">{q.q}</b>
                  <small>{CAT_NAMES[q.cat] || q.cat} · أُجيب {timesText(q.seen)} · {studentsText(q.students)}</small>
                </span>
                <span className={'stc-pill ' + levelOf(q.wrong_pct)}>{q.wrong_pct}% خطأ</span>
              </div>
            ))}
          </>
        )}
      </>
    );
  }

  const students = !lessonId && seg === 'students';
  return (
    <div id="stv" className="vw">
      <Hero title={title} sig={key + seg}>
        <HeroText badge="للمعلمين" title={title} sub={lessonId ? (d && d.lesson ? d.lesson.label : '') : students ? 'تقدّم كل طالب' : 'نتائج التمارين لكل الطلاب مجمّعة'} />
      </Hero>
      {!lessonId && (
        <div className="stc-chips seg" role="group" aria-label="العرض">
          <button type="button" className={seg === 'lessons' ? 'on' : ''} onClick={() => setSeg('lessons')}>الدروس والأسئلة</button>
          <button type="button" className={seg === 'students' ? 'on' : ''} onClick={() => setSeg('students')}>الطلاب</button>
        </div>
      )}
      {students ? (
        <StudentsList active={active} />
      ) : (
        <>
          {chips}
          {body}
        </>
      )}
    </div>
  );
}
