// نص الدرس بالإنكليزية وحده (دون ترجمة)، يُفتح أثناء حل السؤال دون أن يضيع الاختيار
export default function ReadPassage({ lesson, onClose }) {
  const paras = new Map();
  lesson.SS.forEach((s) => paras.set(s[2], [...(paras.get(s[2]) || []), s[0]]));
  return (
    <div className="rps" role="dialog" aria-modal="true" aria-label="نص الدرس" onClick={onClose}>
      <div className="card rps-box read-box" onClick={(e) => e.stopPropagation()}>
        <div className="read-txt" dir="ltr" lang="en">
          {[...paras.values()].map((p, i) => (
            <p key={i}>{p.join(' ')}</p>
          ))}
        </div>
        <button type="button" className="btn p" id="readx" onClick={onClose}>العودة إلى السؤال</button>
      </div>
    </div>
  );
}
