import { useContext, useEffect, useRef, useState } from 'react';
import { useFx } from '../hooks/useFx.jsx';
import { movedNote } from '../lib/movedNote.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useStore } from '../hooks/useStore.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import { UiContext } from './Hero.jsx';
import { call, joinError } from '../lib/teacherApi.js';
import { canScan, decodeFile } from '../lib/scanQr.js';
import ScanOverlay from './ScanOverlay.jsx';
import { parseQr } from '../lib/teacherQr.js';

// «معلمي» في «ملفي»: الربط برمز المعلم، مع تأكيد اسمه قبل الربط
export default function MyTeacher() {
  const { user, guest, preview } = useAuth();
  const { S, patch, flush } = useStore();
  const { reload } = useLessons();
  const { v } = useContext(UiContext);
  const { toast } = useFx();
  const [mine, setMine] = useState(null);
  const [form, setForm] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [found, setFound] = useState(null); // اسم المعلم بانتظار التأكيد
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  useEffect(() => setScanning(false), [v]);
  const active = !!user && !guest && !preview;
  const [sure, setSure] = useState(false);

  // نتذكر آخر معلم اختاره الطالب وصفه، فإن أعاده الخادم إلى «كلمة» بعد تغيّر الصف نوضّح السبب
  const memo = 'kalima:teacher:last:' + user?.id;
  const [moved, setMoved] = useState('');
  const load = () =>
    call('my_teacher')
      .then((t) => {
        setMine(t);
        let last = null;
        try {
          last = JSON.parse(localStorage.getItem(memo));
        } catch {}
        const note = movedNote(last, t, S.grade);
        if (note) {
          setMoved(note);
          toast(note, 5000);
        }
        try {
          if (t?.chosen) localStorage.setItem(memo, JSON.stringify({ name: t.name, grade: S.grade }));
          else localStorage.removeItem(memo);
        } catch {}
      })
      .catch(() => {});
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    // بعد أن يثبّت الخادم الصف الجديد
    const again = () => loadRef.current();
    window.addEventListener('kalima:grade-synced', again);
    return () => window.removeEventListener('kalima:grade-synced', again);
  }, []);
  useEffect(() => {
    if (active && v === 'me') load();
  }, [active, v]);
  // الزائر يتبع «كلمة» ولا يرتبط بمعلم
  if (!active)
    return (
      <div className="st-row">
        <span className="st-main"><small>المعلم</small><b>كلمة</b></span>
      </div>
    );

  const run = async (fn) => {
    setBusy(true);
    setMsg('');
    try {
      await fn();
    } catch {
      setMsg('تعذّر الاتصال. حاول مرة أخرى.');
    }
    setBusy(false);
  };
  const close = () => {
    setForm(false);
    setFound(null);
    setCode('');
  };
  const changed = async () => {
    close();
    await load();
    reload();
  };
  const lookup = async (c) => {
    const r = await call('teacher_by_code', { p_code: c });
    if (r.ok) setFound(r.name);
    else setMsg(joinError(r));
  };
  const find = () => run(() => lookup(code));
  // المسح لا يربط مباشرة: يظهر اسم المعلم للتأكيد. يعيد true إن كان رمز معلم
  const scanned = (text) => {
    const c = parseQr(text);
    if (!c) return false;
    setScanning(false);
    setCode(c);
    run(() => lookup(c));
    return true;
  };
  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    run(async () => {
      const c = parseQr(await decodeFile(file).catch(() => null));
      if (!c) return setMsg('لم أجد رمز معلم في هذه الصورة.');
      setCode(c);
      await lookup(c);
    });
  };
  const join = () =>
    run(async () => {
      if (!S.name) patch({ name: name.trim() });
      await flush(); // ليرى المعلم الاسم
      const r = await call('join_teacher', { p_code: code });
      if (r.ok) await changed();
      else setMsg(joinError(r));
    });

  return (
    <>
      {scanning && <ScanOverlay onText={scanned} onClose={() => setScanning(false)} />}
      <div className="mt-box" id="myteacher">
        <div className="st-row">
          <span className="st-main">
            <small>المعلم</small>
            <b>{!mine ? '…' : mine.chosen ? mine.name : 'كلمة'}</b>
          </span>
          {!form && mine && (
            <span className="mt-a">
              <button type="button" className="nm-edit" id="tadd" onClick={() => setForm(true)}>{mine.chosen ? 'تغيير' : 'إضافة معلم'}</button>
              {mine.chosen && (
                <button
                  type="button"
                  className="nm-edit"
                  id="tdel"
                  disabled={busy}
                  onClick={() => (sure ? run(async () => { await call('leave_teacher'); localStorage.removeItem(memo); setSure(false); await changed(); }) : setSure(true))}
                >
                  {sure ? 'تأكيد الحذف' : 'حذف'}
                </button>
              )}
            </span>
          )}
        </div>
        {form && !found && (
          <>
            {canScan && <button type="button" className="btn p" id="scanqr" disabled={busy} onClick={() => { setMsg(''); setScanning(true); }}>📷 امسح رمز المعلم</button>}
            <label className="btn filebtn">
              🖼️ اختر صورة الرمز
              <input type="file" accept="image/*" id="qrfile" onChange={pick} />
            </label>
            <input dir="ltr" maxLength={6} autoCapitalize="characters" placeholder="أو اكتب الرمز" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().trim())} />
            <button type="button" className="btn p" disabled={busy || code.length < 6} onClick={find}>بحث</button>
          </>
        )}
        {found && (
          <>
            <small>المعلم: <b>{found}</b>. سيرى اسمك وتقدّمك ونتائجك، دون بريدك.</small>
            {!S.name && <input maxLength={20} placeholder="اكتب اسمك" value={name} onChange={(e) => setName(e.target.value)} />}
            <button type="button" className="btn p" disabled={busy || (!S.name && !name.trim())} onClick={join}>تأكيد الربط</button>
          </>
        )}
        {form && <button type="button" className="btn" onClick={close}>إلغاء</button>}
        {moved && <small role="status">{moved}</small>}
        {msg && <small role="alert" className="dacc-err">{msg}</small>}
      </div>
    </>
  );
}
