// أزرار اختيار بدل شريط التمرير حتى لا تتغيّر القيمة بالخطأ أثناء تمرير الصفحة
export function Choice({ label, value, options, onChange, extra }) {
  return (
    <div className="st-row col">
      <span>{label} {extra}</span>
      <div className="seg" role="group" aria-label={label}>
        {options.map(([v, text]) => (
          <button type="button" key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

export function Switch({ id, label, checked, onChange }) {
  return (
    <label className="sw st-row">
      <span>{label}</span>
      <input type="checkbox" id={id} checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

