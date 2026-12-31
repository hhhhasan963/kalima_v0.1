import { useEffect, useRef, useState } from 'react';
import { countMs, countValue } from '../lib/motion.js';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// يعرض الرقم تصاعدياً عند تغيّره.
// active=false: لا يتحرّك وهو مخفي، فيبقى الرقم القديم ليُرى الارتفاع عند العودة إلى الشاشة.
// from: بداية العدّ عند أول ظهور (مثلاً 0 في شاشة النتيجة)؛ الافتراضي القيمة نفسها بلا حركة.
export function useCountUp(value, { active = true, from } = {}) {
  const [shown, setShown] = useState(from ?? value);
  const raf = useRef(0);
  useEffect(() => {
    if (!active) return undefined;
    const a = shown;
    if (a === value) return undefined;
    if (value < a || reduced()) {
      setShown(value); // الإنقاص (مسح التقدّم) أو تقليل الحركة: فوراً
      return undefined;
    }
    const ms = countMs(a, value);
    const t0 = performance.now();
    const step = (t) => {
      const k = (t - t0) / ms;
      setShown(countValue(a, value, k));
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
    // shown عمداً خارج الاعتماديات: نريد البدء من آخر قيمة معروضة لحظة تغيّر الهدف أو الظهور
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, active]);
  return shown;
}
