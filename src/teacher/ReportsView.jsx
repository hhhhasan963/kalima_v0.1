import { useContext, useEffect, useState } from 'react';
import Hero, { HeroText, UiContext } from '../components/Hero.jsx';
import { KIND_LABEL, deleteReport, listReports, reportsError, setReportBlock, setReportStatus } from '../lib/reportsApi.js';
import { sendPush } from '../lib/notify.js';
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

  const [sure, setSure] = useState(''); // الضغطة الأولى تطلب التأكيد
  const [msg, setMsg] = useState('');
  const act = async (key, run, done) => {
    if (sure !== key) return setSure(key);
    setSure('');
    try {
      await run();
      setMsg(done);
      await load();
    } catch {
      setMsg('تعذّر تنفيذ الطلب. تأكد من الاتصال ومن تشغيل supabase/moderation.sql.');
    }
  };
  const label = (key, text) => (sure === key ? 'تأكيد' : text);
  const warn = (r) =>
    sendPush({ title: 'تنبيه بشأن البلاغات', body: 'استعمل زر «أبلغ عن خطأ» للأخطاء الحقيقية فقط. تكرار البلاغات غير الجادة يوقف هذه الخاصية عن حسابك.', userIds: [r.userId], category: 'urgent' });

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

      {msg && <p role="status">{msg}</p>}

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
            <small className="nbx-h">{r.who || 'طالب'} · {ago(r.createdAt)}
              {r.today > 2 && ` · ${r.today} بلاغات خلال 24 ساعة`}
              {r.blocked && ' · محظور من البلاغات'}</small>
            <div className="nbx-btns">
              <button type="button" className="btn" onClick={() => go('edit/' + r.lessonId, { deep: true })}>فتح الدرس للتعديل</button>
              <button type="button" className="btn p" onClick={() => mark(r)}>{status === 'open' ? '✓ تمت المعالجة' : 'إعادة فتح'}</button>
              <button type="button" className="btn" onClick={() => act('d' + r.id, () => deleteReport(r.id), 'حُذف البلاغ.')}>{label('d' + r.id, 'حذف')}</button>
              {r.userId && !r.blocked && (
                <button type="button" className="btn" onClick={() => act('w' + r.id, () => warn(r), 'أُرسل التنبيه.')}>{label('w' + r.id, 'إرسال تنبيه')}</button>
              )}
              {r.userId && (
                <button type="button" className="btn" onClick={() => act('b' + r.id, () => setReportBlock(r.userId, !r.blocked), r.blocked ? 'أُلغي الحظر.' : 'حُظر من إرسال البلاغات.')}>
                  {label('b' + r.id, r.blocked ? 'إلغاء الحظر' : 'حظر من البلاغات')}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
