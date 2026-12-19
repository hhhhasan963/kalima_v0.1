import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { pushBack } from '../lib/backStack.js';
import { useModal } from '../hooks/useModal.js';
import Icon from './Icon.jsx';
import logo from '../assets/logo.png';

// شرح قصير يظهر عند أول فتح فقط (ويمكن إعادته من الإعدادات): شاشتان.
const SLIDES = [
  {
    key: 'how',
    title: 'أهلاً بك في علاماتي لايت',
    text: 'اعرض علاماتك الجامعية بسهولة: اختر كليتك وقسمك، ثم أدخل رقمك الجامعي.',
  },
  {
    key: 'rule',
    title: 'كل جهاز لطالب واحد',
    text: 'يعرض هذا الجهاز علامات طالب واحد مجاناً. للبحث عن أكثر من طالب على الجهاز نفسه يلزم اشتراك، ويمكنك طلبه لاحقاً من الإعدادات.',
  },
];

export default function Onboarding({ open, onDone }) {
  const [i, setI] = useState(0);
  const box = useRef(null);
  const titleRef = useRef(null);
  const titleId = useId();
  const done = useRef(onDone);
  done.current = onDone;
  const idx = useRef(0);
  idx.current = i;
  useModal(open, box);

  useEffect(() => {
    if (open) setI(0);
  }, [open]);

  // زر الرجوع في أندرويد: يرجع شريحة، وفي الأولى يتخطى الشرح
  useEffect(() => {
    if (!open) return undefined;
    // كل ضغطة رجوع تستهلك المدخل من المكدّس، فنسجّل من جديد عند تغيّر الشريحة
    return pushBack(() => (idx.current > 0 ? setI(idx.current - 1) : done.current()));
  }, [open, i]);

  // عند تغيّر الشريحة نركّز عنوانها ليقرأه قارئ الشاشة
  useEffect(() => {
    if (open && i > 0) titleRef.current?.focus();
  }, [i, open]);

  if (!open) return null;
  const s = SLIDES[i];
  const last = i === SLIDES.length - 1;
  // في body كي لا تُعطَّل مع بقية الصفحة (#root) أثناء فتحها
  return createPortal(
    <div className="onb" ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="onb-top">
        <button className="onb-skip" onClick={onDone}>تخطي</button>
      </div>
      <div className="onb-body" key={s.key}>
        <div className="onb-art" aria-hidden="true">
          {i === 0 ? <img src={logo} alt="" draggable="false" /> : <Icon name="user" size={64} stroke={1.6} />}
        </div>
        <h2 id={titleId} ref={titleRef} tabIndex={-1} data-autofocus>{s.title}</h2>
        <p>{s.text}</p>
      </div>
      <div className="onb-dots" role="group" aria-label={`الشريحة ${i + 1} من ${SLIDES.length}`}>
        {SLIDES.map((x, k) => <span key={x.key} className={k === i ? 'on' : ''} aria-hidden="true" />)}
      </div>
      <div className="onb-actions">
        {i > 0 && <button className="ghost" onClick={() => setI(i - 1)}>السابق</button>}
        <button className="primary" onClick={() => (last ? onDone() : setI(i + 1))}>{last ? 'ابدأ' : 'التالي'}</button>
      </div>
    </div>,
    document.body
  );
}
