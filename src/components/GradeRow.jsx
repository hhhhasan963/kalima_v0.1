import { useContext, useState } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { UiContext } from './Hero.jsx';
import Modal from './Modal.jsx';
import { call } from '../lib/teacherApi.js';
import { setGradeState, useGradeState } from '../lib/myGrade.js';

export default function GradeRow() {
  const { S, patch } = useStore();
  const { user, guest, preview } = useAuth();
  const { grades, gradeInfo } = useLessons();
  const { go } = useContext(UiContext);
  const { toast } = useFx();
  const { pending, rejected } = useGradeState();
  const [open, setOpen] = useState(false);
  const account = !!user && !guest && !preview;
  const title = (id) => grades.find((g) => g.id === id)?.title || id;

  const change = () => {
    if (account && S.grade) return setOpen(true);
    patch({ grade: null });
    go('home');
  };
  const send = (grade) =>
    call('request_grade', { p_grade: grade })
      .then(() => {
        setGradeState({ pending: grade });
        setOpen(false);
        toast(grade ? 'أُرسل الطلب إلى معلمك' : 'أُلغي الطلب');
      })
      .catch(() => toast('تعذّر الإرسال. تأكد من الاتصال.'));

  return (
    <div className="st-row">
      <span className="st-main">
        <small>الصف</small>
        <b>{gradeInfo ? gradeInfo.title : 'لم يُختر'}</b>
        {pending && <small>بانتظار موافقة المعلم: {title(pending)}</small>}
        {!pending && rejected && <small>رفض المعلم طلبك السابق</small>}
      </span>
      <button type="button" className="nm-edit" id="stg" onClick={pending ? () => send(null) : change}>{pending ? 'إلغاء الطلب' : 'تغيير'}</button>
      {open && (
        <Modal title="طلب تغيير الصف" onClose={() => setOpen(false)}>
          <small>يتغيّر صفك بعد موافقة معلمك.</small>
          {grades.filter((g) => g.id !== S.grade && g.access !== 'closed').map((g) => (
            <button type="button" className="goal-o" key={g.id} onClick={() => send(g.id)}><b>{g.title}</b></button>
          ))}
        </Modal>
      )}
    </div>
  );
}
