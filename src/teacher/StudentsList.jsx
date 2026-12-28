import { useContext, useEffect, useState } from 'react';
import { UiContext } from '../components/Hero.jsx';
import { listUsers } from '../lib/usersApi.js';
import { levelOf } from '../lib/statsView.js';
import { ago, filterUsers, sortUsers, userName, usersError } from '../lib/usersView.js';

// قائمة الطلاب داخل «الإحصاءات»: الأحدث نشاطاً أولاً، ومنها إلى تقدّم كل طالب
export default function StudentsList({ active }) {
  const { go } = useContext(UiContext);
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!active) return;
    let alive = true;
    listUsers()
      .then((d) => alive && (setList(d), setErr('')))
      .catch((e) => alive && setErr(usersError(e)));
    return () => {
      alive = false;
    };
  }, [active]);

  if (err) return <div className="card stc-err">{err}</div>;
  if (!list) return <div className="card">جارٍ التحميل…</div>;
  const shown = sortUsers(filterUsers(list, { q, role: 'students' }), 'recent');
  return (
    <>
      <input className="usr-q" type="search" placeholder="ابحث عن طالب…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
      {shown.length === 0 && <div className="card">لا يوجد طلاب مطابقون.</div>}
      {shown.map((u) => (
        <button key={u.id} type="button" className="card stc-row" onClick={() => go('student/' + u.id, { deep: true })}>
          <span className="stc-t">
            <b>{userName(u)}</b>
            <small>{u.attempts} محاولة · {u.lessonsDone} درس منجز · آخر نشاط {ago(u.lastAttempt || u.lastSeen)}</small>
          </span>
          {u.avg != null ? <span className={'stc-pill ' + levelOf(100 - u.avg)}>{u.avg}%</span> : <span className="stc-pill none">—</span>}
        </button>
      ))}
    </>
  );
}
