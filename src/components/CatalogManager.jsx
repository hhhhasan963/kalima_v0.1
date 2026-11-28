import { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import {
  ACCESS_TYPES,
  STREAMS,
  SUBJECTS,
  bookIdOf,
  gradeIdOf,
  gradeNumberOf,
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
const gradeNo = (g) => gradeNumberOf(g.id);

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
        <input type="number" inputMode="numeric" min="1" max="12" step="1" value={f.grade} onChange={(e) => set({ grade: e.target.value })} placeholder="مثل 9" disabled={busy} dir="ltr" />
      </label>
      <label className="cm-f">
        الاسم الذي يظهر في التطبيق
        <input type="text" maxLength={40} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="مثل: الصف التاسع" disabled={busy} />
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

// ===== بطاقة صف: القفل + كتبه + إضافة كتاب =====
function GradeCard({ g, books, bookIds }) {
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
    await reload();
  };

  return (
    <div className="card cm-grade">
      <div className="cm-h">
        <span className="lrow-n">{gradeNo(g)}</span>
        <div className="cm-t">
          <b>{g.title}</b>
          <small>
            {subjectLabel(g.subject || 'english')}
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
        {books.length === 0 && <span className="mu">لا توجد كتب بعد.</span>}
        {books.map((b) => (
          <span className="bchip" key={b.id}>
            <b dir="ltr">{b.code}</b> {b.titleAr !== b.title ? b.titleAr + ' · ' : ''}<span dir="ltr">{b.title}</span>
          </span>
        ))}
      </div>
      {adding ? (
        <AddBookForm grade={g} existingIds={bookIds} onDone={() => setAdding(false)} />
      ) : (
        <button className="btn cm-addbtn" onClick={() => setAdding(true)} disabled={busy}>＋ إضافة كتاب لهذا الصف</button>
      )}
    </div>
  );
}

// ===== قسم «الصفوف والكتب» في صفحة المعلم =====
export default function CatalogManager() {
  const { catalog } = useLessons();
  const [open, setOpen] = useState(false);
  const [addingGrade, setAddingGrade] = useState(false);
  const gradeIds = catalog.grades.map((g) => g.id);
  const bookIds = catalog.books.map((b) => b.id);

  return (
    <Acc title="الصفوف والكتب" meta={`${catalog.grades.length} صف · ${catalog.books.length} كتاب`} open={open} onToggle={() => setOpen((o) => !o)}>
      <p className="tip">
        القفل: <b>مفتوح للجميع</b> · <b>للمسجّلين فقط</b> (الزائر يرى الصف مقفلاً) · <b>مقفل للجميع</b> («قريباً»). قفل الصف يحدد من يدخل الصف نفسه، أما الدروس فلكل منها قفلها الخاص.
      </p>
      {catalog.grades.map((g) => (
        <GradeCard key={g.id} g={g} books={catalog.books.filter((b) => b.grade === g.id)} bookIds={bookIds} />
      ))}
      {addingGrade ? (
        <AddGradeForm existingIds={gradeIds} onDone={() => setAddingGrade(false)} />
      ) : (
        <button className="cb" onClick={() => setAddingGrade(true)}>＋ إضافة صف جديد</button>
      )}
    </Acc>
  );
}
