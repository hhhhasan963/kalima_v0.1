import { useState } from 'react';
import { sendPush } from '../lib/notify.js';
import { userName } from '../lib/usersView.js';

// إرسال إشعار فوري لكل الطلاب أو لمن يختارهم المعلم
export default function NotifyCard({ users }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [all, setAll] = useState(true);
  const [picked, setPicked] = useState([]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const valid = title.trim() && body.trim() && (all || picked.length);

  const send = async () => {
    if (!confirm) return setConfirm(true);
    setConfirm(false);
    setBusy(true);
    setMsg('');
    try {
      const r = await sendPush({ title: title.trim(), body: body.trim(), userIds: all ? null : picked });
      setMsg(r.total ? `أُرسل إلى ${r.sent} من ${r.total} جهازاً.` : 'لا يوجد جهاز مسجّل للإشعارات بين المستلمين.');
    } catch {
      setMsg('تعذّر الإرسال. تأكد من نشر دالة send-push ومن الاتصال.');
    }
    setBusy(false);
  };

  if (!open) return <button type="button" className="btn p" onClick={() => setOpen(true)}>🔔 إرسال إشعار</button>;
  return (
    <div className="card notify">
      <input placeholder="العنوان" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="العنوان" />
      <textarea placeholder="نص الإشعار" rows={3} maxLength={200} value={body} onChange={(e) => setBody(e.target.value)} aria-label="نص الإشعار" />
      <label><input type="radio" checked={all} onChange={() => setAll(true)} /> جميع الطلاب</label>
      <label><input type="radio" checked={!all} onChange={() => setAll(false)} /> طلاب محددون ({picked.length})</label>
      {!all && (
        <div className="notify-list">
          {users.map((u) => (
            <label key={u.id}>
              <input type="checkbox" checked={picked.includes(u.id)} onChange={() => setPicked((p) => (p.includes(u.id) ? p.filter((x) => x !== u.id) : [...p, u.id]))} /> {userName(u)}
            </label>
          ))}
        </div>
      )}
      <button type="button" className="btn p" disabled={!valid || busy} onClick={send}>
        {busy ? 'لحظة…' : confirm ? 'اضغط مرة ثانية للتأكيد' : 'إرسال'}
      </button>
      <button type="button" className="btn" onClick={() => setOpen(false)}>إغلاق</button>
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
