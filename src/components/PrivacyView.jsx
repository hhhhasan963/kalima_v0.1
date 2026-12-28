import { useContext, useMemo, useRef, useState } from 'react';
import Hero, { HeroText, UiContext } from './Hero.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useBackButton } from '../hooks/useBackButton.js';
import { PRIVACY } from '../data/privacy.js';
import { buildPrivacy, MISSING_LABELS } from '../lib/privacy.js';

// صفحة الخصوصية: تُبنى كلها من src/data/privacy.js عبر buildPrivacy. لا نص ثابتاً هنا.
// تُعرض في مكانين: شاشة داخل التطبيق (مسار privacy من الملف الشخصي)، ونافذة كاملة من شاشة الدخول (PrivacyOverlay).

function Block({ b }) {
  if (b.t === 'p') return <p>{b.text}</p>;
  if (b.t === 'h') return <h3>{b.text}</h3>;
  if (b.t === 'ul') return <ul>{b.items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
  if (b.t === 'ol') return <ol>{b.items.map((x, i) => <li key={i}>{x}</li>)}</ol>;
  if (b.t === 'defs') {
    return (
      <dl>
        {b.items.map((d) => (
          <div key={d.term}>
            <dt>{d.term}</dt>
            <dd>{d.desc}</dd>
            {d.why && <dd className="why">{d.why}</dd>}
          </div>
        ))}
      </dl>
    );
  }
  if (b.t === 'contact') {
    return (
      <p>
        {b.developer}
        <br />
        <a href={'mailto:' + b.email} dir="ltr">{b.email}</a>
      </p>
    );
  }
  return null;
}

export function PrivacyContent({ doc }) {
  const [open, setOpen] = useState(() => new Set(['data']));
  const delRef = useRef(null);

  const toggle = (id, isOpen) =>
    setOpen((prev) => {
      if (prev.has(id) === isOpen) return prev;
      const next = new Set(prev);
      if (isOpen) next.add(id);
      else next.delete(id);
      return next;
    });

  // «كيف أحذف حسابي؟» في الملخص: يفتح البند وينزل إليه
  const showDelete = () => {
    toggle('delete', true);
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => delRef.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }));
  };

  const act = doc.deleteAction;

  return (
    <div className="prv">
      {doc.missing.length > 0 && (
        <div className="prv-warn" role="status">
          أكمل في <b dir="ltr">src/data/privacy.js</b>: {doc.missing.map((k) => MISSING_LABELS[k]).join(' + ')}.
        </div>
      )}

      <div className="card prv-sum">
        <p className="prv-lead">{doc.lead}</p>
        <ul>{doc.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
        <div className="prv-meta">
          <span>آخر تحديث: {doc.updatedLabel}</span>
          <button type="button" className="prv-link" onClick={showDelete}>كيف أحذف حسابي؟</button>
        </div>
      </div>

      {doc.sections.map((s) => (
        <details key={s.id} id={'prv-' + s.id} className="card prv-sec" open={open.has(s.id)} onToggle={(e) => toggle(s.id, e.currentTarget.open)} ref={s.id === 'delete' ? delRef : undefined}>
          <summary>{s.title}</summary>
          <div className="prv-body">
            {s.blocks.map((b, i) => <Block key={i} b={b} />)}
            {s.id === 'delete' && act && (
              <a className="prv-btn" href={act.href} {...(act.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                {act.label}
              </a>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}

// شاشة داخل التطبيق (مسار privacy)
export default function PrivacyView() {
  const { user } = useAuth();
  const { v } = useContext(UiContext);
  const doc = useMemo(() => buildPrivacy(PRIVACY, { accountEmail: user?.email }), [user?.email]);
  return (
    <div id="prv" className="vw">
      <Hero title="الخصوصية" sig="privacy">
        <HeroText badge="الخصوصية" title="سياسة الخصوصية" sub="ما نجمعه ولماذا، وكيف تحذف حسابك" />
      </Hero>
      {v === 'privacy' && <PrivacyContent doc={doc} />}
    </div>
  );
}

// نافذة كاملة من شاشة الدخول (قبل أن يكون هناك حساب). زر الرجوع في أندرويد يغلقها.
export function PrivacyOverlay({ onClose }) {
  useBackButton(() => {
    onClose();
    return true;
  });
  const doc = useMemo(() => buildPrivacy(PRIVACY), []);
  return (
    <div className="prv-ov" role="dialog" aria-modal="true" aria-label="سياسة الخصوصية">
      <div className="prv-bar">
        <button type="button" onClick={onClose} aria-label="إغلاق">✕</button>
        <b>سياسة الخصوصية</b>
      </div>
      <div className="prv-scroll">
        <PrivacyContent doc={doc} />
      </div>
    </div>
  );
}
