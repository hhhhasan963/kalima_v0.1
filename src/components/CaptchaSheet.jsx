import { useEffect, useRef, useState } from 'react';
import { TURNSTILE_SITE_KEY } from '../data/config.js';
import Sheet from './Sheet.jsx';

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading = null;
const loadScript = () =>
  (loading ??= new Promise((resolve, reject) => {
    if (window.turnstile) return resolve();
    const s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error('captcha script'));
    };
    document.head.appendChild(s);
  }));

function Widget({ onToken }) {
  const box = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let id = null;
    let dead = false;
    loadScript()
      .then(() => {
        if (dead || !box.current) return;
        id = window.turnstile.render(box.current, {
          sitekey: TURNSTILE_SITE_KEY,
          language: 'ar',
          callback: (t) => onToken(t),
          'error-callback': () => setFailed(true),
        });
      })
      .catch(() => setFailed(true));
    return () => {
      dead = true;
      try {
        if (id !== null) window.turnstile.remove(id);
      } catch {}
    };
  }, [onToken]);
  return (
    <>
      <div ref={box} style={{ display: 'grid', placeItems: 'center', minHeight: 70 }} />
      {failed && <p className="sheet-msg">تعذّر تحميل التحقق. تأكد من الاتصال ثم أعد المحاولة.</p>}
    </>
  );
}

// تحقق «أنت لست روبوتاً» عند كثرة التسجيل من نفس الشبكة
export default function CaptchaSheet({ open, onToken, onClose }) {
  return (
    <Sheet open={open} onClose={onClose} title="تحقق سريع">
      <p className="sheet-msg">تم تسجيل عدة أجهزة من هذه الشبكة، أكمل التحقق لمتابعة الربط.</p>
      {TURNSTILE_SITE_KEY ? <Widget onToken={onToken} /> : <p className="sheet-msg">التحقق غير مفعّل بعد، حاول لاحقاً.</p>}
      <div className="sheet-actions">
        <button className="ghost" onClick={onClose}>إلغاء</button>
      </div>
    </Sheet>
  );
}
