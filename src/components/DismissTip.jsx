import { useState } from 'react';

// تلميح يُغلق بزر ✕ ولا يعود على هذا الجهاز
export default function DismissTip({ id, children }) {
  const key = 'kalima:tip:' + id;
  const [shown, setShown] = useState(() => {
    try {
      return !localStorage.getItem(key);
    } catch {
      return true;
    }
  });
  if (!shown) return null;
  return (
    <div className="tip dtip">
      <span>{children}</span>
      <button
        type="button"
        aria-label="إغلاق التلميح"
        onClick={() => {
          try {
            localStorage.setItem(key, '1');
          } catch {}
          setShown(false);
        }}
      >
        ✕
      </button>
    </div>
  );
}
