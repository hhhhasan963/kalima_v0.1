import { useEffect, useState } from 'react';
import Hero, { HeroText } from './Hero.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import { useStore } from '../hooks/useStore.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useSpeech } from '../hooks/useSpeech.jsx';
import { Ico } from './Icons.jsx';
import DismissTip from './DismissTip.jsx';

// حذف الكلمة بضغطتين على ✕: الأولى تطلب التأكيد (وتعود بعد 3 ثوانٍ) والثانية تحذف
function FlipCard({ k }) {
  const { S, removeWord } = useStore();
  const { toast } = useFx();
  const sp = useSpeech();
  const { mean } = useLessons();
  const [on, setOn] = useState(false);
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);

  const flip = () => {
    setOn((o) => !o);
    sp.say(k);
  };

  return (
    <div
      className={'flip' + (on ? ' on' : '')}
      tabIndex={0}
      onClick={flip}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), flip())}
    >
      <div className="in">
        <div className="f">{k}</div>
        <div className="b">{S.wm?.[k] || mean(k)}</div>
      </div>
      <button
        type="button"
        className={'dl' + (armed ? ' arm' : '')}
        data-k={k}
        aria-label={armed ? 'تأكيد حذف الكلمة' : 'حذف الكلمة'}
        onClick={(e) => {
          e.stopPropagation();
          if (!armed) return setArmed(true);
          removeWord(k);
          toast('تم حذف الكلمة');
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {armed ? 'احذف؟' : <Ico n="x" />}
      </button>
    </div>
  );
}

const FILTERS = [
  ['all', 'الكل'],
  ['due', 'للمراجعة'],
  ['known', 'معروفة'],
];

export default function WordsView({ onReview, onStart }) {
  const { saved, dueList, clearWords } = useStore();
  const [filter, setFilter] = useState('all');
  const [sure, setSure] = useState(false); // «مسح القائمة» يطلب تأكيداً مع زر إلغاء
  const d = dueList.length;
  const counts = { all: saved.length, due: d, known: saved.length - d };
  const shown = saved.filter((k) => filter === 'all' || (filter === 'due') === dueList.includes(k));
  return (
    <div id="wv" className="vw">
      <Hero title="كلماتي" sig={saved.length + ':' + d}>
        <HeroText
          badge="بطاقاتك"
          title="كلماتي"
          sub="راجع الكلمات التي حفظتها"
          meta={[saved.length + ' محفوظة', d + ' للمراجعة']}
        />
      </Hero>
      {!saved.length ? (
        <div className="card words-empty">
          <div className="we-ic"><Ico n="cards" /></div>
          <p>ما حفظت أي كلمة بعد.<br />اضغط على كلمة في النص ثم اختر «احفظ الكلمة».</p>
          {onStart && <button className="cb" onClick={onStart}>ابدأ القراءة</button>}
        </div>
      ) : (
        <>
          <div className="card rvc">
            <div>
              <b>{d ? d + ' كلمة جاهزة للمراجعة' : 'راجعت كل كلماتك ✓'}</b>
            </div>
            {d > 0 && <button className="cb" id="rvb" onClick={onReview}>ابدأ المراجعة</button>}
          </div>
          <DismissTip id="srs">التكرار المتباعد: الكلمة التي تعرفها تتأخر، والتي تنساها ترجع قريباً.</DismissTip>
          <div className="wf-bar" role="tablist" aria-label="تصفية الكلمات">
            {FILTERS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={filter === id} className={'wf-btn' + (filter === id ? ' on' : '')} onClick={() => setFilter(id)}>
                {label} <span className="wcount">{counts[id]}</span>
              </button>
            ))}
          </div>
          <DismissTip id="flip">اضغط على البطاقة لتقلبها، وعلى ✕ مرتين لحذف الكلمة.</DismissTip>
          {shown.length ? (
            <div className="fc">
              {shown.map((k) => (
                <FlipCard key={k} k={k} />
              ))}
            </div>
          ) : (
            <div className="card words-empty">
              <p>{filter === 'due' ? 'لا توجد كلمات للمراجعة الآن. أحسنت!' : 'لا توجد كلمات معروفة بعد. راجع كلماتك لتنتقل إلى هنا.'}</p>
            </div>
          )}
          {sure ? (
            <div className="clr-row">
              <button type="button" className="btn del" id="clr" onClick={() => { clearWords(); setSure(false); }}>تأكيد مسح كل الكلمات</button>
              <button type="button" className="btn" id="clrx" onClick={() => setSure(false)}>إلغاء</button>
            </div>
          ) : (
            <button type="button" className="btn" id="clr" onClick={() => setSure(true)}>مسح القائمة كلها</button>
          )}
        </>
      )}
    </div>
  );
}
