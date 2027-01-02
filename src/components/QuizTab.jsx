import DismissTip from './DismissTip.jsx';
import { useMemo, useState } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import { Ico } from './Icons.jsx';
import { SECTIONS, limitsOf, normalizeCfg, withDict } from '../lib/quizBank.js';
import { bestPct } from '../lib/score.js';

const CFG_KEY = 'kalima:v3:quizcfg';
const loadCfg = () => {
  try {
    return JSON.parse(localStorage.getItem(CFG_KEY)) || null;
  } catch {
    return null;
  }
};

// بطاقة التمرين: يختار الطالب أقسام الاختبار وعدد أسئلة كل قسم (لا تُعرض أي أرقام عن حجم بنك الأسئلة)
export default function QuizTab({ L: L0, onStart }) {
  const { S } = useStore();
  const { dict } = useLessons();
  const L = useMemo(() => withDict(L0, dict), [L0, dict]); // الكلمات المفتاحية تحتاج القاموس العام لتأهيلها
  const lim = useMemo(() => limitsOf(L), [L]);
  const [raw, setRaw] = useState(loadCfg);
  const cfg = useMemo(() => normalizeCfg(L, raw), [L, raw]);
  const best = bestPct(S, L.id);
  const secs = SECTIONS.filter((s) => lim[s.k].avail > 0);
  const any = secs.some((s) => cfg[s.k].on);

  const set = (k, p) =>
    setRaw(() => {
      const next = { ...cfg, [k]: { ...cfg[k], ...p } };
      try {
        localStorage.setItem(CFG_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });

  return (
    <div className="card home qin">
      <DismissTip id="finish">ليُحسب الدرس «منجزاً» اختر 15 سؤالاً على الأقل، وأجب بشكل صحيح على أكثر من 60٪ منها.</DismissTip>
      <div className="hi"><Ico n="pen" /></div>
      <h3>تمرين الدرس</h3>
      <p className="mu">اختر الأقسام وعدد الأسئلة</p>
      <div className="qsecs">
        {secs.map((s) => {
          const c = cfg[s.k];
          const l = lim[s.k];
          return (
            <div className="qsec" key={s.k} data-sec={s.k}>
              <label className="sw">
                <span>{s.t}</span>
                <input type="checkbox" checked={c.on} onChange={(e) => set(s.k, { on: e.target.checked })} />
              </label>
              <div className="qstep">
                <button className="btn" aria-label="أنقص" disabled={!c.on || c.n <= l.min} onClick={() => set(s.k, { n: c.n - 1 })}>−</button>
                <b>{c.n}</b>
                <button className="btn" aria-label="زِد" disabled={!c.on || c.n >= l.max} onClick={() => set(s.k, { n: c.n + 1 })}>+</button>
                <small>سؤال</small>
              </div>
            </div>
          );
        })}
      </div>
      <div className="hs">
        <span>+10 XP لكل إجابة صحيحة على سؤال جديد</span>
        {best ? <span>أفضل نتيجة {best}%</span> : null}
      </div>
      <button className="cb" id="go" disabled={!any} onClick={() => onStart(cfg)}>ابدأ التمرين</button>
    </div>
  );
}
