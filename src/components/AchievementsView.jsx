import { useLessons } from '../hooks/useLessons.jsx';
import { useStore } from '../hooks/useStore.jsx';
import Hero, { HeroText } from './Hero.jsx';
import { Ico } from './Icons.jsx';
import { hasFullMark } from '../lib/score.js';

export default function AchievementsView() {
  const { S, saved } = useStore();
  const { lessons } = useLessons();
  const bs = S.bs || {};
  const bp = S.bp || {};
  const any = Object.keys(bs).some((k) => bs[k] > 0) || Object.keys(bp).some((k) => bp[k] > 0);
  const full = hasFullMark(S, lessons);
  const A = [
    ['spark', 'أول خطوة', 'أنهِ أول تمرين', any],
    ['bulb', 'أول كلمة', 'احفظ كلمة', saved.length >= 1],
    ['book', '10 كلمات', 'احفظ 10 كلمات', saved.length >= 10],
    ['fire', '3 أيام', 'ادرس 3 أيام متتالية', S.st >= 3],
    ['fire', '7 أيام', 'ادرس 7 أيام متتالية', S.st >= 7],
    ['star', '100 نقطة', 'اجمع 100 XP', S.xp >= 100],
    ['star', '500 نقطة', 'اجمع 500 XP', S.xp >= 500],
    ['trophy', 'علامة كاملة', 'جاوب كل أسئلة درس صح', full],
  ];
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
