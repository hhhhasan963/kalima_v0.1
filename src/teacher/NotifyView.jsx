import { useContext, useEffect, useRef, useState } from 'react';
import Hero, { HeroText, UiContext } from '../components/Hero.jsx';
import { cancelPush, pushLog, pushStats, sendPush } from '../lib/notify.js';
import { listUsers } from '../lib/usersApi.js';
import { userName } from '../lib/usersView.js';
import { CATS, catOf } from '../lib/pushCats.js';

const fmt = (iso) => new Date(iso).toLocaleString('ar-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });
// قيمة حقل datetime-local بتوقيت الجهاز
const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const nextHour = () => {
  const d = new Date(Date.now() + 36e5);
  d.setMinutes(0, 0, 0);
  return local(d);
};
const STATUS = { sent: 'أُرسل', scheduled: 'مجدول', sending: 'قيد الإرسال', failed: 'فشل', cancelled: 'ملغى' };

// الإشعارات: إرسال فوري أو مجدول لكل الطلاب أو لمحددين، مع عدّاد الأجهزة وسجل الإرسال
export default function NotifyView({ preset, onUsed }) {
  const { v } = useContext(UiContext);
  const active = v === 'notify';
  const [users, setUsers] = useState([]);
  const [log, setLog] = useState(null);
  const [logErr, setLogErr] = useState('');
  const [cat, setCat] = useState('announce');
  const [logCat, setLogCat] = useState('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [all, setAll] = useState(true);
  const [picked, setPicked] = useState([]);
  const [later, setLater] = useState(false);
  const [at, setAt] = useState(nextHour);
  const [stats, setStats] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const loaded = useRef(false);

  const loadLog = () =>
    pushLog()
      .then((r) => {
        setLog(r);
        setLogErr('');
      })
      .catch(() => setLogErr('تعذّر تحميل السجل. شغّل supabase/push-v2.sql في قاعدة البيانات.'));

  useEffect(() => {
    if (!active || loaded.current) return;
    loaded.current = true;
    listUsers()
      .then((l) => setUsers((l || []).filter((u) => !u.isTeacher)))
      .catch(() => {});
    loadLog();
  }, [active]);

  // رسالة جاهزة قادمة من «تحتاج متابعة»
  useEffect(() => {
    if (!preset) return;
    setTitle(preset.title);
    setBody(preset.body);
    setAll(false);
    setPicked(preset.ids);
    setConfirm(false);
    setMsg('');
    onUsed && onUsed();
  }, [preset]);

  // عدّاد الأجهزة (بعد توقف التغيير نصف ثانية)
  const key = all ? 'all' : picked.join(',');
  useEffect(() => {
    if (!active) return;
    if (!all && !picked.length) return setStats({ devices: 0, users: 0, students: 0 });
    let dead = false;
    const t = setTimeout(() => {
      pushStats(all ? null : picked, cat)
        .then((s) => !dead && setStats(s && typeof s.devices === 'number' ? s : null))
        .catch(() => !dead && setStats(null));
    }, 400);
    return () => {
      dead = true;
      clearTimeout(t);
    };
  }, [active, key, cat]);

  const when = later ? new Date(at) : null;
  const badTime = later && !(when.getTime() > Date.now() + 60_000);
  const valid = title.trim() && body.trim() && (all || picked.length) && !badTime;
  const noDevices = stats && stats.devices === 0;

  const send = async () => {
    if (!confirm) return setConfirm(true);
    setConfirm(false);
    setBusy(true);
    setMsg('');
    try {
      const r = await sendPush({ title: title.trim(), body: body.trim(), userIds: all ? null : picked, category: cat, scheduledFor: when ? when.toISOString() : undefined });
      if (r.scheduled) setMsg('تمت الجدولة. يُرسل في الموعد تلقائياً.');
      else setMsg(r.total ? `أُرسل إلى ${r.sent} من ${r.total} جهازاً.` : 'لا يوجد جهاز مسجّل للإشعارات بين المستلمين.');
      setTitle('');
      setBody('');
      loadLog();
    } catch {
      setMsg('تعذّر الإرسال. تأكد من نشر دالة send-push ومن الاتصال.');
    }
    setBusy(false);
  };

  const cancel = async (id) => {
    try {
      await cancelPush(id);
    } catch {
      setMsg('تعذّر الإلغاء.');
    }
    loadLog();
  };

  return (
    <div id="nfv" className="vw">
      <Hero title="الإشعارات" sig="notify">
        <HeroText badge="للمعلمين" title="الإشعارات" sub="إرسال فوري أو مجدول للطلاب" />
      </Hero>

      <div className="card nf-form">
        <div className="nbx-chips" role="radiogroup" aria-label="تصنيف الإشعار">
          {CATS.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={cat === c.id} aria-selected={cat === c.id} onClick={() => setCat(c.id)}>
              {c.emoji} {c.label}
            </button>
          ))}
        </div>
        <small className="nbx-h">{catOf(cat).hint}{cat === 'urgent' ? '' : '. من كتم هذا التصنيف من الطلاب لا يصله.'}</small>
        <input placeholder="العنوان" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="العنوان" />
        <textarea placeholder="نص الإشعار" rows={3} maxLength={200} value={body} onChange={(e) => setBody(e.target.value)} aria-label="نص الإشعار" />
        <label><input type="radio" checked={all} onChange={() => setAll(true)} /> جميع الطلاب</label>
        <label><input type="radio" checked={!all} onChange={() => setAll(false)} /> طلاب محددون ({picked.length})</label>
        {!all && (
          <div className="nf-list">
            {users.map((u) => (
              <label key={u.id}>
                <input type="checkbox" checked={picked.includes(u.id)} onChange={() => setPicked((p) => (p.includes(u.id) ? p.filter((x) => x !== u.id) : [...p, u.id]))} /> {userName(u)}
              </label>
            ))}
          </div>
        )}
        <p className={'nf-count' + (noDevices ? ' zero' : '')} role="status">
          {stats === null
            ? 'تعذّر حساب الأجهزة.'
            : stats.devices === 0
              ? 'لا يوجد أي جهاز مسجّل بين المستلمين، فلن يصل الإشعار لأحد.'
              : `سيصل إلى ${stats.devices} جهازاً (${stats.users} من ${stats.students} طالباً). الباقون لم يسجّلوا الدخول على أندرويد بعد التحديث.`}
        </p>
        <label><input type="checkbox" checked={later} onChange={(e) => setLater(e.target.checked)} /> جدولة لوقت لاحق</label>
        {later && (
          <>
            <input type="datetime-local" value={at} min={local(new Date())} onChange={(e) => setAt(e.target.value)} aria-label="موعد الإرسال" />
            {badTime && <p className="nf-count zero">اختر موعداً بعد أكثر من دقيقة من الآن.</p>}
          </>
        )}
        <button type="button" className="btn p" disabled={!valid || busy || (!later && noDevices)} onClick={send}>
          {busy ? 'لحظة…' : confirm ? 'اضغط مرة ثانية للتأكيد' : later ? 'جدولة' : 'إرسال الآن'}
        </button>
        {msg && <p role="status">{msg}</p>}
      </div>

      <h3 className="stc-h">سجل الإشعارات</h3>
      <div className="nbx-chips" role="tablist" aria-label="فلترة السجل">
        <button type="button" role="tab" aria-selected={logCat === 'all'} onClick={() => setLogCat('all')}>الكل</button>
        {CATS.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={logCat === c.id} onClick={() => setLogCat(c.id)}>{c.emoji} {c.label}</button>
        ))}
      </div>
      {logErr && <div className="card stc-err">{logErr}</div>}
      {!logErr && !log && <div className="card">جارٍ التحميل…</div>}
      {log && log.length === 0 && <div className="card">لا يوجد إشعارات مُرسلة بعد.</div>}
      <div className="nf-log">
        {(log || []).filter((n) => logCat === 'all' || n.category === logCat).map((n) => (
          <div key={n.id} className="card nf-item">
            <b>{n.title}</b>
            <p>{n.body}</p>
            <div className="nf-meta">
              <span>{catOf(n.category).emoji} {catOf(n.category).label}</span>
              <span className={'nf-st ' + n.status}>{STATUS[n.status] || n.status}</span>
              <span>{n.status === 'scheduled' ? 'يُرسل ' + fmt(n.scheduled_for) : fmt(n.sent_at || n.created_at)}</span>
              {n.status === 'sent' && <span>وصل إلى {n.sent} من {n.total} جهازاً</span>}
              <span>{n.picked ? `${n.picked} طلاب محددون` : 'جميع الطلاب'}</span>
              {n.status === 'scheduled' && <button type="button" className="btn" onClick={() => cancel(n.id)}>إلغاء</button>}
            </div>
          </div>
        ))}
      </div>
      {log && <button type="button" className="btn" onClick={loadLog}>تحديث السجل</button>}
    </div>
  );
}
