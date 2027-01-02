import { useContext, useEffect, useState } from 'react';
import { UiContext } from '../components/Hero.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import { compareLessons } from '../lib/lessonFile.js';
import { call } from '../lib/teacherApi.js';

// دروس المعلم: صف ← كتاب (قابل للطي) ← درس (قابل للطي)، وكلها مطوية أولاً
export default function MyLessons() {
  const { v, nav, go } = useContext(UiContext);
  const { toast } = useFx();
  const { catalog } = useLessons();
  const [list, setList] = useState(null);
  const [quota, setQuota] = useState(null);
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
  const shown = all.filter((l) => l.mine || !copied.has(l.id)).sort(compareLessons);
  const gradeTitle = (id) => catalog.grades.find((x) => x.id === id)?.title || id;
  const order = (id) => catalog.grades.findIndex((x) => x.id === id);
  const grades = [...new Set(shown.map((l) => l.grade))].sort((a, b) => order(a) - order(b));

  const lesson = (l) => (
    <details key={l.id} className="fold les">
      <summary>
        <b dir="ltr">{l.label} · {l.title}</b>
        <small>
          {l.mine ? '⭐ نسختي' : 'النسخة الأصلية'}
          {l.myHidden ? ' · مخفي' : ''}
          {l.myLocked ? ' · مقفل' : ''}
          {l.sourceChanged ? ' · ⚠️ الأصل تغيّر' : ''}
        </small>
      </summary>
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
    </details>
  );

  return (
    <>
      <div className="card acct">
        <div>
          <b>دروسك الخاصة {quota ? `${quota.used} من ${quota.limit}` : ''}</b>
          <small>يراها طلابك فقط</small>
        </div>
        <button className="btn p" onClick={() => go('upload', { deep: true })}>⬆ رفع درس</button>
      </div>
      {!list && <div className="card">جارٍ التحميل…</div>}
      {grades.map((g) => {
        const inGrade = shown.filter((l) => l.grade === g);
        const books = [...new Map(inGrade.map((l) => [l.bookId, l])).values()];
        return (
          <div key={g}>
            <p className="sec">{gradeTitle(g)}</p>
            {books.map((b) => {
              const ls = inGrade.filter((l) => l.bookId === b.bookId);
              const title = catalog.books.find((x) => x.id === b.bookId)?.title || b.bookTitle;
              return (
                <details key={b.bookId} className="card fold book">
                  <summary><b>{b.bookTitle}<br /><bdi dir="ltr">{title}</bdi></b><small>{ls.length} دروس</small></summary>
                  {ls.map(lesson)}
                </details>
              );
            })}
          </div>
        );
      })}
    </>
  );
}
