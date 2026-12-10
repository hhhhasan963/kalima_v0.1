import { useEffect, useMemo, useState } from 'react';
import { GROUP_CATS, emptyKeyword, emptyVariant, nextGroupId } from '../lib/lessonForm.js';
import { MAX_KEYWORDS } from '../lib/lessonFile.js';
import { insertAt, move, removeAt, setAt } from '../lib/listOps.js';
import { RowTools } from './EditorBits.jsx';

const AUTO_OPEN_MAX = 12; // الدرس الصغير تُفتح مجموعاته كلها، والكبير تُطوى

// ===== أرقام الجمل المرتبطة بالمجموعة (يكتبها المعلم من 1) =====
const parseRefs = (t) => [...new Set(t.split(/[^\d]+/).filter(Boolean).map((x) => parseInt(x, 10) - 1).filter((x) => x >= 0))].sort((a, b) => a - b);

function RefInput({ value, sentences, onChange }) {
  const [txt, setTxt] = useState(value.map((r) => r + 1).join(', '));
  // إذا تغيّرت الأرقام من الخارج (حذف جملة أو نقلها) نحدّث النص
  useEffect(() => {
    if (JSON.stringify(parseRefs(txt)) !== JSON.stringify(value)) setTxt(value.map((r) => r + 1).join(', '));
  }, [value]); // eslint-disable-line
  return (
    <label className="ed-f">أرقام الجمل المرتبطة بهذه المجموعة (من 1، مفصولة بفاصلة، واتركها فارغة للأسئلة العامة)
      <input dir="ltr" type="text" inputMode="numeric" placeholder="مثال: 2, 3" value={txt} onChange={(e) => { setTxt(e.target.value); onChange(parseRefs(e.target.value)); }} />
      {value.length > 0 && (
        <small className="ed-refs" dir="ltr">
          {value.map((r) => (sentences[r] ? `${r + 1}: ${sentences[r].en.slice(0, 48)}${sentences[r].en.length > 48 ? '…' : ''}` : `${r + 1}: ⚠ غير موجودة`)).join('  ·  ')}
        </small>
      )}
    </label>
  );
}

// ===== صيغة سؤال واحدة =====
function VariantEditor({ v, nm, i, n, vocab, onChange, onMove, onDelete }) {
  const upd = (p) => onChange({ ...v, ...p });
  const setOpt = (k, patch) => upd({ options: v.options.map((x, j) => (j === k ? patch.o ?? x : x)), oa: v.oa.map((x, j) => (j === k ? patch.a ?? x : x)) });
  return (
    <div className="ed-var">
      <div className="ed-top">
        <span className="ed-n sm">{i + 1}</span>
        <b className="ed-kind">{v.type === 'tf' ? 'صح أم خطأ' : vocab ? 'اختيار من متعدد (ملء فراغ)' : 'اختيار من متعدد'}</b>
        <RowTools i={i} n={n} onMove={onMove} onDelete={onDelete} />
      </div>
      <textarea dir="ltr" rows={2} placeholder={v.type === 'tf' ? 'The statement to judge…' : vocab ? 'Sentence with ___ for the blank' : 'Question text… (use ___ for a blank)'} value={v.q} onChange={(e) => upd({ q: e.target.value })} />
      {v.type === 'tf' ? (
        <div className="ed-tf">
          {[[0, 'صح ✓'], [1, 'خطأ ✗']].map(([x, l]) => (
            <label key={x} className={v.correct === x ? 'on' : ''}>
              <input type="radio" name={nm} checked={v.correct === x} onChange={() => upd({ correct: x })} /> {l}
            </label>
          ))}
        </div>
      ) : (
        <>
          {v.options.map((o, k) => (
            <div key={k} className={'ed-opt2' + (v.correct === k ? ' on' : '')}>
              <input type="radio" name={nm} checked={v.correct === k} onChange={() => upd({ correct: k })} aria-label="الإجابة الصحيحة" />
              <div className="ed-opt2-f">
                <input dir="ltr" type="text" placeholder={'Option ' + (k + 1)} value={o} onChange={(e) => setOpt(k, { o: e.target.value })} />
                <input dir="rtl" type="text" className="oa" placeholder="ترجمة الخيار (اختيارية)" value={v.oa[k] || ''} onChange={(e) => setOpt(k, { a: e.target.value })} />
              </div>
              <button
                type="button"
                className="ed-ic del"
                title="حذف الخيار"
                disabled={v.options.length <= 2}
                onClick={() => upd({ options: removeAt(v.options, k), oa: removeAt(v.oa, k), correct: v.correct === k ? -1 : v.correct > k ? v.correct - 1 : v.correct })}
              >✕</button>
            </div>
          ))}
          {v.options.length < 6 && (
            <button type="button" className="ed-add" onClick={() => upd({ options: [...v.options, ''], oa: [...v.oa, ''] })}>➕ إضافة خيار</button>
          )}
        </>
      )}
      <textarea dir="rtl" rows={2} placeholder="ترجمة السؤال بالعربية (تظهر للطالب عند طلب المساعدة وبعد الحل)" value={v.qa} onChange={(e) => upd({ qa: e.target.value })} />
      <textarea dir="rtl" rows={2} placeholder="شرح الإجابة (يظهر بعد الحل)" value={v.e} onChange={(e) => upd({ e: e.target.value })} />
    </div>
  );
}

