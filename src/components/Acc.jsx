// سهم الطيّ: رسم SVG (الحرف النصي ‹ ينعكس اتجاهه في الواجهات العربية). يشير لليسار مطوياً ولأسفل مفتوحاً.
export const Chev = () => (
  <i className="acc-ch" aria-hidden="true">
    <svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" /></svg>
  </i>
);

// قسم قابل للطي (accordion). ⚠ يُرسم <div> وليس <section>: التطبيق يُخفي كل وسم section بقاعدة عامة (styles.css: section{display:none})
// لأن أقسامه تبويبات، فلو رُسم <section> لاختفى القسم وما بداخله. المحتوى لا يُرسم إلا عند الفتح، فتبقى الصفحة خفيفة مع عشرات الدروس.
export default function Acc({ title, meta, open, onToggle, level = 1, children }) {
  return (
    <div className={'acc l' + level + (open ? ' open' : '')}>
      <button type="button" className="acc-h" aria-expanded={open} onClick={onToggle}>
        <Chev />
        <span className="acc-t">{title}</span>
        {meta && <span className="acc-m">{meta}</span>}
      </button>
      {open && <div className="acc-b">{children}</div>}
    </div>
  );
}
