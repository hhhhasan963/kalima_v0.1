import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { setBackClose } from '../lib/backClose.js';

// نافذة تعديل: تُغلق بزر الرجوع أو بالضغط خارجها
export default function Modal({ title, onClose, children }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    setBackClose(() => close.current());
    return () => setBackClose(null);
  }, []);
  return createPortal(
    <div className="rps" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="card rps-box mdl" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        {children}
        <button type="button" className="btn" id="mdlx" onClick={onClose}>إغلاق</button>
      </div>
    </div>,
    document.body
  );
}
