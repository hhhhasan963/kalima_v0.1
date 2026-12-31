import { useEffect, useRef, useState } from 'react';

const TRIGGER = 80; // مسافة السحب اللازمة (px)

// السحب للأسفل من أعلى الصفحة. لا يعمل أثناء الكتابة أو في نموذج مفتوح حتى لا يضيع ما كُتب
export function usePullRefresh(enabled, onRefresh) {
  const [pull, setPull] = useState(0);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;
  useEffect(() => {
    if (!enabled) return undefined;
    let start = null;
    let dist = 0;
    const busyForm = () => [...document.querySelectorAll('textarea, input[type="datetime-local"]')].some((e) => e.offsetParent);
    const down = (e) => {
      const t = e.touches[0];
      const blocked = window.scrollY > 0 || e.touches.length > 1 || e.target.closest('input, select, textarea, [role="dialog"]') || busyForm();
      start = blocked ? null : { x: t.clientX, y: t.clientY };
      dist = 0;
    };
    const move = (e) => {
      if (!start) return;
      const t = e.touches[0];
      const dy = t.clientY - start.y;
      dist = dy > 0 && dy > Math.abs(t.clientX - start.x) * 1.5 && window.scrollY <= 0 ? dy : 0;
      setPull(Math.min(dist, TRIGGER + 30));
    };
    const up = () => {
      if (start && dist >= TRIGGER) cb.current();
      start = null;
      dist = 0;
      setPull(0);
    };
    const opts = { passive: true };
    window.addEventListener('touchstart', down, opts);
    window.addEventListener('touchmove', move, opts);
    window.addEventListener('touchend', up, opts);
    window.addEventListener('touchcancel', up, opts);
    const root = document.documentElement;
    root.style.overscrollBehaviorY = 'contain';
    return () => {
      window.removeEventListener('touchstart', down);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', up);
      window.removeEventListener('touchcancel', up);
      root.style.overscrollBehaviorY = '';
      setPull(0);
    };
  }, [enabled]);
  return { pull, ready: pull >= TRIGGER };
}
