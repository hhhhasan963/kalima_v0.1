import { useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { checkFileName, lessonIdOf, summarize, toDbPayload, validateLesson } from '../lib/lessonFile.js';
import { uploadError } from '../lib/teacherErr.js';
import { useLessons } from '../hooks/useLessons.jsx';
import Hero, { HeroText, UiContext } from './Hero.jsx';

const MAX_FILES = 30;
const MAX_BYTES = 3_000_000;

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
  const input = useRef(null);

  // عند مغادرة الصفحة (ما لم يكن الرفع جارياً) نبدأ من جديد في الزيارة القادمة
  useEffect(() => {
    if (v !== 'upload' && !busy) {
      setItems([]);
      setReloaded(false);
    }
  }, [v]); // eslint-disable-line

  const onPick = async (e) => {
    const files = [...e.target.files].slice(0, MAX_FILES);
    e.target.value = '';
    if (!files.length) return;
    setReloaded(false);
    const seen = new Set();
    const next = [];
    for (const f of files) {
      const it = { key: f.name + ':' + f.size + ':' + f.lastModified, name: f.name, errors: [], state: 'ready' };
      if (f.size > MAX_BYTES) it.errors.push('الملف كبير جداً (الحد 3 ميغابايت)');
      else {
        try {
          const o = JSON.parse(await f.text());
          it.obj = o;
          it.errors.push(...validateLesson(o), ...checkFileName(f.name, o));
          if (!it.errors.length) {
            it.id = lessonIdOf(o);
            it.title = o.title;
            it.label = o.label || '';
            it.sum = summarize(o);
            if (seen.has(it.id)) it.errors.push('نفس الدرس مختار مرتين');
            seen.add(it.id);
          }
        } catch (err) {
          it.errors.push('JSON غير صالح: ' + err.message);
        }
      }
      if (it.errors.length) it.state = 'error';
      next.push(it);
    }
    // أي الدروس موجودة مسبقاً (سيتم استبدالها)؟
    const ids = next.filter((i) => i.state === 'ready').map((i) => i.id);
    if (ids.length && supabase) {
      const { data } = await supabase.from('lessons').select('id,title').in('id', ids);
      const map = new Map((data || []).map((r) => [r.id, r.title]));
      next.forEach((i) => {
        if (i.id) i.existing = map.has(i.id) ? map.get(i.id) : null;
      });
    }
    setItems(next);
  };

  const readyCount = items.filter((i) => i.state === 'ready').length;

  const upload = async () => {
    setBusy(true);
    const list = [...items];
    let okCount = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i].state !== 'ready') continue;
      list[i] = { ...list[i], state: 'uploading' };
      setItems([...list]);
      const { data, error } = await supabase.rpc('teacher_import_lesson', { p: toDbPayload(list[i].obj), p_access: newAccess });
      if (error) list[i] = { ...list[i], state: 'failed', msg: uploadError(error) };
      else {
        okCount++;
        list[i] = { ...list[i], state: 'done', msg: String(data) };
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
    <div id="upv" className="vw">
      <Hero title="رفع درس" sig={String(items.length)}>
        <HeroText badge="للمعلمين" title="رفع درس" sub="رفع ملفات الدروس (JSON) إلى القاعدة" />
      </Hero>

      <div className="card">
        <div className="tip up-help">
          <p>اسم الملف يتبع الصيغة: الصف، ثم الكتاب، ثم الوحدة.</p>
          <ul>
            <li><bdi dir="ltr">G9-SB-U13.json</bdi></li>
            <li><bdi dir="ltr">G11-SCIENCE-SB-U1.json</bdi> <span>للصف ذي الفرع</span></li>
          </ul>
          <p>حرف النوع بعد رقم الوحدة (وبدونه فهو درس الوحدة):</p>
          <ul>
            <li><bdi dir="ltr">U6F</bdi> <span>Focus on</span></li>
            <li><bdi dir="ltr">U6S</bdi> <span>Stories Around the World</span></li>
            <li><bdi dir="ltr">U6R</bdi> <span>مراجعة أو اختبار تقدّم</span></li>
          </ul>
          <p>يجب أن تطابق بيانات الملف (الصف والكتاب والوحدة والنوع) اسمه. رفع درس موجود يستبدله ويبقى قفله كما هو.</p>
        </div>
        <label className="lrow-lock" style={{ marginTop: 12 }}>
          قفل الدروس <b>الجديدة</b> عند رفعها
          <select value={newAccess} onChange={(e) => setNewAccess(e.target.value)} disabled={busy}>
            <option value="members">🔒 مقفل للزوار (يفتح للمسجلين)</option>
            <option value="open">🔓 مفتوح للجميع</option>
            <option value="closed">⛔ مقفل للجميع (قريباً)</option>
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
            اختيار ملفات الدروس
          </button>
        </p>
      </div>

      {items.length > 0 && (
        <>
          <p className="sec">الملفات المختارة ({items.length})</p>
          {items.map((it) => (
            <div key={it.key} className={'card trow ' + it.state}>
              <div className="trow-h">
                <b dir="ltr">{it.name}</b>
                <span className="trow-st">
                  {it.state === 'error' ? '✗ فيه أخطاء' : STATE_TEXT[it.state] || (it.existing ? '⚠️ سيستبدل الموجود' : '🆕 درس جديد')}
                </span>
              </div>
              {it.title && (
                <p className="trow-t">
                  <span dir="ltr">{it.label ? it.label + ' · ' : ''}{it.title}</span>
                  {it.sum && <small> — {it.sum.sentences} جملة · {it.sum.questions} سؤال · {it.sum.words} كلمة</small>}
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
            <button className="cb" id="tgo" onClick={upload} disabled={busy || !readyCount}>
              {busy ? 'جارٍ الرفع…' : `رفع ${readyCount} درس`}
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
