import Hero, { HeroText } from '../components/Hero.jsx';

// هيكل (Skeleton) يحاكي صفحة النتيجة بدل الدائرة: ملخص + فصلان + بطاقات مواد
export default function Searching({ onBack, active, faculty, department }) {
  return (
    <main className="screen">
      <Hero title="جاري البحث" onBack={onBack} active={active} sig="search">
        <HeroText badge={faculty ? `${faculty.name} · ${department}` : undefined} title="جاري البحث" sub="نبحث عن علاماتك" />
      </Hero>
      <div className="skel-wrap" role="status" aria-busy="true" aria-live="polite">
        <div className="skel-summary" aria-hidden="true">
          <i className="skel skel-ring" />
          <div>
            <i className="skel skel-line w70" />
            <i className="skel skel-line w50" />
            <i className="skel skel-line w60" />
          </div>
        </div>
        <div className="skel-tabs" aria-hidden="true">
          <i className="skel skel-pill" />
          <i className="skel skel-pill" />
        </div>
        {[0, 1, 2].map((k) => (
          <div className="skel-card" key={k} aria-hidden="true">
            <div className="skel-row">
              <i className="skel skel-line w60" />
              <i className="skel skel-mark" />
            </div>
            <i className="skel skel-bar" />
            <i className="skel skel-line w40" />
          </div>
        ))}
        <p className="skel-note">جاري البحث...</p>
      </div>
    </main>
  );
}
