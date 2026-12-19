import { useEffect, useRef, useState } from 'react';
import logo from '../assets/logo.png';

// شاشة البداية: الشعار على كامل الصفحة ثم تنتقل إلى الرئيسية.
// duration = مدة العرض بالميلي ثانية (3000 = 3 ثوانٍ).
export default function Splash({ onDone, duration = 3000 }) {
  const [leaving, setLeaving] = useState('');
  const img = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('splashing');
    const boot = document.getElementById('boot');
    const drop = () => boot?.remove();
    img.current?.decode?.().then(drop, drop);
    const start = Math.max(200, duration - 800);
    const move = setTimeout(() => {
      const el = img.current;
      const to = [...document.querySelectorAll('.hero2 .hl, .brand img')].map((x) => x.getBoundingClientRect()).find((r) => r.width > 0 && r.height > 0);
      if (!el || !to) {
        setLeaving(' leaving');
        return;
      }
      const from = el.getBoundingClientRect();
      const x = to.left + to.width / 2 - (from.left + from.width / 2);
      const y = to.top + to.height / 2 - (from.top + from.height / 2);
      el.style.transform = `translate(${x}px, ${y}px) scale(${to.height / from.height})`;
      setLeaving(' moving');
    }, start);
    const done = setTimeout(onDone, start + 800);
    return () => {
      clearTimeout(move);
      clearTimeout(done);
      root.classList.remove('splashing');
    };
  }, [duration, onDone]);

  return (
    <div className={'splash' + leaving} role="img" aria-label="علاماتي لايت">
      <img ref={img} src={logo} alt="" draggable="false" />
    </div>
  );
}
