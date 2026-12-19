import { useEffect, useState } from 'react';
import Sheet from './Sheet.jsx';
import Icon from './Icon.jsx';
import { useLock } from '../lib/LockContext.jsx';
import { copyText } from '../lib/clipboard.js';
import { groupCode } from '../lib/license.js';

const ERRORS = {
  format: 'الرمز غير صحيح أو ناقص. تأكد من لصقه كاملاً.',
  signature: 'الرمز غير صالح (لم يصدر من الجهة المعتمدة).',
  device: 'هذا الرمز مخصّص لجهاز آخر.',
  expired: 'هذا الرمز منتهي الصلاحية.',
};

// نافذة الاشتراك: تظهر عند منع البحث عن طالب ثانٍ (limit/expired) أو من الإعدادات (settings)
export default function LicenseSheet({ open, reason = 'settings', onClose, onToast }) {
  const lock = useLock();
  const [token, setToken] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setToken('');
      setErr('');
    }
  }, [open]);

  const code = lock.deviceCode ? groupCode(lock.deviceCode) : '...';
  const ids = lock.lock.students.map((s) => s.id).join('، ');
  const title = reason === 'settings' ? 'تفعيل الاشتراك' : reason === 'expired' ? 'انتهى الاشتراك' : 'يلزم اشتراك';

  const msg =
    reason === 'bound'
      ? 'هذا الجهاز مرتبط برقم جامعي آخر. للبحث عن علامات طالب آخر فعّل اشتراكاً.'
      : reason === 'limit'
      ? `هذا الجهاز مرتبط بالطالب (${ids}) وهو الحد المسموح حالياً (${lock.plan.limit}). للبحث عن علامات طالب آخر فعّل اشتراكاً.`
      : reason === 'expired'
        ? 'انتهى اشتراكك، فيعمل على هذا الجهاز الطالب الأول فقط. جدّد الاشتراك للبحث عن بقية الطلاب.'
        : 'أدخل رمز الترخيص الذي وصلك لتفعيل الاشتراك على هذا الجهاز.';

  const copy = async () => onToast((await copyText(code)) ? 'تم نسخ رمز الجهاز' : 'تعذّر النسخ');
  const share = async () => {
    const text = `رمز جهازي في علاماتي لايت: ${code}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else await copy();
    } catch {}
  };
  const activate = async () => {
    setBusy(true);
    const r = await lock.activate(token);
    setBusy(false);
    if (!r.ok) return setErr(ERRORS[r.reason] || ERRORS.format);
    onToast(`تم تفعيل الاشتراك: حتى ${r.license.max} ${r.license.max === 1 ? 'طالب' : 'طلاب'}`);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="sheet-msg">{msg}</p>
      <ol className="steps">
        <li>انسخ رمز جهازك وأرسله لمزوّد الخدمة.</li>
        <li>سيصلك رمز ترخيص خاص بهذا الجهاز.</li>
        <li>الصقه في الحقل واضغط «تفعيل».</li>
      </ol>
      <div className="codebox">
        <div>
          <small>رمز الجهاز</small>
          <code dir="ltr">{code}</code>
        </div>
        <button className="iconbtn sm" onClick={copy} aria-label="نسخ رمز الجهاز"><Icon name="copy" size={18} /></button>
        <button className="iconbtn sm" onClick={share} aria-label="مشاركة رمز الجهاز"><Icon name="share" size={18} /></button>
      </div>
      <label className="sr" htmlFor="lic">رمز الترخيص</label>
      <textarea
        id="lic"
        className="licinput"
        dir="ltr"
        rows={3}
        placeholder="AL1...."
        value={token}
        onChange={(e) => {
          setToken(e.target.value);
          setErr('');
        }}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={!!err}
        aria-describedby={err ? 'lic-err' : undefined}
      />
      {err && <p className="lic-err" id="lic-err" role="alert">{err}</p>}
      <div className="sheet-actions">
        <button className="primary" onClick={activate} disabled={busy || !token.trim()}>{busy ? 'جاري التحقق...' : 'تفعيل'}</button>
      </div>
    </Sheet>
  );
}
