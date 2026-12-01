import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import {
  ACCESS_TYPES,
  STREAMS,
  SUBJECTS,
  bookIdOf,
  gradeIdOf,
  streamLabel,
  subjectLabel,
  validateBookForm,
  validateGradeForm,
} from '../lib/lessonFile.js';
import { useFx } from '../hooks/useFx.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import Acc from './Acc.jsx';

export function rpcError(err) {
  const msg = (err && err.message) || '';
  if (err && err.code === '42501') return 'ليس لديك صلاحية معلم.';
  if (err && (err.code === 'PGRST202' || err.code === '42883' || /could not find the function|does not exist/i.test(msg)))
    return 'دالة الخادم غير موجودة في قاعدة البيانات (teacher_save_grade أو teacher_save_book). راجع supabase/README.md.';
  if (/fetch|network/i.test(msg)) return 'تعذّر الاتصال بالإنترنت.';
  return msg || 'حدث خطأ غير متوقع.';
}

const ACCESS_ICON = { open: '🔓', members: '🔒', closed: '⛔' };

function Errors({ errs }) {
  if (!errs.length) return null;
  return (
    <ul className="cm-errs">
      {errs.map((e, i) => (
        <li key={i}>{e}</li>
      ))}
    </ul>
  );
}

// ===== إضافة صف =====
function AddGradeForm({ existingIds, onDone }) {
  const { toast } = useFx();
  const { reload } = useLessons();
  const [f, setF] = useState({ subject: SUBJECTS[0][0], grade: '', title: '', stream: null, access: 'closed' });
  const [errs, setErrs] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const n = Number(f.grade);
  const previewId = Number.isInteger(n) && n > 0 ? gradeIdOf(n, f.stream, f.subject) : '—';

  const submit = async (e) => {
    e.preventDefault();
    const er = validateGradeForm(f, existingIds);
    setErrs(er);
    if (er.length) return;
    setBusy(true);
    // الدالة الموجودة في قاعدة البيانات: teacher_save_grade (الرقم في الحقل number، وبدون id = إضافة صف جديد)
    const { data, error } = await supabase.rpc('teacher_save_grade', {
      p: { subject: f.subject, number: n, stream: f.stream || null, title: f.title.trim(), access: f.access },
    });
    setBusy(false);
    if (error) return setErrs([rpcError(error)]);
    toast('✓ ' + (data ? String(data) : 'أُضيف الصف'));
    await reload();
    onDone();
  };

  return (
    <form className="card cm-form" onSubmit={submit} noValidate>
      <label className="cm-f">
        المادة
        <select value={f.subject} onChange={(e) => set({ subject: e.target.value })} disabled={busy}>
          {SUBJECTS.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </label>
      <label className="cm-f">
        رقم الصف
        <input type="number" inputMode="numeric" min="1" max="13" step="1" value={f.grade} onChange={(e) => set({ grade: e.target.value })} placeholder="مثل 9" disabled={busy} dir="ltr" />
      </label>
      <label className="cm-f">
        الاسم الذي يظهر في التطبيق
        <input type="text" maxLength={60} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="مثل: الصف التاسع" disabled={busy} />
      </label>
      <label className="cm-f">
        نوع الصف
        <select value={f.stream ?? ''} onChange={(e) => set({ stream: e.target.value || null })} disabled={busy}>
          {STREAMS.map(([v, l]) => (
            <option key={String(v)} value={v ?? ''}>{l}</option>
          ))}
        </select>
      </label>
      <label className="cm-f">
        القفل عند الإضافة
        <select value={f.access} onChange={(e) => set({ access: e.target.value })} disabled={busy}>
          {ACCESS_TYPES.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </label>
      <p className="tip cm-prev">معرّف الصف: <b dir="ltr">{previewId}</b></p>
      <Errors errs={errs} />
      <div className="cm-act">
        <button className="cb" type="submit" disabled={busy}>{busy ? 'جارٍ الإضافة…' : 'إضافة الصف'}</button>
        <button className="btn" type="button" onClick={onDone} disabled={busy}>إلغاء</button>
      </div>
    </form>
  );
}

// ===== إضافة كتاب لصف =====
function AddBookForm({ grade, existingIds, onDone }) {
  const { toast } = useFx();
  const { reload } = useLessons();
  const [f, setF] = useState({ code: '', title: '', titleAr: '', subtitle: '', listTitle: '' });
  const [errs, setErrs] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  const submit = async (e) => {
    e.preventDefault();
    const er = validateBookForm(f, grade.id, existingIds);
    setErrs(er);
    if (er.length) return;
    // اسم واحد يكفي: الناقص يأخذ قيمة الآخر
    const en = f.title.trim();
    const ar = f.titleAr.trim();
    setBusy(true);
    // الدالة الموجودة في قاعدة البيانات: teacher_save_book (معرّف الصف في الحقل grade)
    const { data, error } = await supabase.rpc('teacher_save_book', {
      p: {
        grade: grade.id,
        code: f.code.trim().toLowerCase(),
        title: en || ar,
        titleAr: ar || en,
        subtitle: f.subtitle.trim() || null,
        listTitle: f.listTitle.trim() || null,
      },
    });
    setBusy(false);
    if (error) return setErrs([rpcError(error)]);
    toast('✓ ' + (data ? String(data) : 'أُضيف الكتاب'));
    await reload();
    onDone();
  };

  return (
    <form className="cm-form cm-bookform" onSubmit={submit} noValidate>
      <label className="cm-f">
        رمز الكتاب (حروف إنكليزية)
        <input type="text" value={f.code} maxLength={4} onChange={(e) => set({ code: e.target.value.replace(/[^a-z]/gi, '').toLowerCase() })} placeholder="مثل sb" disabled={busy} dir="ltr" autoCapitalize="none" />
      </label>
      <label className="cm-f">
        الاسم بالإنكليزي
        <input type="text" value={f.title} maxLength={60} onChange={(e) => set({ title: e.target.value })} placeholder="Student’s Book" disabled={busy} dir="ltr" />
      </label>
      <label className="cm-f">
        الاسم بالعربي
        <input type="text" value={f.titleAr} maxLength={60} onChange={(e) => set({ titleAr: e.target.value })} placeholder="كتاب الطالب" disabled={busy} />
      </label>
      <label className="cm-f">
        وصف قصير (اختياري، يظهر تحت اسم الكتاب)
        <input type="text" value={f.subtitle} maxLength={80} onChange={(e) => set({ subtitle: e.target.value })} disabled={busy} />
      </label>
      <label className="cm-f">
        عنوان قائمة الدروس (اختياري)
        <input type="text" value={f.listTitle} maxLength={60} onChange={(e) => set({ listTitle: e.target.value })} placeholder="الدروس" disabled={busy} />
      </label>
      <p className="tip cm-prev">معرّف الكتاب: <b dir="ltr">{f.code ? bookIdOf(grade.id, f.code) : '—'}</b></p>
      <Errors errs={errs} />
      <div className="cm-act">
        <button className="cb" type="submit" disabled={busy}>{busy ? 'جارٍ الإضافة…' : 'إضافة الكتاب'}</button>
        <button className="btn" type="button" onClick={onDone} disabled={busy}>إلغاء</button>
      </div>
    </form>
  );
}

// ===== بطاقة صف: القفل + كتبه + إضافة كتاب (البيانات من teacher_list_structure: رقم الصف والمادة والفرع وعدد دروس كل كتاب) =====
function GradeCard({ g, bookIds, onChanged }) {
  const { toast } = useFx();
  const { reload } = useLessons();
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);

  const setAccess = async (access) => {
    setBusy(true);
    const { error } = await supabase.rpc('teacher_set_grade_access', { p_id: g.id, p_access: access });
    setBusy(false);
    if (error) return toast(rpcError(error), 4500);
    toast('✓ تم تغيير قفل الصف');
    await onChanged();
    await reload();
  };

  return (
    <div className="card cm-grade">
      <div className="cm-h">
        <span className="lrow-n">{g.number}</span>
        <div className="cm-t">
          <b>{g.title}</b>
          <small>
            {subjectLabel(g.subject)}
            {g.stream ? ' · ' + streamLabel(g.stream) : ''} · <span dir="ltr">{g.id}</span>
          </small>
        </div>
        <span className="cm-ai" title="القفل الحالي">{ACCESS_ICON[g.access]}</span>
      </div>
      <label className="lrow-lock">
        قفل الصف
        <select value={g.access} disabled={busy} onChange={(e) => setAccess(e.target.value)}>
          {ACCESS_TYPES.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </label>
      <div className="cm-books">
        {g.books.length === 0 && <span className="mu">لا توجد كتب بعد.</span>}
        {g.books.map((b) => (
          <span className="bchip" key={b.id}>
            <b dir="ltr">{b.code}</b> {b.titleAr !== b.title ? b.titleAr + ' · ' : ''}<span dir="ltr">{b.title}</span> · {b.lessons} درس
          </span>
        ))}
      </div>
      {adding ? (
        <AddBookForm grade={g} existingIds={bookIds} onDone={() => { setAdding(false); onChanged(); }} />
      ) : (
        <button className="btn cm-addbtn" onClick={() => setAdding(true)} disabled={busy}>＋ إضافة كتاب لهذا الصف</button>
      )}
    </div>
  );
}

// ===== قسم «الصفوف والكتب» في صفحة المعلم =====
export default function CatalogManager() {
  const [open, setOpen] = useState(false);
  const [structure, setStructure] = useState(null);
  const [err, setErr] = useState('');
  const [addingGrade, setAddingGrade] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('teacher_list_structure');
    if (error) setErr(rpcError(error));
    else {
      setErr('');
      setStructure(Array.isArray(data) ? data : []);
    }
  }, []);
  useEffect(() => {
    if (open && structure === null) load();
  }, [open, structure, load]);

  const gradeIds = (structure || []).map((g) => g.id);
  const bookIds = (structure || []).flatMap((g) => g.books.map((b) => b.id));
  const meta = structure ? `${structure.length} صف · ${bookIds.length} كتاب` : '';

  return (
    <Acc title="الصفوف والكتب" meta={meta} open={open} onToggle={() => setOpen((o) => !o)}>
      <p className="tip">
        القفل: <b>مفتوح للجميع</b> · <b>للمسجّلين فقط</b> (الزائر لا يدخل الصف ولا يقرأ دروسه) · <b>مقفل للجميع</b> («قريباً»). القفل مفروض في قاعدة البيانات، وفوقه قفل كل درس على حدة.
      </p>
      {err && <div className="card trow failed"><p className="trow-n bad">{err}</p></div>}
      {structure === null && !err && <div className="card">جارٍ التحميل…</div>}
      {(structure || []).map((g) => (
        <GradeCard key={g.id} g={g} bookIds={bookIds} onChanged={load} />
      ))}
      {structure && (addingGrade ? (
        <AddGradeForm existingIds={gradeIds} onDone={() => { setAddingGrade(false); load(); }} />
      ) : (
        <button className="cb" onClick={() => setAddingGrade(true)}>＋ إضافة صف جديد</button>
      ))}
    </Acc>
  );
}
