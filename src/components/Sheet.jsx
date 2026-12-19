import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { pushBack } from '../lib/backStack.js';
import { useModal } from '../hooks/useModal.js';
import Icon from './Icon.jsx';

// نافذة سفلية (على الشاشات الكبيرة تظهر في الوسط). زر الرجوع في أندرويد وEsc يغلقانها.
// إمكانية الوصول: role=dialog + عنوان مرتبط + تركيز العنوان عند الفتح + حبس Tab + تعطيل الخلفية.
export default function Sheet({ open, onClose, title, children }) {
  const close = useRef(onClose);
  close.current = onClose;
  const box = useRef(null);
  const titleId = useId();
  useModal(open, box);

  useEffect(() => {
    if (!open) return undefined;
    const html = document.documentElement;
    const prev = [html.style.overflow, document.body.style.overflow];
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    const off = pushBack(() => close.current());
    const key = (e) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', key);
    return () => {
      html.style.overflow = prev[0];
      document.body.style.overflow = prev[1];
      off();
      window.removeEventListener('keydown', key);
    };
  }, [open]);

  if (!open) return null;
  // نرسمها في body كي لا تحبسها طبقات الصفحة (الشريط السفلي يظهر فوقها لولا ذلك)
  return createPortal(
    <div className="sheet-wrap" onClick={onClose}>
      <div className="sheet" ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()}>
        <div className="grab" aria-hidden="true" />
        <div className="sheet-head">
          <h3 id={titleId} tabIndex={-1} data-autofocus>{title}</h3>
          <button className="iconbtn sm" onClick={onClose} aria-label="إغلاق"><Icon name="x" size={18} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

// نافذة تأكيد
export function ConfirmSheet({ open, title, message, confirmLabel, onConfirm, onClose }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="sheet-msg">{message}</p>
      <div className="sheet-actions">
        <button className="primary danger" onClick={onConfirm}>{confirmLabel}</button>
        <button className="ghost" onClick={onClose}>إلغاء</button>
      </div>
    </Sheet>
  );
}
