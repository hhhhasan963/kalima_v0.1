import { useContext, useEffect, useState } from 'react';
import { UiContext } from '../components/Hero.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import { compareLessons } from '../lib/lessonFile.js';
import { call } from '../lib/teacherApi.js';

// دروس المعلم العادي: نسخه الخاصة، وإخفاء/قفل دروس الأصل لطلابه
export default function MyLessons() {
  const { v, nav, go } = useContext(UiContext);
  const { toast } = useFx();
  const { catalog } = useLessons();
  const [list, setList] = useState(null);
  const [quota, setQuota] = useState(null);
  const [grade, setGrade] = useState('');
  const [sure, setSure] = useState('');
  const load = () =>
    Promise.all([call('teacher_list_lessons'), call('teacher_lesson_quota')])
      .then(([l, q]) => {
        setList(l || []);
        setQuota(q);
      })
      .catch(() => toast('تعذّر تحميل الدروس.'));
  useEffect(() => {
    if (v === 'teach') load();
  }, [v, nav]);

  const run = (fn) => fn().then(load).catch((e) => toast(e.message || 'تعذّر تنفيذ الطلب.'));
  const set = (l, hidden, locked) => run(() => call('teacher_set_lesson', { p_lesson: l.id, p_hidden: hidden, p_locked: locked }));
  const all = (list || []).filter((l) => l.mine || l.published); // المخفي من المدير لا يظهر
  const copied = new Set(all.filter((l) => l.mine && l.sourceId).map((l) => l.sourceId));
  const grades = [...new Set(all.map((l) => l.grade))];
  const g = grade || grades[0];
  const title = (id) => catalog.grades.find((x) => x.id === id)?.title || id;
  const shown = all.filter((l) => l.mine || (l.grade === g && !copied.has(l.id))).sort(compareLessons);

  return (
    <>
      <div className="card acct">
        <div>
          <b>دروسي الخاصة {quota ? `${quota.used} من ${quota.limit}` : ''}</b>
          <small>يراها طلابك فقط</small>
        </div>
        <button className="btn p" onClick={() => go('upload', { deep: true })}>⬆ رفع درس</button>
      </div>
      <div className="stc-chips">
        {grades.map((id) => (
          <button key={id} type="button" className={id === g ? 'on' : ''} onClick={() => setGrade(id)}>{title(id)}</button>
        ))}
      </div>
      {!list && <div className="card">جارٍ التحميل…</div>}
      {shown.map((l) => (
        <div key={l.id} className="card dacc">
          <b dir="ltr">{l.label} · {l.title}</b>
          <small>
            {l.mine ? '⭐ نسختي' : 'من الأصل'} · {title(l.grade)}
            {l.sourceChanged ? ' · ⚠️ الأصل تغيّر بعد نسخك' : ''}
          </small>
          <div className="lrow-a">
            <button type="button" className="btn" onClick={() => go('edit/' + l.id, { deep: true })}>{l.mine ? 'تعديل' : 'نسخ وتعديل'}</button>
            <button type="button" className="btn" onClick={() => go('stats/' + l.id, { deep: true })}>الإحصاء</button>
            {l.mine ? (
              <button type="button" className="btn dng" onClick={() => (sure === l.id ? run(() => call('teacher_delete_my_lesson', { p_id: l.id })) : setSure(l.id))}>
                {sure === l.id ? 'تأكيد' : l.sourceId ? 'العودة إلى الأصل' : 'حذف'}
              </button>
            ) : (
              <>
                <button type="button" className="btn" onClick={() => set(l, !l.myHidden, null)}>{l.myHidden ? 'إظهار' : 'إخفاء'}</button>
                <button type="button" className="btn" onClick={() => set(l, null, !l.myLocked)}>{l.myLocked ? 'فتح' : 'قفل'}</button>
              </>
            )}
          </div>
        </div>
      ))}
    </>
  );
}
