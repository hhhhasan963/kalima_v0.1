import Icon from './Icon.jsx';

// دائرة السحب للتحديث: تدور مع السحب، وتدور باستمرار أثناء التحديث
export default function PullIndicator({ pull, refreshing }) {
  if (!pull && !refreshing) return null;
  const y = refreshing ? 14 : Math.max(0, pull - 26);
  return (
    <div className={'ptr' + (refreshing ? ' spin' : '')} style={{ transform: `translateY(${y}px)`, opacity: refreshing ? 1 : Math.min(1, pull / 40) }} aria-hidden="true">
      <span style={refreshing ? undefined : { transform: `rotate(${pull * 4}deg)` }}><Icon name="refresh" size={20} /></span>
    </div>
  );
}
