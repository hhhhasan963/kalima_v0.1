import { useContext, useEffect, useState } from 'react';
import { UiContext } from '../components/Hero.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { call } from '../lib/teacherApi.js';
import { drawQrCard } from '../lib/qrCard.js';
import { shareImage } from '../lib/saveFile.js';

// «رمزي»: يعطيه المعلم لطلابه. تجديده لا يفصل الطلاب الحاليين
export default function CodeCard() {
  const { v } = useContext(UiContext);
  const { toast } = useFx();
  const [me, setMe] = useState(null);
  const [sure, setSure] = useState(false);
  const [card, setCard] = useState('');
  useEffect(() => {
    if (me?.code) drawQrCard(me.code, me.name).then(setCard).catch(() => setCard(''));
  }, [me?.code, me?.name]);
  const load = () =>
    call('teacher_my_code')
      .then(setMe)
      .catch(() => {});
  useEffect(() => {
    if (v === 'me') load();
    window.addEventListener('kalima:teacher-name', load); // تغيّر الاسم في «معلوماتي» فتتجدد البطاقة
    return () => window.removeEventListener('kalima:teacher-name', load);
  }, [v]);
  if (!me) return null;

  const run = (fn, ok) => fn().then(() => { toast(ok); load(); }).catch(() => toast('تعذّر تنفيذ الطلب.'));
  const copy = () => navigator.clipboard.writeText(me.code).then(() => toast('نُسخ الرمز'), () => toast('انسخ الرمز يدوياً'));

  return (
    <div className="card dacc" id="mycode">
      <b>رمزي</b>
      <b className="bigcode" dir="ltr">{me.code}</b>
      {card && <img className="qrcard" src={card} alt={'رمز QR للمعلم ' + me.code} />}
      <small>{me.students} طالباً ربطوا حسابهم بالرمز</small>
      {card && (
        <button type="button" className="btn" id="qrshare" onClick={() => shareImage(`kalima-${me.code}.png`, card, 'رمز المعلم في كلمة').catch(() => {})}>
          مشاركة كصورة
        </button>
      )}
      <button type="button" className="btn" onClick={copy}>نسخ</button>
      <button type="button" className="btn" onClick={() => (sure ? run(() => call('teacher_renew_code'), 'تجدّد الرمز').then(() => setSure(false)) : setSure(true))}>
        {sure ? 'تأكيد: الرمز القديم يتوقف' : 'تجديد الرمز'}
      </button>
    </div>
  );
}
