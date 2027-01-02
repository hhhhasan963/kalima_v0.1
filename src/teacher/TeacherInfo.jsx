import { useContext, useEffect, useState } from 'react';
import { UiContext } from '../components/Hero.jsx';
import { NameModal, PhoneModal } from '../components/InfoCard.jsx';
import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { call } from '../lib/teacherApi.js';
import { supabase } from '../lib/supabase.js';

// «معلوماتي» للمعلم. الاسم هو نفسه الظاهر للطلاب
export default function TeacherInfo() {
  const { v } = useContext(UiContext);
  const { S } = useStore();
  const { user } = useAuth();
  const { grades } = useLessons();
  const { toast } = useFx();
  const [shown, setShown] = useState('');
  const [edit, setEdit] = useState('');
  const [allowed, setAllowed] = useState(undefined); // صفوف يحددها المدير، وnull = كل الصفوف
  useEffect(() => {
    if (v !== 'me') return;
    call('teacher_my_code').then((d) => setShown(d?.name || '')).catch(() => {});
    supabase
      .from('teachers')
      .select('grades')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data, error }) => !error && setAllowed(data?.grades || null));
  }, [v]);
  const close = () => setEdit('');
  const publish = (full) =>
    call('teacher_set_display_name', { p_name: full.slice(0, 40) })
      .then(() => {
        setShown(full);
        window.dispatchEvent(new Event('kalima:teacher-name'));
      })
      .catch(() => toast('حُفظ على جهازك، وتعذّر إظهاره للطلاب. أعد المحاولة مع الاتصال.'));
  const row = (label, value, action) => (
    <div className="st-row">
      <span className="st-main"><small>{label}</small><b dir="auto">{value}</b></span>
      {action}
    </div>
  );
  const btn = (id, text, k) => <button type="button" className="nm-edit" id={id} onClick={() => setEdit(k)}>{text}</button>;

  return (
    <>
      <p className="sec">معلوماتي</p>
      <div className="card st-group">
        {row('الاسم الظاهر للطلاب', shown || S.name || 'المعلم', btn('tname', 'تعديل', 'name'))}
        {row('الصفوف', allowed === undefined ? '…' : allowed === null ? 'كل الصفوف' : grades.filter((g) => allowed.includes(g.id)).map((g) => g.title).join('، '))}
        {row('البريد', user?.email || '')}
        {row('رقم الواتساب', S.phone ? <bdi dir="ltr">{S.phone}</bdi> : 'لم يُضف', btn('twa', S.phone ? 'تعديل' : 'إضافة', 'wa'))}
      </div>
      {edit === 'name' && <NameModal onClose={close} onSaved={publish} />}
      {edit === 'wa' && <PhoneModal onClose={close} />}
    </>
  );
}
