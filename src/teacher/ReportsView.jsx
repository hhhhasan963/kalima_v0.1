import { useContext, useEffect, useState } from 'react';
import Hero, { HeroText, UiContext } from '../components/Hero.jsx';
import { KIND_LABEL, listReports, reportsError, setReportStatus } from '../lib/reportsApi.js';
import { ago } from '../lib/usersView.js';

// بلاغات الطلاب عن أسئلة وترجمات (زر «أبلغ عن خطأ» في التطبيق)
export default function ReportsView() {
  const { v, go } = useContext(UiContext);
  const active = v === 'reports';
  const [status, setStatus] = useState('open');
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');

  const load = (s = status) =>
    listReports(s)
      .then((r) => {
        setList(r || []);
        setErr('');
      })
      .catch((e) => setErr(reportsError(e)));

  useEffect(() => {
    if (active) {
      setList(null);
      load(status);
    }
  }, [active, status]);

  const mark = async (r) => {
    try {
      await setReportStatus(r.id, status === 'open' ? 'done' : 'open');
      setList((l) => (l || []).filter((x) => x.id !== r.id));
    } catch {
      setErr('تعذّر تحديث البلاغ.');
    }
  };

  return (
    <div id="rpv" className="vw">
      <Hero title="بلاغات المحتوى" sig="reports">
        <HeroText badge="للمعلمين" title="بلاغات المحتوى" sub="أخطاء أبلغ عنها الطلاب في الأسئلة والترجمة" />
      </Hero>

      <div className="nbx-chips" role="tablist" aria-label="حالة البلاغات">
        <button type="button" role="tab" aria-selected={status === 'open'} onClick={() => setStatus('open')}>مفتوحة</button>
        <button type="button" role="tab" aria-selected={status === 'done'} onClick={() => setStatus('done')}>تمت معالجتها</button>
      </div>

      {err && <div className="card stc-err">{err}</div>}
      {!err && !list && <div className="card">جارٍ التحميل…</div>}
      {list && !list.length && <div className="card">{status === 'open' ? 'لا توجد بلاغات مفتوحة. 👍' : 'لا توجد بلاغات معالجة بعد.'}</div>}

      <div className="rpv-list">
        {(list || []).map((r) => (
          <div key={r.id} className="card rpv-item">
            <div className="vrs-h">
              <b dir="ltr">{r.label}</b>
              <span className="nf-st scheduled">{KIND_LABEL[r.kind] || r.kind}</span>
              {r.changed && <span className="nf-st failed">تغيّر الدرس بعد البلاغ</span>}
            </div>
            {r.ctx && <p className="rps-ctx" dir="auto">{r.ctx}</p>}
            {r.note && <p className="rpv-note">{r.note}</p>}
            <small className="nbx-h">{r.who || 'طالب'} · {ago(r.createdAt)}</small>
            <div className="nbx-btns">
              <button type="button" className="btn" onClick={() => go('edit/' + r.lessonId, { deep: true })}>فتح الدرس للتعديل</button>
              <button type="button" className="btn p" onClick={() => mark(r)}>{status === 'open' ? '✓ تمت المعالجة' : 'إعادة فتح'}</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
