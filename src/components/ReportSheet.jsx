import { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth.jsx';
import { closeReport as onClose, useReportInfo } from '../lib/reportSheet.js';
import { useFx } from '../hooks/useFx.jsx';
import { REASONS, NOTE_MAX, composeNote, reportError, sendReport } from '../lib/reports.js';

// يرى زر البلاغ من له حساب فقط (لا الزائر ولا معاينة المعلم)
export const useReportAccess = () => {
  const { user, guest, preview } = useAuth();
  return !!user && !guest && !preview;
};

// نافذة «أبلغ عن خطأ» الوحيدة (في App). تُفتح بـ openReport({ lessonId, kind, ref, ctx })
export default function ReportSheet() {
  const info = useReportInfo();
  const open = !!info;
  useEffect(() => {
    if (!open) return undefined;
    const r = document.documentElement;
    const prev = [r.style.overflow, document.body.style.overflow];
    r.style.overflow = document.body.style.overflow = 'hidden';
    return () => {
      [r.style.overflow, document.body.style.overflow] = prev;
    };
  }, [open]);
  const { toast } = useFx();
  const [reason, setReason] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    setReason('');
    setText('');
    setErr('');
  }, [info]);

  if (!info) return null;
  const note = composeNote(reason, text);

  const send = async () => {
    if (!note) return setErr('اختر سبباً أو اكتب ملاحظة قصيرة.');
    setBusy(true);
    setErr('');
    try {
      await sendReport({ ...info, note });
      toast('شكراً! وصل بلاغك إلى المعلّم');
      onClose();
    } catch (e) {
      setErr(reportError(e));
    }
    setBusy(false);
  };

  return (
    <div className="rps" role="dialog" aria-modal="true" aria-labelledby="rps-t" onClick={onClose}>
      <div className="card rps-box" onClick={(e) => e.stopPropagation()}>
        <h3 id="rps-t">أبلغ عن خطأ</h3>
        {info.ctx && <p className="rps-ctx" dir="auto">{info.ctx}</p>}
        <div className="nbx-chips" role="radiogroup" aria-label="سبب البلاغ">
          {REASONS.map((r) => (
            <button key={r} type="button" role="radio" aria-checked={reason === r} aria-selected={reason === r} onClick={() => setReason(reason === r ? '' : r)}>
              {r}
            </button>
          ))}
        </div>
        <textarea rows={3} maxLength={NOTE_MAX} placeholder="ملاحظة (اختياري)" value={text} onChange={(e) => setText(e.target.value)} aria-label="ملاحظة" />
        {err && <p className="auth-err" role="alert">{err}</p>}
        <button type="button" className="btn p" disabled={busy} onClick={send}>{busy ? 'لحظة…' : 'إرسال البلاغ'}</button>
        <button type="button" className="btn" onClick={onClose}>إلغاء</button>
      </div>
    </div>
  );
}
