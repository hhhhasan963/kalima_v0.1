import { useEffect, useRef, useState } from 'react';

// السحب للأسفل من أعلى الصفحة لتحديث النتيجة (على شاشات اللمس). يرجع مقدار السحب (0..110).
export function usePullToRefresh(onRefresh, enabled) {
  const [pull, setPull] = useState(0);
  const st = useRef({ y0: null, active: false, pull: 0 });
  const cb = useRef(onRefresh);
  cb.current = onRefresh;

  useEffect(() => {
    if (!enabled) return undefined;
    const s = st.current;
    const reset = () => {
      s.y0 = null;
      s.active = false;
      s.pull = 0;
      setPull(0);
    };
    const start = (e) => {
      if (e.touches.length === 1 && window.scrollY <= 0) s.y0 = e.touches[0].clientY;
      else s.y0 = null;
    };
    const move = (e) => {
      if (s.y0 == null) return;
      const dy = e.touches[0].clientY - s.y0;
      if (dy > 8 && window.scrollY <= 0) {
        s.active = true;
        s.pull = Math.min(110, dy * 0.5);
        setPull(s.pull);
      } else if (dy <= 0 && s.active) {
        s.active = false;
        s.pull = 0;
        setPull(0);
      }
    };
    const end = () => {
      const fire = s.active && s.pull >= 60;
      reset();
      if (fire) cb.current();
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', reset);
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', reset);
      reset();
    };
  }, [enabled]);
  return pull;
}
