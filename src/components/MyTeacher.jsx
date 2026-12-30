import { useContext, useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth.jsx';
import { useStore } from '../hooks/useStore.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import { UiContext } from './Hero.jsx';
import { call, joinError } from '../lib/teacherApi.js';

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
  const find = () =>
    run(async () => {
      const r = await call('teacher_by_code', { p_code: code });
      if (r.ok) setFound(r.name);
      else setMsg(joinError(r.error));
    });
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
            <input dir="ltr" maxLength={6} autoCapitalize="characters" placeholder="رمز المعلم" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().trim())} />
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
