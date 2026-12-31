import { useContext, useEffect, useState } from 'react';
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

  const load = () => call('my_teacher').then(setMine).catch(() => {});
  useEffect(() => {
    if (active && v === 'me') load();
  }, [active, v]);
  if (!active) return null;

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
    else setMsg(joinError(r.error));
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
      else setMsg(joinError(r.error));
    });

  return (
    <>
      {scanning && <ScanOverlay onText={scanned} onClose={() => setScanning(false)} />}
      <p className="sec">معلمي</p>
      <div className="card dacc" id="myteacher">
        <b>{mine ? mine.name : '…'}</b>
        {!form && (
          <>
            <button type="button" className="btn" onClick={() => setForm(true)}>{mine?.chosen ? 'تغيير المعلم' : 'إدخال رمز المعلم'}</button>
            {mine?.chosen && (
              <button type="button" className="nm-edit" disabled={busy} onClick={() => run(async () => { await call('leave_teacher'); await changed(); })}>ترك هذا المعلم</button>
            )}
          </>
        )}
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
        {msg && <small role="alert" className="dacc-err">{msg}</small>}
      </div>
    </>
  );
}
