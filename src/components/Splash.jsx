import { useEffect } from 'react';

// شاشة البداية: عنصر #boot موجود أصلاً في index.html ويُرسم قبل تحميل JavaScript.
// هذا المكوّن لا يرسم شيئاً؛ ينتظر تمام ثانيتين من لحظة ظهور #boot (لا من لحظة تشغيل React)،
// ثم يطير الشعار إلى مكانه في هيدر الرئيسية (أو يتلاشى إن لم يكن الهيدر ظاهراً) ثم يزيل #boot.
// تُعرض مرة واحدة لكل تشغيل للتطبيق.
const SHOW_MS = 2000;
const FLY_MS = 750;
let played = false;

export default function Splash() {
  useEffect(() => {
    window.__appUp = true; // يلغي رسالة «تعذّر تشغيل التطبيق»
    const boot = document.getElementById('boot');
    if (!boot) return;
    if (played) {
      boot.remove();
      return;
    }
    const fly = boot.querySelector('.sp-fly');
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.body.classList.add('splash-on');

    // المتبقي من المدة = المدة الكاملة − ما انقضى منذ ظهور #boot
    const elapsed = window.__bootT ? performance.now() - window.__bootT : 0;
    const wait = Math.max(0, (reduce ? 1200 : SHOW_MS) - elapsed);

    let t2;
    const t1 = setTimeout(() => {
      // الهدف: الشعار المتحرّك في هيرو الرئيسية (.hl). وأثناء شاشات الترحيب أو الدخول يتلاشى فقط
      const target = document.querySelector('.ob') ? null : document.querySelector('.hero2 .hl img');
      if (fly && target) {
        const a = fly.getBoundingClientRect();
        const b = target.getBoundingClientRect();
        if (b.width > 0) {
          const dx = b.left + b.width / 2 - (a.left + a.width / 2);
          const dy = b.top + b.height / 2 - (a.top + a.height / 2);
          fly.style.transform = `translate(${dx}px,${dy}px) scale(${b.width / a.width})`;
        }
      } else if (fly) {
        fly.style.transform = 'scale(.7)';
        fly.style.opacity = '0';
      }
      boot.classList.add('go');
      t2 = setTimeout(() => {
        played = true;
        document.body.classList.remove('splash-on');
        boot.remove();
      }, (reduce ? 300 : FLY_MS) + 80);
    }, wait);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      document.body.classList.remove('splash-on');
    };
  }, []); // مرة واحدة فقط: لا يجوز أن ينظّف أي تغيّر المؤقّتات

  return null;
}
