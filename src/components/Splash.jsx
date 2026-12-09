import { useEffect, useRef, useState } from 'react';
import logo from '../assets/logo.svg';

// شاشة البداية: الشعار متحرك مع العبارة تحته لمدة ثانيتين، ثم يصغر ويطير إلى مكانه في هيدر الصفحة الرئيسية
// (إن لم يكن الهيدر ظاهراً، مثل شاشة الدخول، يتلاشى فقط). تُعرض مرة واحدة لكل تشغيل للتطبيق.
const SHOW_MS = 2000;
const FLY_MS = 750;
let played = false;

export default function Splash() {
  const [phase, setPhase] = useState(played ? 'done' : 'show'); // show ← go ← done
  const fly = useRef(null);

  useEffect(() => {
    if (played) return;
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.body.classList.add('splash-on');
    let t2;
    const t1 = setTimeout(() => {
      const el = fly.current;
      // الهدف: الشعار المتحرّك في هيرو الرئيسية (.hl). وأثناء أول تشغيل (شاشات الترحيب) أو شاشة الدخول يتلاشى فقط
      const target = document.querySelector('.ob') ? null : document.querySelector('.hero2 .hl img');
      if (el && target) {
        const a = el.getBoundingClientRect();
        const b = target.getBoundingClientRect();
        if (b.width > 0) {
          const dx = b.left + b.width / 2 - (a.left + a.width / 2);
          const dy = b.top + b.height / 2 - (a.top + a.height / 2);
          el.style.transform = `translate(${dx}px,${dy}px) scale(${b.width / a.width})`;
        }
      } else if (el) {
        el.style.transform = 'scale(.7)';
        el.style.opacity = '0';
      }
      setPhase('go');
      t2 = setTimeout(() => {
        played = true;
        document.body.classList.remove('splash-on');
        setPhase('done');
      }, (reduce ? 300 : FLY_MS) + 80);
    }, reduce ? 1200 : SHOW_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      document.body.classList.remove('splash-on');
    };
  }, []); // مرة واحدة فقط: تغيّر phase لا يجوز أن ينظّف المؤقّتات

  if (phase === 'done') return null;
  return (
    <div className={'sp' + (phase === 'go' ? ' go' : '')} role="img" aria-label="كلمة: تعلّم الإنكليزية كلمة بكلمة">
      <div className="sp-fly" ref={fly}>
        <span className="sp-glow" />
        <div className="sp-logo">
          <img src={logo} alt="" />
        </div>
      </div>
      <p className="sp-tag">تعلّم الإنكليزية كلمة بكلمة</p>
    </div>
  );
}
