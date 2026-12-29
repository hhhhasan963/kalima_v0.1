import { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../hooks/useAuth.jsx';

const wait = 'انتظر دقيقة ثم أعد المحاولة.';
const sendError = (e) => (e.status === 429 ? 'طلبت رموزاً كثيرة. ' + wait : 'تعذّر إرسال الرمز. تأكد من الاتصال.');

// حذف الحساب: البريد وكلمة السر ← رمز على البريد ← الحذف (الخادم يشترط رمزاً حديثاً)
export default function DeleteAccount() {
  const { user, signOut } = useAuth();
  const [step, setStep] = useState('closed'); // closed | login | code
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setStep('closed');
    setEmail('');
    setPassword('');
    setCode('');
    setMsg('');
  };
  const run = async (fn) => {
    setBusy(true);
    setMsg('');
    try {
      await fn();
    } catch {
      setMsg('تعذّر تنفيذ الطلب. تأكد من الاتصال.');
    }
    setBusy(false);
  };

  const sendCode = () =>
    run(async () => {
      const mail = email.trim().toLowerCase();
      // لا نسجّل الدخول ببريد آخر حتى لا يتبدّل الحساب
      if (mail !== (user.email || '').toLowerCase()) return setMsg('هذا ليس بريد الحساب الحالي.');
      const a = await supabase.auth.signInWithPassword({ email: mail, password });
      if (a.error) return setMsg(a.error.status === 400 ? 'كلمة السر غير صحيحة.' : 'تعذّر التحقق. ' + wait);
      const b = await supabase.auth.signInWithOtp({ email: mail, options: { shouldCreateUser: false } });
      if (b.error) return setMsg(sendError(b.error));
      setPassword('');
      setStep('code');
    });

  const remove = () =>
    run(async () => {
      const v = await supabase.auth.verifyOtp({ email: user.email, token: code.trim(), type: 'email' });
      if (v.error) return setMsg('الرمز غير صحيح أو انتهت صلاحيته.');
      const { error } = await supabase.rpc('delete_my_account');
      if (error) return setMsg(/معلم/.test(error.message) ? error.message : 'تعذّر حذف الحساب. حاول لاحقاً.');
      const uid = user.id;
      await signOut();
      Object.keys(localStorage)
        .filter((k) => k.includes(uid))
        .forEach((k) => localStorage.removeItem(k));
    });

  if (step === 'closed')
    return (
      <button type="button" className="st-danger" id="delacc" onClick={() => setStep('login')}>
        حذف الحساب
      </button>
    );

  return (
    <div className="card dacc">
      <b>حذف الحساب نهائياً</b>
      <small>يُحذف حسابك وتقدّمك ونتائجك، ولا يمكن التراجع.</small>
      {step === 'login' ? (
        <>
          <input type="email" dir="ltr" autoComplete="off" placeholder="البريد الإلكتروني" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input type="password" dir="ltr" autoComplete="current-password" placeholder="كلمة السر" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="btn p" disabled={busy || !email || !password} onClick={sendCode}>
            {busy ? 'جارٍ التحقق…' : 'أرسل رمز التأكيد'}
          </button>
        </>
      ) : (
        <>
          <small>أرسلنا رمزاً إلى بريدك.</small>
          <input inputMode="numeric" dir="ltr" autoComplete="one-time-code" maxLength={10} placeholder="رمز التأكيد" value={code} onChange={(e) => setCode(e.target.value)} />
          <button type="button" className="btn del" disabled={busy || code.trim().length < 6} onClick={remove}>
            {busy ? 'جارٍ الحذف…' : 'احذف حسابي نهائياً'}
          </button>
        </>
      )}
      {msg && <small role="alert" className="dacc-err">{msg}</small>}
      <button type="button" className="btn" disabled={busy} onClick={close}>إلغاء</button>
    </div>
  );
}
