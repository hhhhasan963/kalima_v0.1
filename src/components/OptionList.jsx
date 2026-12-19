// قائمة خيارات كبيرة. العنصر: نص، أو { label, icon }
export default function OptionList({ items, onPick }) {
  return (
    <div className="options">
      {items.map((it) => {
        const { label, icon } = typeof it === 'string' ? { label: it } : it;
        return (
          <button key={label} className="opt" onClick={() => onPick(label)}>
            {icon && <span className="opt-ico">{icon}</span>}
            <span className="opt-label">{label}</span>
            <svg className="opt-chev" aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        );
      })}
    </div>
  );
}
