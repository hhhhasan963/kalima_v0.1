import { useContext, useEffect, useState } from 'react';
import Hero, { HeroText, UiContext } from '../components/Hero.jsx';
import { sendPush } from '../lib/notify.js';
import { listUsers } from '../lib/usersApi.js';
import { userName, ago } from '../lib/usersView.js';
import {
  assignmentDetail, assignmentsError, cancelAssignment, createAssignment, deleteAssignment, listAssignments, listLessonsForAssign,
} from '../lib/assignmentsApi.js';
import { STATUS_LABEL, announcement, defaultDue, dueInfo, reminder, unfinishedIds, validateAssignment } from '../lib/assignmentsView.js';

const MIN_OPTIONS = [0, 50, 60, 70, 80, 90];
const blank = () => ({ lessonId: '', note: '', due: defaultDue(), minPct: 0, all: true, picked: [], notify: true });

// واجبات المعلم: درس (اختباره) بموعد نهائي لكل الطلاب أو لمحددين، ومتابعة من أنجز
export default function AssignmentsView() {
  const { v } = useContext(UiContext);
  const active = v === 'assignments';
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [lessons, setLessons] = useState([]);
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(null); // null = النموذج مغلق
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null); // واجب مفتوح تفصيله
  const [detail, setDetail] = useState({});
  const [sure, setSure] = useState('');

  const load = () =>
    listAssignments()
      .then((r) => {
        setList(r || []);
        setErr('');
      })
      .catch((e) => setErr(assignmentsError(e)));

  useEffect(() => {
    if (!active) return setSure('');
    load();
    listLessonsForAssign().then((r) => setLessons((r || []).filter((l) => l.published && l.access !== 'closed' && !l.myHidden && !l.myLocked))).catch(() => {});
    listUsers().then((r) => setUsers((r || []).filter((u) => !u.isTeacher))).catch(() => {});
  }, [active]);

  const lessonName = (l) => `${l.label} — ${l.titleAr || l.title || ''}`;
  const labelOf = (id) => (lessons.find((l) => l.id === id) || {}).label || id;

  const create = async () => {
    const errs = validateAssignment(form);
    if (errs.length) return setMsg(errs[0]);
    if (!form.all && !form.picked.length) return setMsg('اختر طالباً واحداً على الأقل');
    setBusy(true);
    setMsg('');
    const dueIso = new Date(form.due).toISOString();
    const userIds = form.all ? null : form.picked;
    try {
      const created = await createAssignment({ lessonId: form.lessonId, note: form.note.trim(), dueIso, minPct: form.minPct, userIds });
      let note = 'تم إنشاء الواجب.';
      // نجلب المستهدفين دائماً، ونفرّق بين «لا أحد» و«تعذّر التحقق»
      let ids = null;
      try {
        ids = ((await assignmentDetail(created.id)).students || []).map((s) => s.id);
      } catch {
        note += ' الواجب أُنشئ، لكن تعذّر التحقق من المستهدفين' + (form.notify ? '، ولم يُرسل الإشعار.' : '.');
      }
      if (ids && !ids.length) note += ' لا طالب مستهدف الآن (لا أحد في صف هذا الدرس).';
      else if (ids && form.notify) {
        try {
          const r = await sendPush({ ...announcement({ label: labelOf(form.lessonId), dueAt: dueIso, note: form.note.trim() }), userIds: ids, category: 'reminder' });
          note += r.total ? ` أُرسل إشعار إلى ${r.sent} من ${r.total} جهازاً.` : ' لا أجهزة مسجّلة للإشعار.';
        } catch {
          note += ' تعذّر إرسال الإشعار (الواجب أُنشئ).';
        }
      }
      setMsg(note);
      setForm(null);
      await load();
    } catch (e) {
      setMsg(assignmentsError(e));
    }
    setBusy(false);
  };

  const toggle = async (a) => {
    if (open === a.id) return setOpen(null);
    setOpen(a.id);
    if (!detail[a.id]) {
      try {
        const d = await assignmentDetail(a.id);
        setDetail((x) => ({ ...x, [a.id]: d }));
      } catch (e) {
        setMsg(assignmentsError(e));
      }
    }
  };

  const confirm = async (id, fn) => {
    if (sure !== id) return setSure(id); // الضغطة الأولى تطلب التأكيد
    setSure('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setMsg(assignmentsError(e));
    }
    setBusy(false);
  };

  const remind = (a) =>
    confirm('rem:' + a.id, async () => {
      const ids = unfinishedIds(detail[a.id] && detail[a.id].students);
      if (!ids.length) return setMsg('كل المستهدفين أنجزوا.');
      const r = await sendPush({ ...reminder({ label: a.label, dueAt: a.dueAt }), userIds: ids, category: 'reminder' });
      setMsg(r.total ? `أُرسل التذكير إلى ${r.sent} من ${r.total} جهازاً.` : 'لا أجهزة مسجّلة لمن لم ينجز.');
    });

  const cancel = (a) =>
    confirm('can:' + a.id, async () => {
      await cancelAssignment(a.id);
      setOpen(null);
      setMsg('أُلغي الواجب.');
      await load();
    });

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  return (
    <div id="asv" className="vw">
      <Hero title="الواجبات" sig="assignments">
        <HeroText badge="للمعلمين" title="الواجبات" sub="اختبار درس بموعد نهائي ومتابعة من أنجز" />
      </Hero>

      {err && <div className="card stc-err">{err}</div>}
      {!form && <button type="button" className="btn p" disabled={!lessons.length} onClick={() => { setForm({ ...blank(), lessonId: lessons[0] ? lessons[0].id : '' }); setMsg(''); }}>+ واجب جديد</button>}

      {form && (
        <div className="card nf-form">
          <label>
            الدرس
            <select value={form.lessonId} onChange={(e) => set({ lessonId: e.target.value })} aria-label="الدرس">
              {lessons.map((l) => <option key={l.id} value={l.id}>{lessonName(l)}</option>)}
            </select>
          </label>
          <label>
            الموعد النهائي
            <input type="datetime-local" value={form.due} onChange={(e) => set({ due: e.target.value })} aria-label="الموعد النهائي" />
          </label>
          <label>
            نسبة النجاح المطلوبة
            <select value={form.minPct} onChange={(e) => set({ minPct: +e.target.value })} aria-label="نسبة النجاح">
              {MIN_OPTIONS.map((p) => <option key={p} value={p}>{p ? p + '٪ فأكثر' : 'أي محاولة كاملة'}</option>)}
            </select>
          </label>
          <input placeholder="ملاحظة للطلاب (اختيارية)" maxLength={120} value={form.note} onChange={(e) => set({ note: e.target.value })} aria-label="ملاحظة" />
          <label><input type="radio" checked={form.all} onChange={() => set({ all: true })} /> جميع طلاب صف الدرس</label>
          <label><input type="radio" checked={!form.all} onChange={() => set({ all: false })} /> طلاب محددون ({form.picked.length})</label>
          {!form.all && (
            <div className="nf-list">
              {users.map((u) => (
                <label key={u.id}>
                  <input type="checkbox" checked={form.picked.includes(u.id)} onChange={() => set({ picked: form.picked.includes(u.id) ? form.picked.filter((x) => x !== u.id) : [...form.picked, u.id] })} /> {userName(u)}
                </label>
              ))}
            </div>
          )}
          <label><input type="checkbox" checked={form.notify} onChange={(e) => set({ notify: e.target.checked })} /> أرسل إشعاراً بالواجب الآن</label>
          <small className="nbx-h">يُحسب الواجب منجزاً عندما ينهي الطالب اختبار الدرس (5 أسئلة فأكثر، بالنسبة المطلوبة) بعد إنشائه. النتيجة يرسلها التطبيق ولا يصحّحها الخادم، فهي مؤشر اجتهاد لا درجة رسمية.</small>
          <button type="button" className="btn p" disabled={busy} onClick={create}>{busy ? 'لحظة…' : 'إنشاء الواجب'}</button>
          <button type="button" className="btn" onClick={() => setForm(null)}>إلغاء</button>
        </div>
      )}
      {msg && <p role="status">{msg}</p>}

      {!err && !list && <div className="card">جارٍ التحميل…</div>}
      {list && !list.length && <div className="card">لا توجد واجبات فعّالة. أنشئ أول واجب.</div>}

      <div className="asv-list">
        {(list || []).map((a) => {
          const d = dueInfo(a.dueAt);
          const pct = a.targeted ? Math.round((a.done * 100) / a.targeted) : 0;
          const dt = detail[a.id];
          return (
            <div key={a.id} className="card asv-item">
              <div className="vrs-h">
                <b dir="ltr">{a.label}</b>
                <span className={'nf-st ' + (d.tone === 'late' ? 'failed' : d.tone === 'soon' ? 'scheduled' : '')}>{d.text}</span>
                <span className="nbx-h">{a.picked ? `${a.picked} طلاب محددون` : 'طلاب صف الدرس'}{a.minPct ? ` · نجاح ${a.minPct}٪` : ''}</span>
              </div>
              {a.title && <p className="rpv-note">{a.title}</p>}
              <div className="asv-bar" aria-label={`أنجز ${a.done} من ${a.targeted}`}><i style={{ width: pct + '%' }} /></div>
              <small className="nbx-h">أنجز {a.done} من {a.targeted}{a.late ? ` (منهم ${a.late} متأخراً)` : ''} · أُنشئ {ago(a.createdAt)}</small>
              <div className="nbx-btns">
                <button type="button" className="btn" onClick={() => toggle(a)}>{open === a.id ? 'إخفاء التفاصيل' : 'التفاصيل'}</button>
                <button
                  type="button"
                  className={'btn asv-del' + (sure === 'del:' + a.id ? ' del' : '')}
                  disabled={busy}
                  onClick={() => confirm('del:' + a.id, async () => { await deleteAssignment(a.id); setOpen(''); setMsg('حُذف الواجب.'); await load(); })}
                >
                  {sure === 'del:' + a.id ? 'تأكيد الحذف' : 'حذف'}
                </button>
              </div>
              {open === a.id && (
                <div className="asv-det">
                  {!dt && <small>جارٍ التحميل…</small>}
                  {dt && (
                    <>
                      {dt.students.map((s) => (
                        <div key={s.id} className="asv-row">
                          <span>{s.who}</span>
                          <span className={'nf-st ' + (s.status === 'done' ? '' : s.status === 'late' ? 'scheduled' : s.status === 'overdue' ? 'failed' : 'cancelled')}>
                            {STATUS_LABEL[s.status]}{s.pct != null ? ` · ${s.pct}٪` : ''}
                          </span>
                        </div>
                      ))}
                      {!dt.students.length && <small>لا مستهدفين.</small>}
                      <div className="nbx-btns">
                        <button type="button" className={'btn' + (sure === 'rem:' + a.id ? ' del' : '')} disabled={busy || !unfinishedIds(dt.students).length} onClick={() => remind(a)}>
                          {sure === 'rem:' + a.id ? 'تأكيد التذكير' : `🔔 تذكير لمن لم ينجز (${unfinishedIds(dt.students).length})`}
                        </button>
                        <button type="button" className={'btn' + (sure === 'can:' + a.id ? ' del' : '')} disabled={busy} onClick={() => cancel(a)}>
                          {sure === 'can:' + a.id ? 'تأكيد الإلغاء' : 'إلغاء الواجب'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
