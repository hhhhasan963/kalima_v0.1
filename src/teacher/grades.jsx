import { useContext, useEffect, useState } from 'react';
import { UiContext } from '../components/Hero.jsx';
import Modal from '../components/Modal.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import { call } from '../lib/teacherApi.js';

// صفوف طلاب المعلم وطلبات تغييرها
export function useStudentGrades(view) {
  const { v } = useContext(UiContext);
  const [list, setList] = useState([]);
  const load = () => call('teacher_student_grades').then((d) => setList(d || [])).catch(() => {});
  useEffect(() => {
    if (v === view) load();
  }, [v]);
  return [list, load];
}

export function GradeManager() {
  const { grades } = useLessons();
  const { toast } = useFx();
  const [list, load] = useStudentGrades('users');
  const [pick, setPick] = useState(null);
  const [all, setAll] = useState(false);
  const title = (id) => grades.find((g) => g.id === id)?.title || id;
  const run = (fn, args, ok) =>
    call(fn, args)
      .then(() => {
        toast(ok);
        setPick(null);
        return load();
      })
      .catch(() => toast('تعذّر تنفيذ الطلب.'));
  const waiting = list.filter((s) => s.pending);

  return (
    <>
      {waiting.map((s) => (
        <div className="card dacc greq" key={s.id}>
          <b>{s.name} يطلب تغيير صفه</b>
          <small>من {title(s.grade)} إلى {title(s.pending)}</small>
          <div className="lrow-a">
            <button type="button" className="btn p" onClick={() => run('teacher_set_student_grade', { p_user: s.id, p_grade: s.pending }, 'تمت الموافقة')}>موافقة</button>
            <button type="button" className="btn" onClick={() => run('teacher_reject_grade', { p_user: s.id }, 'رُفض الطلب')}>رفض</button>
          </div>
        </div>
      ))}
      {list.length > 0 && (
        <details className="card fold" open={all} onToggle={(e) => setAll(e.currentTarget.open)}>
          <summary>صفوف الطلاب ({list.length})</summary>
          {list.map((s) => (
            <div className="st-row" key={s.id}>
              <span className="st-main"><b>{s.name}</b><small>{title(s.grade)}</small></span>
              <button type="button" className="nm-edit" onClick={() => setPick(s)}>تغيير الصف</button>
            </div>
          ))}
        </details>
      )}
      {pick && (
        <Modal title={'صف ' + pick.name} onClose={() => setPick(null)}>
          {grades.filter((g) => g.access !== 'closed').map((g) => (
            <button type="button" className={'goal-o' + (g.id === pick.grade ? ' on' : '')} key={g.id} onClick={() => run('teacher_set_student_grade', { p_user: pick.id, p_grade: g.id }, 'تغيّر الصف')}><b>{g.title}</b></button>
          ))}
        </Modal>
      )}
    </>
  );
}
