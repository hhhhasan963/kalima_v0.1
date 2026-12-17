import { useStore } from '../hooks/useStore.jsx';
import { weekDays } from '../lib/streak.js';

// تقويم الأسبوع (يبدأ السبت): الأيام التي تحقق فيها الهدف
export default function WeekStreak() {
  const { S } = useStore();
  return (
    <div className="card week" aria-label="أيام هذا الأسبوع">
      {weekDays(S).map((d) => (
        <div key={d.key} className={(d.done ? 'done' : '') + (d.today ? ' today' : '')} aria-label={d.name + (d.done ? ': منجز' : ': غير منجز')}>
          <small>{d.name}</small>
          <b>{d.done ? '✓' : '·'}</b>
        </div>
      ))}
    </div>
  );
}
