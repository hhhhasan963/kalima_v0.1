// أجزاء مشتركة في محرّر الدروس
export function RowTools({ i, n, onMove, onDelete, noMove = false }) {
  return (
    <span className="ed-tools">
      <button type="button" className="ed-ic" title="أعلى" disabled={noMove || i === 0} onClick={() => onMove(-1)}>↑</button>
      <button type="button" className="ed-ic" title="أسفل" disabled={noMove || i === n - 1} onClick={() => onMove(1)}>↓</button>
      <button type="button" className="ed-ic del" title="حذف" onClick={onDelete}>🗑</button>
    </span>
  );
}
