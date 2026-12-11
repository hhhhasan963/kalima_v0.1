import { useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { TYPE_NAMES, compareLessons, fileNameFor, lessonTypeOf, toDbPayload } from '../lib/lessonFile.js';
import { uploadError } from '../lib/teacherErr.js';
import { useFx } from '../hooks/useFx.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import Hero, { HeroText, UiContext } from './Hero.jsx';
import Acc, { Chev } from './Acc.jsx';
import CatalogManager from './CatalogManager.jsx';

const ACCESS_LABEL = { open: '🔓 مفتوح للجميع', members: '🔒 مقفل للزوار', closed: '⛔ مقفل للجميع' };

const ACCESS_ICON = { open: '🔓', members: '🔒', closed: '⛔' };
// إذا كان عدد الدروس قليلاً نفتح الأقسام تلقائياً، وإن كثر نبدأ مطويّة
const AUTO_OPEN_MAX = 8;

// ملخّص قسم: عدد الدروس + المخفي + أنواع القفل
function sectionMeta(items) {
  const c = { open: 0, members: 0, closed: 0 };
  let hidden = 0;
  items.forEach((l) => {
    c[l.access] = (c[l.access] || 0) + 1;
    if (!l.published) hidden++;
  });
  return (
    <>
      {items.length} درس
      {c.open > 0 && <span> · 🔓{c.open}</span>}
      {c.members > 0 && <span> · 🔒{c.members}</span>}
      {c.closed > 0 && <span> · ⛔{c.closed}</span>}
      {hidden > 0 && <span> · 🙈{hidden}</span>}
    </>
  );
}

// قائمة الدروس الحالية: أقسام قابلة للطي (الصف ثم الكتاب) وبطاقات مضغوطة تتوسّع عند الضغط. تحميل · تعديل · إخفاء/إظهار · حذف
function LessonManager({ onChanged }) {
  const { v, nav, go } = useContext(UiContext);
  const { toast } = useFx();
  const { reload, catalog } = useLessons();
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [confirmId, setConfirmId] = useState(null);
  const [expanded, setExpanded] = useState(null); // الدرس المفتوح (واحد فقط ليبقى القسم مضغوطاً)
  const [openMap, setOpenMap] = useState({}); // حالة الأقسام التي غيّرها المعلم يدوياً
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc('teacher_list_lessons');
    if (error) setErr(uploadError(error));
    else {
      setErr('');
      setList(data || []);
    }
  }, []);

  // نحمّل القائمة عند فتح الصفحة وبعد أي رفع
  useEffect(() => {
    if (v === 'teach') load();
  }, [v, nav, load]);

  const run = async (id, fn, okMsg) => {
    setBusy(id);
    const res = await fn();
    setBusy('');
    if (res && res.error) {
      toast(uploadError(res.error));
      return false;
    }
    toast(okMsg || String(res.data));
    await load();
    await reload();
    onChanged && onChanged();
    return true;
  };

  const download = async (id) => {
    setBusy(id);
    const { data, error } = await supabase.rpc('teacher_export_lesson', { p_id: id });
    setBusy('');
    if (error) return toast(uploadError(error));
    const file = toDbPayload(data); // الملف المحمَّل بالصيغة الصحيحة: unit عدد صحيح + type (القاعدة تصدّر غير درس الوحدة بصيغة قديمة لحماية التطبيقات القديمة)
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileNameFor(file);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  // التجميع: الصف ← الكتاب (مع بحث بالعنوان أو رقم الوحدة)
  const q = search.trim().toLowerCase();
  const shown = (list || [])
    .filter((l) => !q || [l.title, l.titleAr, l.label].some((s) => String(s || '').toLowerCase().includes(q)))
    .sort(compareLessons); // الوحدة ← u ثم f ثم s ثم r (من المعرّف، فلا يحتاج حقولاً جديدة من القاعدة)
  // teacher_list_lessons ترجع l.grade = معرّف الصف نصاً (g9 أو english-g11-science) و l.bookId = معرّف الكتاب
  const gradeTitle = (id) => {
    const g = catalog.grades.find((x) => x.id === id);
    return g ? g.title : id;
  };
  const gmap = new Map();
  shown.forEach((l) => {
    const gk = String(l.grade);
    if (!gmap.has(gk)) gmap.set(gk, { key: gk, title: gradeTitle(gk), items: [], books: new Map() });
    const G = gmap.get(gk);
    G.items.push(l);
    const bk = l.bookId || gk + '-' + l.bookCode;
    if (!G.books.has(bk)) G.books.set(bk, { key: bk, title: l.bookTitle, items: [] });
    G.books.get(bk).items.push(l);
  });
  const grades = [...gmap.values()];
  const allKeys = grades.flatMap((G) => [G.key, ...[...G.books.values()].map((B) => B.key)]);
  const isOpen = (key) => (q ? true : key in openMap ? openMap[key] : (list || []).length <= AUTO_OPEN_MAX);
  const toggle = (key) => setOpenMap((m) => ({ ...m, [key]: !isOpen(key) }));
  const setAll = (val) => setOpenMap(Object.fromEntries(allKeys.map((k) => [k, val])));

  const row = (l) => {
    const exp = expanded === l.id;
    return (
      <div key={l.id} className={'lcr' + (l.published ? '' : ' off') + (exp ? ' exp' : '')}>
        <button type="button" className="lcr-h" aria-expanded={exp} onClick={() => setExpanded(exp ? null : l.id)}>
          <span className="lrow-n" dir="ltr">{l.label}</span>
          <span className="lcr-t">
            <b dir="ltr">{l.title}</b>
            <small>{l.titleAr}</small>
          </span>
          <span className="lcr-s">
            {!l.published && <span title="مخفي عن الطلاب">🙈</span>}
            <span title={ACCESS_LABEL[l.access]}>{ACCESS_ICON[l.access]}</span>
          </span>
          <Chev />
        </button>
        {exp && (
          <div className="lcr-b">
            <p className="lrow-m">
              {TYPE_NAMES[lessonTypeOf(l)]} · {l.sentences} جملة · {l.questions} سؤال · {l.words} كلمة
              {!l.published && <span className="tag off"> · 🙈 مخفي عن الطلاب</span>}
              <span className={'tag' + (l.access === 'open' ? '' : ' off')}> · {ACCESS_LABEL[l.access]}</span>
            </p>
            <label className="lrow-lock">
              القفل
              <select
                value={l.access}
                disabled={!!busy}
                onChange={(e) => run(l.id, () => supabase.rpc('teacher_set_access', { p_id: l.id, p_access: e.target.value }))}
              >
                <option value="open">🔓 مفتوح للجميع</option>
                <option value="members">🔒 مقفل للزوار (يفتح للمسجلين)</option>
                <option value="closed">⛔ مقفل للجميع («سيتم توفير الدرس قريباً»)</option>
              </select>
            </label>
            <div className="lrow-a">
              <button className="btn" disabled={!!busy} onClick={() => download(l.id)}>⬇ تحميل</button>
              <button className="btn" disabled={!!busy} onClick={() => go('edit/' + l.id, { deep: true })}>✏️ تعديل</button>
              <button className="btn" disabled={!!busy} onClick={() => go('stats/' + l.id, { deep: true })}>📊 الإحصاء</button>
              <button className="btn" disabled={!!busy} onClick={() => run(l.id, () => supabase.rpc('teacher_set_published', { p_id: l.id, p_published: !l.published }))}>
                {l.published ? '🙈 إخفاء' : '👁 إظهار'}
              </button>
              <button className="btn del" disabled={!!busy} onClick={() => setConfirmId(confirmId === l.id ? null : l.id)}>🗑 حذف</button>
            </div>
            {confirmId === l.id && (
              <div className="lrow-c">
                <p>سيُحذف الدرس «<span dir="ltr">{l.title}</span>» نهائياً مع جمله وأسئلته وكلماته. (يمكن إعادته برفع ملفه من جديد، فاحتفظ بنسخة بزر «تحميل».)</p>
                <button className="cb rd" disabled={!!busy} onClick={async () => { await run(l.id, () => supabase.rpc('teacher_delete_lesson', { p_id: l.id })); setConfirmId(null); setExpanded(null); }}>
                  نعم، احذف
                </button>{' '}
                <button className="btn" onClick={() => setConfirmId(null)}>إلغاء</button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <p className="sec">الدروس الحالية{list ? ` (${list.length})` : ''}</p>
      {err && <div className="card trow failed"><p className="trow-n bad">{err}</p></div>}
      {list === null && !err && <div className="card">جارٍ التحميل…</div>}
      {list && list.length > 0 && (
        <div className="lm-bar">
          <input
            type="search"
            className="lm-search"
            placeholder="ابحث في الدروس…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="بحث في الدروس"
          />
          {!q && (
            <>
              <button className="btn" type="button" onClick={() => setAll(true)}>فتح الكل</button>
              <button className="btn" type="button" onClick={() => setAll(false)}>طيّ الكل</button>
            </>
          )}
        </div>
      )}
      {list && q && shown.length === 0 && <div className="card">لا توجد دروس مطابقة.</div>}
      {grades.map((G) => (
        <Acc key={G.key} level={1} title={G.title} meta={sectionMeta(G.items)} open={isOpen(G.key)} onToggle={() => toggle(G.key)}>
          {[...G.books.values()].map((B) => (
            <Acc key={B.key} level={2} title={<span dir="ltr">{B.title}</span>} meta={sectionMeta(B.items)} open={isOpen(B.key)} onToggle={() => toggle(B.key)}>
              {B.items.map(row)}
            </Acc>
          ))}
        </Acc>
      ))}
    </>
  );
}

// صفحة «إدارة الدروس» (تبويب المعلم في الشريط): زر رفع درس (صفحة فرعية) ثم الصفوف والكتب ثم الدروس الحالية
export default function TeacherView() {
  const { go } = useContext(UiContext);
  return (
    <div id="tcv" className="vw">
      <Hero title="إدارة الدروس" sig="teach">
        <HeroText badge="للمعلمين" title="إدارة الدروس" sub="الدروس والصفوف والكتب" />
      </Hero>

      <div className="card acct">
        <div>
          <b style={{ direction: 'rtl', textAlign: 'right' }}>رفع درس</b>
          <small>ارفع ملفات الدروس (JSON). رفع درس موجود يستبدله.</small>
        </div>
        <button className="btn p" id="uploadgo" onClick={() => go('upload', { deep: true })}>⬆ رفع درس</button>
      </div>

      <div className="card acct">
        <div>
          <b style={{ direction: 'rtl', textAlign: 'right' }}>إحصاءات الطلاب</b>
          <small>نتائج التمارين لكل الطلاب، وأكثر الأسئلة خطأً (بلا أسماء).</small>
        </div>
        <button className="btn p" id="statsgo" onClick={() => go('stats', { deep: true })}>📊 الإحصاءات</button>
      </div>

      <CatalogManager />

      <LessonManager />
    </div>
  );
}