// ===== مجموعة أسئلة =====
function GroupCard({ g, gi, n, sentences, open, filtering, onToggle, onChange, onMove, onDelete }) {
  const first = g.variants[0];
  const vocab = g.cat === 'vocab';
  const updV = (k, nv) => onChange({ ...g, variants: g.variants.map((x, j) => (j === k ? nv : x)) });
  return (
    <div className={'card ed-card ed-g' + (open ? ' open' : '')} data-gid={g.id}>
      <div className="ed-top">
        <button type="button" className="ed-gh" aria-expanded={open} onClick={onToggle}>
          <span className="ed-n">{gi + 1}</span>
          <span className="ed-gt">
            <b dir="ltr">{(first && first.q) || '— مجموعة فارغة —'}</b>
            <small>{GROUP_CATS[g.cat]} · {g.variants.length} {g.variants.length === 1 ? 'صيغة' : 'صيغ'} · {g.id}</small>
          </span>
          <span className="ed-chv" aria-hidden="true">{open ? '▾' : '◂'}</span>
        </button>
        <RowTools i={gi} n={n} noMove={filtering} onMove={onMove} onDelete={onDelete} />
      </div>
      {open && (
        <div className="ed-gb">
          <label className="ed-f">نوع المجموعة
            <select value={g.cat} onChange={(e) => onChange({ ...g, cat: e.target.value })}>
              {Object.entries(GROUP_CATS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <RefInput value={g.ref} sentences={sentences} onChange={(ref) => onChange({ ...g, ref })} />
          <p className="mu ed-hint">كل صيغ المجموعة تقيس <b>الفكرة نفسها</b>. في الاختبار الواحد تظهر صيغة واحدة فقط منها.</p>
          {g.variants.map((v, k) => (
            <VariantEditor
              key={k}
              v={v}
              nm={g.id + '-' + k}
              i={k}
              n={g.variants.length}
              vocab={vocab}
              onChange={(nv) => updV(k, nv)}
              onMove={(d) => onChange({ ...g, variants: move(g.variants, k, d) })}
              onDelete={() => onChange({ ...g, variants: removeAt(g.variants, k) })}
            />
          ))}
          <p className="ed-addrow">
            <button type="button" className="btn" onClick={() => onChange({ ...g, variants: [...g.variants, emptyVariant('mc')] })}>➕ صيغة اختيار من متعدد</button>
            {!vocab && <button type="button" className="btn" onClick={() => onChange({ ...g, variants: [...g.variants, emptyVariant('tf')] })}>➕ صيغة صح أم خطأ</button>}
          </p>
        </div>
      )}
    </div>
  );
}

// ===== تبويب الأسئلة (بنك المجموعات) =====
export function GroupsTab({ form, set }) {
  const G = form.groups;
  const [open, setOpen] = useState(() => new Set(G.length <= AUTO_OPEN_MAX ? G.map((g) => g.id) : []));
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const upd = (next, extra = {}) => set({ ...form, groups: next, ...extra });
  const total = G.reduce((s, g) => s + g.variants.length, 0);
  const filtering = !!q.trim() || !!cat;
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return G.map((g, i) => ({ g, i })).filter(({ g }) => {
      if (cat && g.cat !== cat) return false;
      if (!t) return true;
      return g.id.toLowerCase().includes(t) || g.variants.some((v) => [v.q, v.qa, v.e, ...v.options].some((s) => (s || '').toLowerCase().includes(t)));
    });
  }, [G, q, cat]);
  const toggle = (id) => setOpen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const addGroup = (c) => {
    const id = nextGroupId(form, c);
    upd([...G, { id, cat: c, ref: [], variants: [emptyVariant('mc')] }], { usedIds: [...form.usedIds, id] });
    setOpen((s) => new Set(s).add(id));
    setQ('');
    setCat('');
  };
  return (
    <>
      <p className="tip">
        كل <b>مجموعة</b> هي فكرة واحدة من النص، ولها عدة <b>صيغ</b> (اختيار من متعدد أو صح/خطأ). في الاختبار تظهر صيغة واحدة فقط من كل مجموعة، فيختلف الاختبار كل مرة. اختر الإجابة الصحيحة بالدائرة.
      </p>
      <div className="ed-wbar">
        <input type="search" className="ed-search" placeholder="🔍 ابحث في الأسئلة…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="ed-catf" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="تصفية حسب النوع">
          <option value="">كل الأنواع</option>
          {Object.entries(GROUP_CATS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <p className="mu">
        {G.length} مجموعة · {total} صيغة{filtering ? ` — المعروض ${shown.length}` : ''}
        {G.length > 1 && (
          <> · <button type="button" className="ed-link plain" onClick={() => setOpen(open.size ? new Set() : new Set(G.map((g) => g.id)))}>{open.size ? 'طيّ الكل' : 'فتح الكل'}</button></>
        )}
      </p>
      {shown.map(({ g, i }) => (
        <GroupCard
          key={g.id}
          g={g}
          gi={i}
          n={G.length}
          sentences={form.sentences}
          open={open.has(g.id)}
          filtering={filtering}
          onToggle={() => toggle(g.id)}
          onChange={(ng) => upd(G.map((x, k) => (k === i ? ng : x)))}
          onMove={(d) => upd(move(G, i, d))}
          onDelete={() => { if (window.confirm('حذف هذه المجموعة بكل صيغها؟')) upd(removeAt(G, i)); }}
        />
      ))}
      {!shown.length && <p className="mu">{G.length ? 'لا نتائج مطابقة.' : 'لا أسئلة بعد.'}</p>}
      <p className="ed-addrow">
        <button type="button" className="btn" id="add-comp" onClick={() => addGroup('comp')}>➕ مجموعة فهم نص</button>
        <button type="button" className="btn" id="add-vocab" onClick={() => addGroup('vocab')}>➕ مجموعة مفردات</button>
      </p>
    </>
  );
}

// ===== تبويب الكلمات المفتاحية =====
export function KeywordsTab({ form, set }) {
  const K = form.keywords;
  const upd = (next) => set({ ...form, keywords: next });
  return (
    <>
      <p className="tip">
        كلمات صندوق «Key Words» في الكتاب. اكتب الكلمة وشرحها بالإنكليزية <b>كما في الكتاب</b> ومعناها بالعربية. لا تُكتب لها أسئلة: يولّدها التطبيق تلقائياً. إن لم يكن في الدرس صندوق كلمات مفتاحية فاترك القائمة فارغة.
      </p>
      <p className="mu">{K.length} كلمة (الحد الأقصى {MAX_KEYWORDS})</p>
      {K.map((k, i) => (
        <div key={i} className="card ed-card">
          <div className="ed-top">
            <span className="ed-n">{i + 1}</span>
            <RowTools i={i} n={K.length} onMove={(d) => upd(move(K, i, d))} onDelete={() => upd(removeAt(K, i))} />
          </div>
          <input dir="ltr" type="text" placeholder="word" value={k.w} onChange={(e) => upd(setAt(K, i, { w: e.target.value }))} />
          <textarea dir="ltr" rows={2} placeholder="English definition (as in the book)" value={k.d} onChange={(e) => upd(setAt(K, i, { d: e.target.value }))} />
          <input dir="rtl" type="text" placeholder="المعنى بالعربية (قصير)" value={k.a} onChange={(e) => upd(setAt(K, i, { a: e.target.value }))} />
        </div>
      ))}
      <p><button type="button" className="btn" id="add-kw" disabled={K.length >= MAX_KEYWORDS} onClick={() => upd(insertAt(K, K.length, emptyKeyword()))}>➕ كلمة مفتاحية</button></p>
    </>
  );
}
