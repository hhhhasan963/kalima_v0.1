import { useReportAccess } from './ReportSheet.jsx';
import ReadPassage from './ReadPassage.jsx';
import { lessonFinished } from '../lib/profile.js';
import { openReport } from '../lib/reportSheet.js';
import { useEffect, useMemo, useRef, useState, Fragment } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import { useQuizStats } from '../hooks/useQuizStats.js';
import { KIND, SECTIONS, makeAttempt, makeTest, quizXp, retryTest, withDict } from '../lib/quizBank.js';
import { FULL_MARK_MIN_Q } from '../lib/score.js';
import { Ico } from './Icons.jsx';
import Num from './Num.jsx';

// شاشة التمرين الكاملة (سؤال ← تحقق ← متابعة). الأسئلة تأتي من بنك الدرس (lib/quizBank.js)
// mix = اختبار «راجع أخطائي» عبر عدة دروس: { items, retry(wrong) }. كل سؤال يحمل lid (درسه) و lbl (اسمه)
export default function QuizOverlay({ L: L0, cfg, mix, backTick, onClose, onComplete, onLesson, onNext, onHome }) {
  const { patch } = useStore();
  const { dict, lessons } = useLessons();
  const L = useMemo(() => withDict(L0, dict), [L0, dict]); // القاموس العام مصدر مشتتات الكلمات المفتاحية
  const fx = useFx();
  const qs = useQuizStats(mix ? null : L.id);
  const [items, setItems] = useState(() => (mix ? mix.items : makeTest(L, cfg, qs.stats())));
  const n = items.length;
  const [t0, setT0] = useState(() => Date.now());
  const [i, setI] = useState(0);
  const [sc, setSc] = useState(0);
  const [sel, setSel] = useState(-1);
  const [phase, setPhase] = useState('pick'); // pick | done | end
  const [ok, setOk] = useState(false);
  const [oks, setOks] = useState([]); // نتيجة كل سؤال بالترتيب (للإحصاء)
  const [combo, setCombo] = useState(0);
  const [exit, setExit] = useState(false);
  const [wrong, setWrong] = useState([]); // الأسئلة التي أخطأ فيها: { c, pick, ans }
  const [showMist, setShowMist] = useState(false);
  // المساعدة: ترجمة السؤال والخيارات مرة واحدة في الاختبار كله
  const [hint, setHint] = useState({ left: true, at: -1 });
  // وضع «أعد محاولة أخطائك»: جلسة جديدة بمجموعات الأسئلة الخاطئة فقط، بلا نقاط ولا تغيير للنتيجة المحفوظة
  const [retry, setRetry] = useState(false);
  const [round, setRound] = useState(0);
  const canReport = useReportAccess();
  const [reading, setReading] = useState(false);

  useEffect(() => {
    if (!n) onClose(); // درس بلا أسئلة تصلح للأقسام المختارة
  }, []);

  // زر الرجوع في الجهاز يفتح سؤال «تريد الخروج؟»
  const firstTick = useRef(backTick);
  useEffect(() => {
    if (backTick === firstTick.current) return;
    if (reading) setReading(false);
    else if (showMist) setShowMist(false); // الرجوع من صفحة الأخطاء ← الملخص
    else if (phase === 'end') onLesson(); // النقاط أُضيفت عند انتهاء التمرين
    else setExit(true);
  }, [backTick]);

  if (!n) return null;
  const q = items[Math.min(i, n - 1)];
  const kind = KIND[q.kind];
  const passage = mix ? lessons.find((l) => l.id === q.lid) : L; // نص درس هذا السؤال
  const showOa = phase === 'done' || hint.at === i;

  const check = () => {
    const good = sel === q.a;
    setOk(good);
    setPhase('done');
    setOks((o) => [...o, good]);
    if (good) {
      setSc((s) => s + 1);
      setCombo((c) => c + 1);
      fx.good();
    } else {
      setCombo(0);
      setWrong((w) => [...w, { c: q, pick: q.o[sel], ans: q.o[q.a] }]);
      fx.bad();
    }
  };

  const pc = n ? Math.round((sc / n) * 100) : 0;
  const { xp, newN, newOk } = quizXp(items, oks, retry); // 10 لكل إجابة صحيحة على سؤال جديد فقط

  const startRetry = () => {
    const next = mix ? mix.retry(wrong.map((w) => w.c)) : retryTest(L, wrong.map((w) => w.c), qs.stats());
    if (!next.length) return;
    setRetry(true);
    setItems(next);
    setT0(Date.now());
    setI(0);
    setSc(0);
    setSel(-1);
    setOk(false);
    setOks([]);
    setCombo(0);
    setWrong([]);
    setShowMist(false);
    setHint({ left: true, at: -1 });
    setPhase('pick');
    setRound((r) => r + 1);
  };

  const next = () => {
    if (i + 1 >= n) {
      setPhase('end');
      onComplete(xp, sc, !retry && !mix && lessonFinished(sc, n) ? L.id : null); // النقاط والهدف اليومي يُسجَّلان فوراً فلا يضيعان بالخروج
      const secs = (Date.now() - t0) / 1000;
      if (mix) {
        // المحاولة تُسجَّل لكل درس على حدة (record_quiz يقبل درساً واحداً)، وبعلامة «إعادة» فلا تدخل في محاولات الدرس ومتوسطه
        const by = {};
        items.forEach((c, x) => {
          const g = (by[c.lid] ||= { items: [], oks: [] });
          g.items.push(c);
          g.oks.push(oks[x]);
        });
        Object.entries(by).forEach(([lid, g]) => qs.record(makeAttempt(lid, g.items, g.oks, secs * (g.items.length / n), true)));
      } else qs.record(makeAttempt(L.id, items, oks, secs, retry));
      window.dispatchEvent(new Event('kalima:attempt')); // يحدّث واجبات الطالب بعد وصول المحاولة
      if (!retry && !mix)
        patch((s) => {
          const bp = s.bp || {};
          const bf = s.bf || {};
          const out = {};
          if ((bp[L.id] || 0) < pc) out.bp = { ...bp, [L.id]: pc };
          if (pc === 100 && n >= FULL_MARK_MIN_Q && !bf[L.id]) out.bf = { ...bf, [L.id]: 1 };
          return out;
        });
      if (retry ? sc === n : pc >= 80) {
        fx.burst();
        fx.good();
      }
    } else {
      setI(i + 1);
      setSel(-1);
      setPhase('pick');
    }
  };

  const secs = Math.round((Date.now() - t0) / 1000);
  const time = Math.floor(secs / 60) + ':' + ('0' + (secs % 60)).slice(-2);
  const barW = phase === 'end' ? 100 : ((phase === 'done' ? i + 1 : i) / n) * 100;
  const secRows = SECTIONS.map((s) => {
    const its = items.map((c, x) => [c, oks[x]]).filter(([c]) => c.sec === s.k);
    return its.length ? [s.t, its.filter(([, o]) => o).length, its.length] : null;
  }).filter(Boolean);

  let footer;
  if (exit) {
    footer = (
      <div className="lf r" id="lf">
        <div className="fm"><b>تريد الخروج؟</b><p>سيضيع تقدمك بهذا التمرين.</p></div>
        <button className="cb" id="st" onClick={() => setExit(false)}>أكمل التمرين</button>
        <button className="gh" id="qt" onClick={onClose}>خروج</button>
      </div>
    );
  } else if (phase === 'pick') {
    footer = (
      <div className="lf" id="lf">
        <button className="cb" id="ck" disabled={sel < 0} onClick={check}>تحقق</button>
      </div>
    );
  } else if (phase === 'done') {
    footer = (
      <div className={'lf ' + (ok ? 'g' : 'r')} id="lf">
        <div className="fm">
          <b>
            {ok
              ? combo >= 3
                ? <>✓ <Ico n="fire" /> {combo} متتالية!</>
                : '✓ ' + ['ممتاز!', 'أحسنت!', 'رائع!'][i % 3]
              : '✗ لا بأس، هكذا نتعلّم'}
          </b>
          <p>{q.e}</p>
          {q.qa && <p className="qa">ترجمة السؤال: {q.qa}</p>}
          {ok && !retry && <p className="xpn">{q.fresh ? '+10 XP' : 'بلا نقاط (أجبته صحيحاً من قبل)'}</p>}
        </div>
        <button className={'cb' + (ok ? '' : ' rd')} id="nx" onClick={next}>
          {i + 1 >= n ? 'إنهاء' : 'متابعة'}
        </button>
      </div>
    );
  } else if (showMist) {
    footer = (
      <div className="lf" id="lf">
        <button className="cb" id="rt" onClick={startRetry}>أعد محاولة أخطائك ({wrong.length})</button>
        <button className="gh" id="cl" onClick={() => setShowMist(false)}>رجوع للملخص</button>
      </div>
    );
  } else {
    footer = (
      <div className="lf" id="lf">
        {onNext && <button className="cb" id="nl" onClick={onNext}>الدرس التالي</button>}
        <button className={onNext ? 'gh' : 'cb'} id="cl" onClick={onLesson}>{mix ? 'إغلاق' : 'العودة للدرس'}</button>
        <button className="gh" id="hm" onClick={onHome}>الرئيسية</button>
        {wrong.length > 0 && (
          <button className="gh" id="mist" onClick={() => setShowMist(true)}>راجع أخطاءك ({wrong.length})</button>
        )}
      </div>
    );
  }

  return (
    <div id="lp">
      <div className="lt">
        <button className="x" id="lx" aria-label="خروج" onClick={() => (phase === 'end' ? onLesson() : setExit(true))}><Ico n="x" /></button>
        <div className="bar"><i id="lbi" style={{ width: barW + '%' }} /></div>
        <span id="lc">{Math.min(i + 1, n)}/{n}</span>
        {canReport && phase !== 'end' && q && (
          <button className="x rp" id="lrp" aria-label="أبلغ عن خطأ في هذا السؤال" onClick={() => openReport({ lessonId: q.lid || L.id, kind: 'question', ref: q.gid, ctx: q.q })}>⚑</button>
        )}
      </div>
      <div id="lbody">
        {phase === 'end' && showMist ? (
          <div className="mist qin">
            <p className="tip">راجع الأسئلة التي أخطأت فيها ({wrong.length})</p>
            {wrong.map((w, k) => (
              <div className="card mi" key={k}>
                <p className="en">{w.c.q}</p>
                <p className="mi-no"><small>إجابتك</small><span dir="ltr">✗ {w.pick}</span></p>
                <p className="mi-ok"><small>الصحيحة</small><span dir="ltr">✓ {w.ans}</span></p>
                {w.c.e && <p className="mi-e">{w.c.e}</p>}
              </div>
            ))}
          </div>
        ) : phase === 'end' ? (
          <div className="end qin">
            <div className="trophy"><Ico n={pc >= 80 ? 'trophy' : pc >= 50 ? 'spark' : 'book'} /></div>
            <h2>
              {retry
                ? sc === n ? 'أصلحت كل أخطائك!' : 'أصلحت ' + sc + ' من ' + n
                : pc >= 80 ? 'ممتاز!' : pc >= 50 ? 'جيد!' : 'تابع التدرّب'}
            </h2>
            {retry ? (
              <>
                <div className="mc">
                  <div style={{ '--c': '#1f8a5b' }}><small>صحيحة</small><b>{sc}</b></div>
                  <div style={{ '--c': '#d9482b' }}><small>المتبقية</small><b>{n - sc}</b></div>
                  <div style={{ '--c': '#1f8a5b' }}><small>الدقة</small><b>{pc}%</b></div>
                </div>
                <p className="tip">إعادة المحاولة للتدريب فقط، ولا تضيف نقاطاً ولا تغيّر نتيجتك.</p>
              </>
            ) : (
              <>
                <div className="mc">
                  <div style={{ '--c': '#d89b00' }}><small>XP</small><b>+<Num value={xp} from={0} /></b></div>
                  <div style={{ '--c': '#1f8a5b' }}><small>الدقة</small><b><Num value={pc} from={0} />%</b></div>
                  <div style={{ '--c': '#1f8a5b' }}><small>الوقت</small><b>{time}</b></div>
                </div>
                <p className="tip xpsum">
                  {newN === 0
                    ? 'أجبت ' + sc + ' من ' + n + ' صحيحاً. هذه أسئلة أتقنتها سابقاً فلا XP جديدة، لكنها تُحسب لهدفك اليومي.'
                    : newOk + ' من ' + newN + ' سؤالاً جديداً أجبت عنها صحيحاً.'}
                </p>
                {secRows.length > 1 && (
                  <div className="qsum">
                    {secRows.map(([t, a, b]) => (
                      <div key={t}><span>{t}</span><b dir="ltr">{a} / {b}</b></div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <Fragment key={round + '-' + i}>
            <div className="qmeta">
              <span className="qm">{kind[0]}</span>
              {q.lbl && <span className="qm" dir="ltr">{q.lbl}</span>}
              {q.fresh && !retry && <span className="qm nw">سؤال جديد</span>}
              {retry && <span className="qm rt">إعادة محاولة الأخطاء</span>}
            </div>
            <p className="tip">{kind[1]}</p>
            <div className="card qin"><p className="en" style={{ margin: 0 }}>{q.q}</p></div>
            {passage?.SS?.length > 0 && (
              <button type="button" className="qhint-btn" id="readtxt" onClick={() => setReading(true)}>
                <Ico n="book" /> <span>اقرأ النص</span>
              </button>
            )}
            {phase === 'pick' && q.qa && (hint.at === i
              ? <p className="tip qtr"><b>الترجمة</b><br />{q.qa}</p>
              : (
                <button className="qhint-btn" id="hint" disabled={!hint.left} onClick={() => { setHint({ left: false, at: i }); fx.tone(520, 0.06); }}>
                  <Ico n="translate" /> <span>{hint.left ? 'ترجمة السؤال والخيارات' : 'استُخدمت الترجمة'}</span>
                  {hint.left && <small>مرة واحدة</small>}
                </button>
              ))}
            <div id="lo" className={showOa ? 'sho' : ''}>
              {q.o.map((t, x) => {
                let c = 'opt';
                if (phase === 'done') c += x === q.a ? ' ok' : x === sel ? ' no' : '';
                else if (x === sel) c += ' pk';
                return (
                  <button
                    key={x}
                    className={c}
                    style={{ '--i': x }}
                    onClick={() => {
                      if (phase !== 'pick') return;
                      setSel(x);
                      fx.tone(520, 0.06);
                    }}
                  >
                    <span className="ot">
                      <span>{t}</span>
                      {q.oa[x] ? <small className="oa">{q.oa[x]}</small> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </Fragment>
        )}
      </div>
      {footer}
      {reading && passage && <ReadPassage lesson={passage} onClose={() => setReading(false)} />}
    </div>
  );
}
