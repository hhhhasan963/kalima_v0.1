import { useState } from 'react';
import Hero, { HeroText } from '../components/Hero.jsx';

// يحوّل الأرقام العربية (٠-٩ و۰-۹) إلى لاتينية ويحذف أي غير رقم
const clean = (s) =>
  s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\D/g, '');

export default function StudentId({ faculty, department, initial = '', onSubmit, onBack, active }) {
  const [id, setId] = useState(initial); // يحتفظ بالرقم عند الرجوع إليه
  const ok = id.length > 0;

  const submit = (e) => {
    e.preventDefault();
    if (ok) onSubmit(id);
  };

  return (
    <main className="screen">
      <Hero title="الرقم الجامعي" onBack={onBack} active={active} sig={faculty.id + department}>
        <HeroText badge={`${faculty.name} · ${department}`} title="الرقم الجامعي" sub="أدخل رقمك الجامعي للبحث عن علاماتك" />
      </Hero>
      <form className="idform" onSubmit={submit}>
        <label htmlFor="sid" className="sr">أدخل رقمك الجامعي</label>
        <input
          id="sid"
          value={id}
          onChange={(e) => setId(clean(e.target.value))}
          inputMode="numeric"
          maxLength={15}
          autoComplete="off"
          dir="ltr"
          placeholder="0000000"
          autoFocus
        />
        <button className="primary" type="submit" disabled={!ok}>
          بحث
        </button>
      </form>
    </main>
  );
}
