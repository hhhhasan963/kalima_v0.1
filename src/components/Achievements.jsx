import { useContext } from 'react';
import Hero, { HeroText, UiContext } from './Hero.jsx';
import { useStore } from '../hooks/useStore.jsx';
import { Ico } from './Icons.jsx';
import { ACHS, bestStreak, isUnlocked } from '../lib/achievements.js';

// تقدّم الإنجازات القابلة للعدّ: [الحالي، المطلوب]
const PROGRESS = {
  word10: (S, saved) => [saved.length, 10],
  st3: (S) => [bestStreak(S), 3],
  st7: (S) => [bestStreak(S), 7],
  xp100: (S) => [S.xp || 0, 100],
  xp500: (S) => [S.xp || 0, 500],
};

// ملخّص الإنجازات في «ملفي»: آخر ما تحقق والقادم، و«عرض الكل» يفتح القائمة
export default function Achievements() {
  const { S, saved } = useStore();
  const { go } = useContext(UiContext);
  const list = ACHS.map((a) => ({ ...a, on: isUnlocked(a, S, saved) }));
  const done = list.filter((a) => a.on);
  const at = (a) => (S.ach && S.ach[a.id]) || '';
  const last = [...done].sort((a, b) => at(b).localeCompare(at(a)))[0];
  const next = list.find((a) => !a.on);
  const prog = next && PROGRESS[next.id] ? PROGRESS[next.id](S, saved) : null;
  const row = (a, label, extra) => (
    <div className="st-row">
      <span aria-hidden="true"><Ico n={a.icon} /></span>
      <span className="st-main">
        <small>{label}</small>
        <b>{a.title}</b>
        <small>{a.desc}</small>
      </span>
      {extra}
    </div>
  );
  return (
    <>
      <p className="sec">الإنجازات · {done.length} من {list.length}</p>
      <div className="card st-group">
        {last && row(last, 'آخر إنجاز', <span>✓</span>)}
        {next && row(next, 'القادم', prog && <bdi dir="ltr">{Math.min(prog[0], prog[1])}/{prog[1]}</bdi>)}
      </div>
      <button type="button" className="btn" id="achall" onClick={() => go('ach', { deep: true })}>عرض الكل</button>
    </>
  );
}

// صفحة كل الإنجازات (#ach)
export function AchievementsPage() {
  const { S, saved } = useStore();
  const list = ACHS.map((a) => ({ ...a, on: isUnlocked(a, S, saved) }));
  const n = list.filter((a) => a.on).length;
  return (
    <div id="acv" className="vw">
      <Hero title="الإنجازات" sig={'ach:' + n}>
        <HeroText title="الإنجازات" sub={n + ' من ' + list.length} />
      </Hero>
      <div className="bar"><i style={{ width: (n / list.length) * 100 + '%' }} /></div>
      <div className="gr">
        {list.map((a, i) => (
          <div key={a.id} className={'bd' + (a.on ? ' on' : '')} style={{ '--i': i }}>
            <span><Ico n={a.icon} /></span>
            <b>{a.title}</b>
            <small>{a.desc}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
