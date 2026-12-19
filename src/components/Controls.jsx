import { useRef } from 'react';

// مفتاح تبديل
export function Switch({ checked, onChange, label }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} />;
}

// اختيار مقسّم (radiogroup): تنقّل بالأسهم كما هو متوقع من قارئات الشاشة ولوحة المفاتيح
export function Segmented({ value, options, onChange, label }) {
  const box = useRef(null);
  const onKey = (e) => {
    const i = options.findIndex((o) => o.value === value);
    // في واجهة RTL السهم الأيمن يعني «السابق»
    const dir = { ArrowRight: -1, ArrowUp: -1, ArrowLeft: 1, ArrowDown: 1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const n = options[(i + dir + options.length) % options.length];
    onChange(n.value);
    requestAnimationFrame(() => box.current?.querySelector('[aria-checked="true"]')?.focus());
  };
  return (
    <div className="seg" role="radiogroup" aria-label={label} ref={box} onKeyDown={onKey}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} tabIndex={value === o.value ? 0 : -1} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
