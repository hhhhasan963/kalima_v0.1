import { useContext, useState } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import { UiContext } from './Hero.jsx';
import Modal from './Modal.jsx';
import MyTeacher from './MyTeacher.jsx';
import { cleanPhone } from '../lib/profile.js';

function Row({ label, value, children }) {
  return (
    <div className="st-row">
      <span className="st-main">
        <small>{label}</small>
        <b dir="auto">{value}</b>
      </span>
      {children}
    </div>
  );
}

function NameModal({ onClose }) {
  const { S, patch } = useStore();
  const [fn, setFn] = useState(S.fn ?? (S.name || '').split(' ')[0]);
  const [ln, setLn] = useState(S.ln ?? (S.name || '').split(' ').slice(1).join(' '));
  const save = () => {
    patch({ fn: fn.trim(), ln: ln.trim(), name: [fn.trim(), ln.trim()].filter(Boolean).join(' ') });
    onClose();
  };
  return (
    <Modal title="تعديل الاسم" onClose={onClose}>
      <input maxLength={20} placeholder="الاسم" aria-label="الاسم" value={fn} onChange={(e) => setFn(e.target.value)} />
      <input maxLength={20} placeholder="الكنية" aria-label="الكنية" value={ln} onChange={(e) => setLn(e.target.value)} />
      <button type="button" className="btn p" id="namesave" disabled={!fn.trim()} onClick={save}>حفظ</button>
    </Modal>
  );
}

function PhoneModal({ onClose }) {
  const { S, patch } = useStore();
  const [v, setV] = useState(S.phone || '');
  const clean = cleanPhone(v);
  return (
    <Modal title="رقم الواتساب" onClose={onClose}>
      <input type="tel" inputMode="tel" dir="ltr" maxLength={20} placeholder="+963 9xx xxx xxx" aria-label="رقم الواتساب" value={v} onChange={(e) => setV(e.target.value)} />
      <small>اختياري. يُكتب مع رمز البلد، واتركه فارغاً لحذفه.</small>
      <button type="button" className="btn p" id="wasave" disabled={clean === null} onClick={() => { patch({ phone: clean }); onClose(); }}>حفظ</button>
    </Modal>
  );
}

// معلومات الطالب في «ملفي»
export default function InfoCard() {
  const { S, patch } = useStore();
  const { user, guest, preview } = useAuth();
  const { go } = useContext(UiContext);
  const { gradeInfo } = useLessons();
  const [edit, setEdit] = useState('');
  const isGuest = guest || !user;
  const close = () => setEdit('');
  const btn = (id, text, onClick) => (
    <button type="button" className="nm-edit" id={id} onClick={onClick}>{text}</button>
  );
  return (
    <>
      <p className="sec">معلوماتي</p>
      <div className="card st-group">
        <Row label="الاسم" value={S.name || 'بلا اسم'}>{btn('nameedit', 'تعديل', () => setEdit('name'))}</Row>
        <MyTeacher />
        <Row label="الصف" value={gradeInfo ? gradeInfo.title : 'لم يُختر'}>
          {btn('stg', 'تغيير', () => { patch({ grade: null }); go('home'); })}
        </Row>
        <Row label="البريد" value={isGuest || preview ? 'زائر' : user.email} />
        {!isGuest && (
          <Row label="رقم الواتساب" value={S.phone ? <bdi dir="ltr">{S.phone}</bdi> : 'لم يُضف'}>
            {btn('waedit', S.phone ? 'تعديل' : 'إضافة', () => setEdit('wa'))}
          </Row>
        )}
      </div>
      {edit === 'name' && <NameModal onClose={close} />}
      {edit === 'wa' && <PhoneModal onClose={close} />}
    </>
  );
}
