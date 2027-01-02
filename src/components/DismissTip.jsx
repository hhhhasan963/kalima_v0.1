import { useEffect, useState } from 'react';

// تلميح يُغلق بزر ✕ ولا يعود على هذا الجهاز
export default function DismissTip({ id, children }) {
  const key = 'kalima:tip:' + id;
  const read = () => {
    try {
      return !localStorage.getItem(key);
    } catch {
      return true;
    }
  };
  const [shown, setShown] = useState(read);
  useEffect(() => {
    const again = () => setShown(read());
    window.addEventListener('kalima:tips', again); // «إظهار التلميحات» من الإعدادات
    return () => window.removeEventListener('kalima:tips', again);
  }, []);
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

export function restoreTips() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('kalima:tip:'))
      .forEach((k) => localStorage.removeItem(k));
  } catch {}
  window.dispatchEvent(new Event('kalima:tips'));
}
