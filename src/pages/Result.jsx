import { useMemo, useState } from 'react';
import Hero, { HeroChip } from '../components/Hero.jsx';
import ScoreRing from '../components/ScoreRing.jsx';
import CourseCard from '../components/CourseCard.jsx';
import ShareSheet from '../components/ShareSheet.jsx';
import PullIndicator from '../components/PullIndicator.jsx';
import Icon from '../components/Icon.jsx';
import { useSettings } from '../lib/SettingsContext.jsx';
import { useNow } from '../hooks/useNow.js';
import { usePullToRefresh } from '../hooks/usePullToRefresh.js';
import { current, fmt, gradeOf, isPass, passMarkFor, stats } from '../lib/grades.js';
import { yearName } from '../lib/api.js';
import { ago } from '../lib/time.js';

// بحث عربي متسامح: يتجاهل التشكيل واختلاف الألف والياء/الألف المقصورة والتاء المربوطة
const norm = (s) =>
  String(s).normalize('NFKD').replace(/[\u064B-\u065F\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase().trim();

const SORTS = [
  { value: 'default', label: 'الترتيب الأصلي' },
  { value: 'high', label: 'الأعلى علامة' },
  { value: 'low', label: 'الأدنى علامة' },
  { value: 'name', label: 'الاسم (أ-ي)' },
];

// صفحة عرض علامات الطالب: بطاقة الطالب + المعدل + الفصول + بحث/تصفية/ترتيب + مشاركة + تحديث
export default function Result({ student, fetchedAt, refreshing, online, active, onRefresh, onBack, onNewSearch, onToast }) {
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('default');
  const [q, setQ] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const now = useNow();
  const { settings, update } = useSettings();
  const pull = usePullToRefresh(onRefresh, active && !refreshing);

  const pass = passMarkFor(student.faculty); // 50 للآداب و60 لغيرها
  const all = useMemo(() => current(student), [student]);
  const total = useMemo(() => stats(all, pass), [all, pass]);
  const g = gradeOf(total.avg, pass);
  const [openYears, setOpenYears] = useState(() => new Set());
  const toggle = (y) =>
    setOpenYears((o) => {
      const n = new Set(o);
      n.has(y) ? n.delete(y) : n.add(y);
      return n;
    });

  const counts = useMemo(() => ({ all: total.count, pass: total.passed, fail: total.failed }), [total]);

  const groups = useMemo(() => {
    let list = all.slice();
    const nq = norm(q);
    if (nq) list = list.filter((c) => norm(c.name).includes(nq));
    if (filter === 'pass') list = list.filter((c) => isPass(c, pass));
    if (filter === 'fail') list = list.filter((c) => !isPass(c, pass));
    if (sort === 'high') list.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    else if (sort === 'low') list.sort((a, b) => (a.score ?? 101) - (b.score ?? 101));
    else if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    const by = new Map();
    for (const c of list) by.set(c.year, [...(by.get(c.year) ?? []), c]);
    return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([year, courses]) => ({ year, courses, avg: stats(courses, pass).avg }));
  }, [all, filter, sort, q, pass]);

  const filtered = filter !== 'all' || q.trim() !== '';
  const reset = () => {
    setFilter('all');
    setQ('');
  };

  return (
    <main className="screen wide">
      <PullIndicator pull={pull} refreshing={refreshing} />
      <Hero
        title={student.name}
        bar={3}
        onBack={onBack}
        active={active}
        sig={[student.id, student.name, student.year, student.department].join('|')}
        actions={
          <>
            <HeroChip icon="refresh" label="تحديث" onClick={onRefresh} disabled={refreshing} spin={refreshing} />
            <HeroChip icon="share" label="مشاركة" onClick={() => setShareOpen(true)} />
          </>
        }
      >
        <span className="badge">{student.faculty}</span>
        <h1 data-bar="1">علاماتي</h1>
        <strong className="bname" data-bar="2">{student.name}</strong>
        <p>{student.year}</p>
        <span className="bsub" data-bar="3">{student.department} - <bdi dir="ltr">{student.id}</bdi></span>
      </Hero>

      <div className="result">
        <div className="result-side">
          <section className={'summary t-' + g.tone}>
            <div className="ring-wrap">
              <ScoreRing value={total.avg} tone={g.tone} />
              <div className="ring-num"><b>{total.avg == null ? '—' : fmt(total.avg)}</b><span>المعدل العام</span></div>
            </div>
            <ul className="kpis">
              <li><b>{g.label}</b><span>التقدير العام</span></li>
              <li className={total.failed ? 'bad' : ''}><b>{total.failed}</b><span>مواد غير ناجحة</span></li>
              <li><b>{total.passed}</b><span>مواد ناجحة</span></li>
            </ul>
          </section>

          <p className={'updated' + (refreshing ? ' busy' : !online ? ' off' : '')} role="status">
            <i aria-hidden="true" />
            {refreshing ? 'جاري التحديث...' : !online ? `غير متصل · نسخة محفوظة (${ago(fetchedAt, now)})` : `آخر تحديث: ${ago(fetchedAt, now)}`}
          </p>
        </div>

        <div className="result-main">
          {settings.failAlert && counts.fail > 0 && filter !== 'fail' && (
            <div className="alert t-fail" role="alert">
              <Icon name="alert" size={20} />
              <span>لديك {counts.fail === 1 ? 'مادة غير ناجحة' : counts.fail === 2 ? 'مادتان غير ناجحتان' : counts.fail <= 10 ? `${counts.fail} مواد غير ناجحة` : `${counts.fail} مادة غير ناجحة`}</span>
              <button onClick={() => { setQ(''); setFilter('fail'); }}>عرض</button>
              <button className="alert-x" aria-label="إخفاء التنبيه" onClick={() => { update({ failAlert: false }); onToast('يمكنك إعادته من الإعدادات'); }}><Icon name="x" size={16} /></button>
            </div>
          )}

          <div className="tools">
            <label className="searchbox">
              <Icon name="search" size={18} />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن مادة" aria-label="ابحث عن مادة" enterKeyHint="search" />
            </label>
            <div className="filterrow">
              <div className="chips" role="group" aria-label="تصفية المواد">
                {[['all', 'الكل'], ['pass', 'ناجح'], ['fail', 'غير ناجح']].map(([k, label]) => (
                  <button key={k} className={'chip' + (k === 'fail' ? ' f' : '') + (filter === k ? ' on' : '')} aria-pressed={filter === k} onClick={() => setFilter(k)}>
                    {label} <bdi>{counts[k]}</bdi>
                  </button>
                ))}
              </div>
              <label className="sortsel">
                <span className="sr">ترتيب المواد</span>
                <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="ترتيب المواد">
                  {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </label>
            </div>
          </div>

          {groups.length ? (
            <div className="years">
              {groups.map((gr) => {
                const open = filtered || openYears.has(gr.year);
                const tone = gr.avg != null && gr.avg >= pass ? 't-vg' : 't-fail';
                return (
                  <section key={gr.year} className="year">
                    <button type="button" className="year-head" aria-expanded={open} onClick={() => toggle(gr.year)}>
                      <span className={'chev' + (open ? ' open' : '')}><Icon name="back" size={18} /></span>
                      <b>{yearName(gr.year)}</b>
                      <small>{gr.courses.length} مواد</small>
                      <em className={tone}>{gr.avg == null ? '—' : fmt(gr.avg)}</em>
                    </button>
                    {open && <div className="courses">{gr.courses.map((c) => <CourseCard key={c.id} course={c} pass={pass} />)}</div>}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="empty-list">
              <p>لا توجد مواد مطابقة</p>
              {filtered && <button className="ghost" onClick={reset}>إعادة ضبط التصفية</button>}
            </div>
          )}

        </div>
      </div>

      <ShareSheet open={shareOpen} onClose={() => setShareOpen(false)} student={student} fetchedAt={fetchedAt} onToast={onToast} />
    </main>
  );
}
