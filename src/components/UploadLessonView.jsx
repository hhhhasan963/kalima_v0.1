import { useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { checkFileName, fileNameFor, lessonIdOf, summarize, toDbPayload, validateLesson } from '../lib/lessonFile.js';
import { uploadError } from '../lib/teacherErr.js';
import { useLessons } from '../hooks/useLessons.jsx';
import Hero, { HeroText, UiContext } from './Hero.jsx';

const MAX_FILES = 60; // إجمالي ما يتجمّع في القائمة
const MAX_BYTES = 3_000_000;

// عدد الدروس بصيغة عربية سليمة: درس واحد · درسان · 3 دروس · 11 درساً
const dros = (n) => (n === 1 ? 'درس واحد' : n === 2 ? 'درسين' : n >= 3 && n <= 10 ? n + ' دروس' : n + ' درساً');

const STATE_TEXT = {
  ready: '',
  uploading: 'جارٍ الرفع…',
  done: '✓ تم الرفع',
  failed: '✗ فشل الرفع',
};

// صفحة فرعية من «إدارة الدروس»: رفع ملفات الدروس (G9-SB-U13.json) إلى قاعدة البيانات
export default function UploadLessonView() {
  const { v } = useContext(UiContext);
  const { reload } = useLessons();
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [reloaded, setReloaded] = useState(false);
  const [newAccess, setNewAccess] = useState('members');
  const [newPub, setNewPub] = useState('show'); // ظهور الدروس الجديدة للطلاب: show | hide
  const [note, setNote] = useState('');
  const [prog, setProg] = useState({ k: 0, total: 0 });
  const [drag, setDrag] = useState(false);
  const input = useRef(null);

  // عند مغادرة الصفحة (ما لم يكن الرفع جارياً) نبدأ من جديد في الزيارة القادمة
  useEffect(() => {
    if (v !== 'upload' && !busy) {
      setItems([]);
      setReloaded(false);
      setNote('');
    }
  }, [v]); // eslint-disable-line

  const itemsRef = useRef([]);
  itemsRef.current = items;

  // درس واحد (كائن) ← عنصر في القائمة بعد التحقق منه
  const makeItem = (o, name, key, checkName) => {
    const it = { key, name, errors: [], state: 'ready' };
    try {
      it.obj = o;
      it.errors.push(...validateLesson(o), ...(checkName ? checkFileName(name, o) : []));
      if (!it.errors.length) {
        it.id = lessonIdOf(o);
        it.title = o.title;
        it.label = o.label || '';
        it.sum = summarize(o);
      }
    } catch (err) {
      it.errors.push('تعذّر قراءة الدرس: ' + err.message);
    }
    if (it.errors.length) it.state = 'error';
    return it;
  };

  // إضافة ملفات إلى القائمة (تتجمّع على دفعات): ملف = درس، أو ملف يحوي مصفوفة دروس [ {…}, {…} ] أو { "lessons": [ … ] }
  const addFiles = async (fileList) => {
    const files = [...fileList];
    if (!files.length) return;
    setReloaded(false);
    const prev = itemsRef.current;
    const haveFiles = new Set(prev.map((i) => i.file));
    const seenIds = new Set(prev.filter((i) => i.id && i.state !== 'error').map((i) => i.id));
    let next = [];
    let dup = 0;
    for (const f of files) {
      const fkey = f.name + ':' + f.size + ':' + f.lastModified;
      if (haveFiles.has(fkey)) {
        dup++;
        continue;
      }
      haveFiles.add(fkey);
      let parsed = null;
      let fileErr = null;
      if (f.size > MAX_BYTES) fileErr = 'الملف كبير جداً (الحد 3 ميغابايت)';
      else {
        try {
          parsed = JSON.parse(await f.text());
        } catch (err) {
          fileErr = 'JSON غير صالح: ' + err.message;
        }
      }
      if (fileErr) {
        next.push({ key: fkey, file: fkey, name: f.name, errors: [fileErr], state: 'error' });
        continue;
      }
      const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.lessons) ? parsed.lessons : null;
      if (list) {
        if (!list.length) next.push({ key: fkey, file: fkey, name: f.name, errors: ['الملف لا يحوي دروساً'], state: 'error' });
        list.forEach((o, n) => {
          const it = makeItem(o, f.name + ' [' + (n + 1) + ']', fkey + '#' + n, false);
          if (!it.errors.length) it.name = fileNameFor(o);
          next.push({ ...it, file: fkey });
        });
      } else {
        next.push({ ...makeItem(parsed, f.name, fkey, true), file: fkey });
      }
    }
    const room = Math.max(0, MAX_FILES - prev.length);
    const over = Math.max(0, next.length - room);
    next = next.slice(0, room);
    // نفس الدرس مرتين (في ملفين أو في دفعتين)
    next.forEach((i) => {
      if (i.state !== 'ready') return;
      if (seenIds.has(i.id)) {
        i.errors.push('نفس الدرس مختار مرتين');
        i.state = 'error';
      } else seenIds.add(i.id);
    });
    // أي الدروس موجودة مسبقاً (سيتم استبدالها)؟
    const ids = next.filter((i) => i.state === 'ready').map((i) => i.id);
    if (ids.length && supabase) {
      const { data } = await supabase.from('lessons').select('id,title').in('id', ids);
      const map = new Map((data || []).map((r) => [r.id, r.title]));
      next.forEach((i) => {
        if (i.id) i.existing = map.has(i.id) ? map.get(i.id) : null;
      });
    }
    const notes = [];
    if (dup) notes.push(`تم تجاهل ${dup} ملف مكرر (مختار سابقاً)`);
    if (over) notes.push(`تجاوزت الحد (${MAX_FILES} درساً): تم تجاهل ${over}`);
    setNote(notes.join(' · '));
    setItems([...prev, ...next]);
  };

  const onPick = async (e) => {
    const picked = [...e.target.files];
    e.target.value = '';
    await addFiles(picked);
  };

  const removeItem = (key) => setItems((list) => list.filter((i) => i.key !== key));

  const todoOf = (i) => i.state === 'ready' || i.state === 'failed';
  const todo = items.filter(todoOf).length;

  const upload = async () => {
    setBusy(true);
    const list = [...items];
    const total = list.filter(todoOf).length;
    let k = 0;
    let okCount = 0;
    for (let i = 0; i < list.length; i++) {
      if (!todoOf(list[i])) continue;
      k++;
      setProg({ k, total });
      list[i] = { ...list[i], state: 'uploading', msg: '' };
      setItems([...list]);
      const { data, error } = await supabase.rpc('teacher_import_lesson', { p: toDbPayload(list[i].obj), p_access: newAccess });
      if (error) list[i] = { ...list[i], state: 'failed', msg: uploadError(error) };
      else {
        okCount++;
        list[i] = { ...list[i], state: 'done', msg: String(data) };
        // ظهور الدروس الجديدة فقط (الدرس الموجود يبقى ظهوره كما هو)
        if (list[i].existing === null) {
          const hide = newPub === 'hide';
          const r = await supabase.rpc('teacher_set_published', { p_id: list[i].id, p_published: !hide });
          if (r.error) list[i] = { ...list[i], msg: 'رُفع، لكن تعذّر ضبط الظهور: ' + uploadError(r.error) };
          else if (hide) list[i] = { ...list[i], msg: 'رُفع مخفياً عن الطلاب. أظهره لاحقاً من «إدارة الدروس».' };
        }
      }
      setItems([...list]);
    }
    if (okCount) {
      await reload(); // تظهر الدروس الجديدة عندك فوراً
      setReloaded(true);
    }
    setBusy(false);
  };

  return (
    <div
      id="upv"
      className={'vw' + (drag ? ' dz' : '')}
      onDragOver={(e) => {
        e.preventDefault();
        if (!busy) setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        if (!busy) addFiles(e.dataTransfer.files);
      }}
    >
      <Hero title="رفع درس" sig={String(items.length)}>
        <HeroText badge="للمعلمين" title="رفع درس" sub="رفع ملفات الدروس (JSON) إلى القاعدة" />
      </Hero>

      <div className="card">
        <div className="tip up-help">
          <p>اسم الملف يتبع الصيغة: الصف، ثم الكتاب، ثم الوحدة.</p>
          <ul>
            <li><bdi dir="ltr">G9-SB-U13.json</bdi></li>
            <li><bdi dir="ltr">G11-SCIENCE-SB-U1.json</bdi> <span>للصف ذي الفرع (يجوز اختصار الفرع: <bdi dir="ltr">G12-SCI-SB-U1.json</bdi>)</span></li>
          </ul>
          <p>حرف النوع بعد رقم الوحدة (وبدونه فهو درس الوحدة):</p>
          <ul>
            <li><bdi dir="ltr">U6F</bdi> <span>Focus on</span></li>
            <li><bdi dir="ltr">U6S</bdi> <span>Stories Around the World</span></li>
            <li><bdi dir="ltr">U6R</bdi> <span>مراجعة أو اختبار تقدّم</span></li>
          </ul>
          <p>يجب أن تطابق بيانات الملف (الصف والكتاب والوحدة والنوع) اسمه. رفع درس موجود يستبدله ويبقى قفله كما هو.</p>
          <p>
            <b>رفع عدة دروس معاً:</b> اختر أكثر من ملف دفعة واحدة، أو أضف ملفات على دفعات وتتجمّع في القائمة (حتى {MAX_FILES} درساً). ويمكن أيضاً ملف واحد يحوي
            مصفوفة دروس <code dir="ltr" style={{ display: 'inline-block', unicodeBidi: 'isolate' }}>{'[ {...}, {...} ]'}</code>. وعلى الحاسوب يمكنك سحب الملفات وإفلاتها في الصفحة.
          </p>
        </div>
        <label className="lrow-lock" style={{ marginTop: 12 }}>
          قفل الدروس <b>الجديدة</b> عند رفعها
          <select value={newAccess} onChange={(e) => setNewAccess(e.target.value)} disabled={busy}>
            <option value="members">🔒 مقفل للزوار (يفتح للمسجلين)</option>
            <option value="open">🔓 مفتوح للجميع</option>
            <option value="closed">⛔ مقفل للجميع (قريباً)</option>
          </select>
        </label>
        <label className="lrow-lock" style={{ marginTop: 12 }}>
          ظهور الدروس <b>الجديدة</b> للطلاب
          <select value={newPub} onChange={(e) => setNewPub(e.target.value)} disabled={busy}>
            <option value="show">👁 ظاهرة للطلاب</option>
            <option value="hide">🙈 مخفية (أظهرها لاحقاً)</option>
          </select>
        </label>
        <p style={{ margin: '12px 0 0' }}>
          <input
            ref={input}
            id="tfiles"
            type="file"
            accept=".json,application/json"
            multiple
            hidden
            onChange={onPick}
          />
          <button className="cb" id="tpick" onClick={() => input.current && input.current.click()} disabled={busy}>
            {items.length ? 'إضافة ملفات أخرى' : 'اختيار ملف أو أكثر'}
          </button>
        </p>
      </div>

      {items.length > 0 && (
        <>
          <p className="sec">الدروس المختارة ({items.length})</p>
          {note && <p className="tip">{note}</p>}
          {items.map((it) => (
            <div key={it.key} className={'card trow ' + it.state}>
              <div className="trow-h">
                <b dir="ltr">{it.name}</b>
                <button
                  className="x"
                  aria-label="إزالة من القائمة"
                  onClick={() => removeItem(it.key)}
                  disabled={busy}
                  style={{ marginInlineStart: 'auto', flex: 'none' }}
                >
                  ✕
                </button>
                <span className="trow-st">
                  {it.state === 'error' ? '✗ فيه أخطاء' : STATE_TEXT[it.state] || (it.existing ? '⚠️ سيستبدل الموجود' : '🆕 درس جديد')}
                </span>
              </div>
              {it.title && (
                <p className="trow-t">
                  <span dir="ltr">{it.label ? it.label + ' · ' : ''}{it.title}</span>
                  {it.sum && <small> — {it.sum.sentences} جملة · {it.sum.groups ? it.sum.groups + ' مجموعة أسئلة (' + it.sum.questions + ' صيغة)' : it.sum.questions + ' سؤال'}{it.sum.keywords ? ' · ' + it.sum.keywords + ' كلمة مفتاحية' : ''} · {it.sum.words} كلمة</small>}
                </p>
              )}
              {it.state === 'ready' && it.existing && <p className="trow-n">سيُستبدل الدرس الحالي: <span dir="ltr">{it.existing}</span></p>}
              {it.errors.length > 0 && (
                <ul className="trow-e">
                  {it.errors.map((er, i) => (
                    <li key={i}>{er}</li>
                  ))}
                </ul>
              )}
              {it.msg && <p className={'trow-n' + (it.state === 'failed' ? ' bad' : '')}>{it.msg}</p>}
            </div>
          ))}
          <p>
            <button className="cb" id="tgo" onClick={upload} disabled={busy || !todo}>
              {busy
                ? `جارٍ الرفع… (${prog.k}/${prog.total})`
                : !todo
                  ? items.some((i) => i.state === 'done') ? '✓ رُفعت كل الدروس الصالحة' : 'لا توجد دروس صالحة للرفع'
                  : items.some((i) => i.state === 'failed') ? `إعادة المحاولة ورفع ${dros(todo)}` : `رفع ${dros(todo)}`}
            </button>{' '}
            <button className="btn" id="tclear" onClick={() => setItems([])} disabled={busy}>
              مسح القائمة
            </button>
          </p>
          {reloaded && <p className="tip">✓ تم تحديث الدروس. تظهر الآن في الكتب، وعند الطلاب في أول فتح للتطبيق.</p>}
        </>
      )}
    </div>
  );
}
