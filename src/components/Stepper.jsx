// مراحل الاستعلام (تظهر في اللوحة الجانبية على الشاشات الكبيرة فقط)
const ORDER = { faculty: 0, department: 1, id: 2, searching: 3, result: 3 };

export default function Stepper({ step, faculty, department, studentId }) {
  const cur = ORDER[step];
  const items = [
    { label: 'الكلية', value: faculty?.name },
    { label: 'القسم', value: department },
    { label: 'الرقم الجامعي', value: studentId },
    { label: 'العلامات', value: step === 'searching' ? 'جاري البحث...' : step === 'result' ? 'تم' : '' },
  ];
  return (
    <ol className="stepper">
      {items.map((it, i) => (
        <li key={it.label} className={i < cur || (i === 3 && step === 'result') ? 'done' : i === cur ? 'now' : ''}>
          <span className="dot">{i < cur || (i === 3 && step === 'result') ? '✓' : i + 1}</span>
          <div>
            <b>{it.label}</b>
            {it.value && <small>{i === 2 ? <bdi dir="ltr">{it.value}</bdi> : it.value}</small>}
          </div>
        </li>
      ))}
    </ol>
  );
}
