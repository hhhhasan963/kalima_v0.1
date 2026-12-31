import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { setBackClose } from '../lib/backClose.js';
import { decodeFrom } from '../lib/scanQr.js';

// شاشة المسح بالكاميرا. تتوقف الكاميرا عند الإغلاق أو خروج التطبيق إلى الخلفية
export default function ScanOverlay({ onText, onClose }) {
  const video = useRef(null);
  const [msg, setMsg] = useState('وجّه الكاميرا نحو رمز المعلم');
  const cb = useRef({ onText, onClose });
  cb.current = { onText, onClose };

  useEffect(() => {
    let alive = true;
    let stream = null;
    let timer = 0;
    const canvas = document.createElement('canvas');
    const tick = async () => {
      const v = video.current;
      if (!alive || !v) return;
      try {
        const text = v.videoWidth ? await decodeFrom(v, v.videoWidth, v.videoHeight, 640, canvas) : null;
        if (!alive) return;
        if (text) {
          if (cb.current.onText(text)) return;
          setMsg('هذا ليس رمز معلم من كلمة');
        }
      } catch {
        setMsg('تعذّرت القراءة. اكتب الرمز بدلاً من المسح.');
        return;
      }
      timer = setTimeout(tick, 200);
    };
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((s) => {
        if (!alive) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        video.current.srcObject = s;
        video.current.play().catch(() => {});
        tick();
      })
      .catch((e) => alive && setMsg(e?.name === 'NotAllowedError' ? 'اسمح للتطبيق باستعمال الكاميرا من إعدادات الهاتف، أو اكتب الرمز.' : 'تعذّر فتح الكاميرا. اكتب الرمز.'));
    const hide = () => document.visibilityState === 'hidden' && cb.current.onClose();
    document.addEventListener('visibilitychange', hide);
    setBackClose(() => cb.current.onClose());
    return () => {
      alive = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      document.removeEventListener('visibilitychange', hide);
      setBackClose(null);
    };
  }, []);

  return createPortal(
    <div className="rps scan" role="dialog" aria-modal="true" aria-label="مسح رمز المعلم">
      <div className="scan-view">
        <video ref={video} playsInline muted />
        <i />
      </div>
      <p role="status">{msg}</p>
      <button type="button" className="btn" id="scanx" onClick={onClose}>إلغاء</button>
    </div>,
    document.body
  );
}
