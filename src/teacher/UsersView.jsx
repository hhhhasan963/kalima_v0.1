import { GradeManager } from './grades.jsx';
import { useContext, useEffect, useMemo, useState } from 'react';
import Hero, { HeroText, UiContext } from '../components/Hero.jsx';
import { listUsers, removeStudent } from '../lib/usersApi.js';
import { saveTextFile } from '../lib/saveFile.js';
import { levelOf } from '../lib/statsView.js';
import { ago, attention, csvName, filterUsers, needsAttention, reasonTexts, sortUsers, summary, userName, usersCsv, usersError } from '../lib/usersView.js';

const REMINDER = { title: 'كلمة 📚', body: 'اشتقنا لك! ادخل وحقّق هدف اليوم 🔥' };
const SORTS = [['recent', 'الأحدث نشاطاً'], ['joined', 'الأحدث تسجيلاً'], ['avg', 'الأعلى متوسطاً'], ['name', 'الاسم']];

// المستخدمون: بياناتهم، ومنح صلاحية معلم أو سحبها، وحذف مستخدم. (لاحقاً: إدارة الاشتراكات)
export default function UsersView({ onRemind }) {
  const { v, go } = useContext(UiContext);
  const heading = 'طلابي';
  const active = v === 'users';
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [role, setRole] = useState('all');
  const [by, setBy] = useState('recent');
  const [open, setOpen] = useState(null); // معرّف المستخدم المفتوح
  const [confirm, setConfirm] = useState(null); // معرّف المستخدم الذي ننتظر تأكيد حذفه
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  const load = () =>
    listUsers()
      .then((d) => {
        setList(d);
        setErr('');
      })
      .catch((e) => setErr(usersError(e)));
  useEffect(() => {
    if (active) load();
  }, [active]);

  const shown = useMemo(() => (list ? sortUsers(filterUsers(list, { q, role }), by) : []), [list, q, role, by]);
  const sm = list ? summary(list) : null;
  const attn = useMemo(() => (list ? needsAttention(list).length : 0), [list]);
  const roles = [['all', 'الكل'], ['attention', 'تحتاج متابعة' + (attn ? ` (${attn})` : '')]];
  const exportCsv = () => saveTextFile(csvName('users'), usersCsv(shown), 'text/csv;charset=utf-8').catch(() => setMsg('تعذّر حفظ الملف.'));

  const run = async (id, fn, done) => {
    setBusy(id);
    setMsg('');
    try {
      await fn();
      done();
    } catch (e) {
      setMsg(usersError(e));
    }
    setBusy('');
  };

  return (
    <div id="usv" className="vw">
      <Hero title={heading} sig="users">
        <HeroText badge="للمعلمين" title={heading} sub={sm ? `${sm.total} طالباً` : 'طلابك'} />
      </Hero>
      <GradeManager />

      {err && <div className="card stc-err">{err}</div>}
      {!err && !list && <div className="card">جارٍ التحميل…</div>}
      {list && (
        <>
          <input className="usr-q" type="search" placeholder="ابحث بالاسم…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
          <div className="stc-chips" role="group" aria-label="الدور">
            {roles.map(([k, t]) => (
              <button key={k} type="button" className={role === k ? 'on' : ''} onClick={() => setRole(k)}>{t}</button>
            ))}
          </div>
          <div className="usr-x">
            <button type="button" className="btn" disabled={shown.length === 0} onClick={exportCsv}>تصدير CSV ({shown.length})</button>
            {role === 'attention' && shown.length > 0 && (
              <button type="button" className="btn p" onClick={() => onRemind({ ...REMINDER, ids: shown.map((u) => u.id) })}>تذكير لهؤلاء ({shown.length})</button>
            )}
          </div>
          <label className="usr-sort">
            <span>الترتيب</span>
            <select value={by} onChange={(e) => setBy(e.target.value)}>
              {SORTS.map(([k, t]) => (
                <option key={k} value={k}>{t}</option>
              ))}
            </select>
          </label>
          {msg && <div className="card stc-err">{msg}</div>}
          {shown.length === 0 && <div className="card">لا يوجد طلاب مطابقون.</div>}
          {shown.map((u) => {
            const isOpen = open === u.id;
            return (
              <div key={u.id} className={'card usr' + (isOpen ? ' open' : '')}>
                <button type="button" className="usr-h" aria-expanded={isOpen} onClick={() => { setOpen(isOpen ? null : u.id); setConfirm(null); setMsg(''); }}>
                  <span className="usr-av" aria-hidden="true">{userName(u).slice(0, 1).toUpperCase()}</span>
                  <span className="usr-t">
                    <b>{userName(u)}</b>
                    <small>{role === 'attention' ? reasonTexts(u, attention(u)).join(' · ') : 'آخر دخول: ' + ago(u.lastSeen)}</small>
                  </span>
                  <span className="usr-s">
                    {u.avg != null && <span className={'stc-pill ' + levelOf(100 - u.avg)}>{u.avg}%</span>}
                  </span>
                </button>
                {isOpen && (
                  <div className="usr-b">
                    <div className="usr-g">
                      <span><b>{u.xp}</b><small>نقطة</small></span>
                      <span><b>{u.streak}</b><small>أيام متتالية</small></span>
                      <span><b>{u.lessonsDone}</b><small>درس منجز</small></span>
                      <span><b>{u.attempts}</b><small>محاولة</small></span>
                    </div>
                    {!u.confirmed && <small className="usr-n">الحساب غير مؤكَّد بعد.</small>}
                    <div className="usr-a">
                      <button type="button" className="btn" onClick={() => go('student/' + u.id, { deep: true })}>تقدّم الطالب</button>
                      <button type="button" className="btn dng" disabled={busy === u.id} onClick={() => (confirm === u.id ? run(u.id, () => removeStudent(u.id), () => { setConfirm(null); setOpen(null); load(); }) : setConfirm(u.id))}>
                        {confirm === u.id ? 'تأكيد الإزالة' : 'إزالة من طلابي'}
                      </button>
                    </div>
                    {confirm === u.id && <small className="usr-n">يعود الطالب إلى المعلم الافتراضي، ويبقى حسابه وتقدّمه.</small>}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
