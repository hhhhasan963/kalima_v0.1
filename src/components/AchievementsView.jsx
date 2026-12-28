import { useStore } from '../hooks/useStore.jsx';
import Hero, { HeroText } from './Hero.jsx';
import { Ico } from './Icons.jsx';
import { ACHS, isUnlocked } from '../lib/achievements.js';

export default function AchievementsView() {
  const { S, saved } = useStore();
  // الإنجاز المسجَّل في S.ach يبقى مفتوحاً حتى لو لم يعد شرطه صحيحاً اليوم (مثلاً بعد انقطاع السلسلة)
  const A = ACHS.map((a) => [a.icon, a.title, a.desc, isUnlocked(a, S, saved)]);
  const n = A.filter((a) => a[3]).length;
  return (
    <div id="acv" className="vw">
      <Hero title="الإنجازات">
        <HeroText badge="جوائزك" title="الإنجازات" sub="اجمع الشارات كلما تقدّمت" />
      </Hero>
      <div className="ach-progress">
        <div className="ach-top">
          <h3>تقدّمك في الإنجازات</h3>
          <span className="ach-frac">{n}/{A.length}</span>
        </div>
        <div className="bar"><i style={{ width: (n / A.length) * 100 + '%' }} /></div>
      </div>
      <div className="gr">
        {A.map((a, i) => (
          <div key={i} className={'bd' + (a[3] ? ' on' : '')} style={{ '--i': i }}>
            <span><Ico n={a[0]} /></span>
            <b>{a[1]}</b>
            <small>{a[2]}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
