// حلقة المعدل: النسبة من 100، واللون حسب التقدير
export default function ScoreRing({ value, tone }) {
  const r = 44;
  const C = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value ?? 0)) / 100;
  return (
    <svg className={'ring t-' + tone} viewBox="0 0 108 108" width="108" height="108" aria-hidden="true">
      <circle cx="54" cy="54" r={r} fill="none" stroke="var(--cbg)" strokeWidth="9" />
      <circle
        cx="54" cy="54" r={r} fill="none" stroke="var(--c)" strokeWidth="9" strokeLinecap="round"
        strokeDasharray={`${C * pct} ${C}`} transform="rotate(-90 54 54)"
      />
    </svg>
  );
}
