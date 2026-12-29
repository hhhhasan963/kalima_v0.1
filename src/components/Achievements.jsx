import { useStore } from '../hooks/useStore.jsx';
import { Ico } from './Icons.jsx';
import { ACHS, isUnlocked } from '../lib/achievements.js';

// قسم الإنجازات داخل «ملفي»
export default function Achievements() {
  const { S, saved } = useStore();
  // الإنجاز المسجَّل في S.ach يبقى مفتوحاً حتى لو لم يعد شرطه صحيحاً اليوم (مثلاً بعد انقطاع السلسلة)
  const A = ACHS.map((a) => [a.icon, a.title, a.desc, isUnlocked(a, S, saved)]);
  const n = A.filter((a) => a[3]).length;
  return (
    <>
      <p className="sec">الإنجازات</p>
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
    </>
  );
}
