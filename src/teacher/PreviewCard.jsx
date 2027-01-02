import { useState } from 'react';
import { useMode } from '../hooks/useMode.jsx';
import { Ico } from '../components/Icons.jsx';
import Modal from '../components/Modal.jsx';

const OPTIONS = [
  ['guest', 'زائر بدون تسجيل', 'الدرس الأول من كل كتاب مفتوح، والباقي مقفل.'],
  ['student', 'طالب مسجّل', 'ما يراه طلابك، مع نسخك وما أخفيته أو قفلته.'],
  ['all', 'كل الدروس', 'كل الدروس المنشورة مفتوحة، حتى ما أخفيته أو قفلته.'],
];

// معاينة تطبيق الطالب: زر واحد يفتح نافذة الخيارات. العودة من «ملفي» داخل المعاينة
export default function PreviewCard() {
  const { startPreview } = useMode();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="card nbx-set" id="pv-open" onClick={() => setOpen(true)}>
        <Ico n="eye" />
        <b>معاينة كطالب</b>
        <span className="go">فتح ›</span>
      </button>
      {open && (
        <Modal title="معاينة كطالب" onClose={() => setOpen(false)}>
          {OPTIONS.map(([k, t, d]) => (
            <button type="button" className="goal-o" id={'pv-' + k} key={k} onClick={() => { setOpen(false); startPreview(k); }}>
              <b>{t}</b>
              <small>{d}</small>
            </button>
          ))}
          <small>لا يُحتسب نشاطك في إحصاءات الطلاب، ولا يتغيّر أي تقدّم محفوظ.</small>
        </Modal>
      )}
    </>
  );
}
