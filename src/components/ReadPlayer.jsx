import { useEffect } from 'react';
import { useSpeech } from '../hooks/useSpeech.jsx';

const Svg = ({ d }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
);
const PLAY = 'M8 5v14l11-7z';
const PAUSE = 'M7 5h4v14H7zM13 5h4v14h-4z';
const STOP = 'M6 6h12v12H6z';
const PREV = 'M6 6h2v12H6zm3.5 6 8.5 6V6z';
const NEXT = 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z';
const CLOSE = 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z';

// مشغّل عائم أثناء قراءة النص (صفّان): الصف الأول العنوان والسرعة والإغلاق، ثم شريط التقدّم،
// والصف الثاني إيقاف نهائي، الجملة السابقة، إيقاف مؤقت/متابعة، الجملة التالية. Esc يوقف القراءة.
export default function ReadPlayer() {
  const sp = useSpeech();
  const r = sp.rp;

  useEffect(() => {
    if (!r) return;
    const f = (e) => e.key === 'Escape' && sp.stop();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [!!r]); // eslint-disable-line

  const n = r ? r.end - r.from + 1 : 0;
  const cur = r ? Math.min(n, r.i - r.from + 1) : 0;
  const paused = !!(r && r.paused);
  const label = r ? (paused ? 'متوقفة مؤقتاً' : r.all ? 'قراءة النص' : 'قراءة الفقرة') + ' · ' + cur + '/' + n : '';
  const speed = '\u00d7' + +sp.rate.toFixed(2);

  return (
    <div id="rpl" className={r ? 'on' : ''} role="group" aria-label="مشغّل القراءة" aria-hidden={r ? 'false' : 'true'}>
      <div className="rpr1">
        <span id="rpT">{label}</span>
        <button type="button" id="rpSp" aria-label={'سرعة القراءة ' + speed + '، اضغط للتغيير'} onClick={sp.cycleRate}>
          {speed}
        </button>
        <button type="button" id="rpX" aria-label="إغلاق المشغّل" onClick={sp.stop}>
          <Svg d={CLOSE} />
        </button>
      </div>
      <span className="rpb">
        <i style={{ width: (n ? (cur / n) * 100 : 0) + '%' }} />
      </span>
      <div className="rpr2">
        <button type="button" id="rpS" aria-label="إيقاف القراءة" onClick={sp.stop}>
          <Svg d={STOP} />
        </button>
        <button type="button" id="rpPv" aria-label="الجملة السابقة" disabled={!r || r.i <= r.from} onClick={() => sp.jump(-1)}>
          <Svg d={PREV} />
        </button>
        <button type="button" id="rpP" aria-label={paused ? 'متابعة' : 'إيقاف مؤقت'} onClick={() => (paused ? sp.resume() : sp.pause())}>
          <Svg d={paused ? PLAY : PAUSE} />
        </button>
        <button type="button" id="rpNx" aria-label="الجملة التالية" onClick={() => sp.jump(1)}>
          <Svg d={NEXT} />
        </button>
      </div>
    </div>
  );
}
