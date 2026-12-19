import { useState } from 'react';
import Sheet from './Sheet.jsx';
import Icon from './Icon.jsx';
import { canvasToBlob, renderResultCanvas } from '../lib/render.js';
import { canvasToPdf } from '../lib/pdf.js';
import { shareBlob } from '../lib/share.js';

// نافذة المشاركة: صورة PNG أو ملف PDF
export default function ShareSheet({ open, onClose, student, fetchedAt, onToast }) {
  const [busy, setBusy] = useState(null);

  const go = async (kind) => {
    setBusy(kind);
    try {
      const cv = await renderResultCanvas({ student, fetchedAt });
      const blob = kind === 'png' ? await canvasToBlob(cv, 'image/png') : await canvasToPdf(cv);
      const r = await shareBlob(blob, `alamati-${student.id}.${kind}`, 'علاماتي لايت');
      if (r === 'downloaded') onToast('تم تنزيل الملف');
      if (r !== 'cancelled') onClose();
    } catch {
      onToast('تعذّر تجهيز الملف');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet open={open} onClose={busy ? () => {} : onClose} title="مشاركة النتيجة">
      <div className="share-opts">
        <button className="share-opt" onClick={() => go('png')} disabled={!!busy}>
          <Icon name="image" size={26} />
          <b>صورة</b>
          <small>{busy === 'png' ? 'جاري التجهيز...' : 'PNG'}</small>
        </button>
        <button className="share-opt" onClick={() => go('pdf')} disabled={!!busy}>
          <Icon name="file" size={26} />
          <b>ملف PDF</b>
          <small>{busy === 'pdf' ? 'جاري التجهيز...' : 'صفحة واحدة'}</small>
        </button>
      </div>
    </Sheet>
  );
}
