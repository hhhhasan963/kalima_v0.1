import { useMemo, useState } from 'react';
import Hero, { HeroText } from '../components/Hero.jsx';
import ScoreRing from '../components/ScoreRing.jsx';
import Icon from '../components/Icon.jsx';
import { ConfirmSheet } from '../components/Sheet.jsx';
import { current, fmt, gradeOf, passMarkFor, stats } from '../lib/grades.js';
import { ago, stamp } from '../lib/time.js';
import { copyText } from '../lib/clipboard.js';

// الملف الشخصي: بيانات الطالب المسجَّل + ملخص أكاديمي + تسجيل الخروج (نسيان الطالب)
export default function Profile({ selection, student, fetchedAt, onOpenGrades, onSignOut, onToast, onBack, active }) {
  const [confirm, setConfirm] = useState(false);
  const all = useMemo(() => (student ? current(student).filter((c) => c.score != null) : []), [student]);
  const pass = passMarkFor(student?.faculty ?? selection?.faculty?.name);
  const total = useMemo(() => stats(all, pass), [all, pass]);
  const best = useMemo(() => all.reduce((m, c) => (!m || c.score > m.score ? c : m), null), [all]);
  const worst = useMemo(() => all.reduce((m, c) => (!m || c.score < m.score ? c : m), null), [all]);

  if (!selection) {
    return (
      <main className="screen">
        <Hero onBack={onBack} title="الملف الشخصي" active={active} sig="empty">
          <HeroText title="الملف الشخصي" sub="لا يوجد طالب مسجَّل" />
        </Hero>
        <div className="center-msg">
          <div className="empty-ico" aria-hidden="true"><Icon name="user" size={34} /></div>
          <p className="big">لا يوجد طالب مسجَّل</p>
          <p className="crumb">ابحث عن علاماتك أولاً وسيظهر ملفك هنا</p>
          <button className="primary" onClick={onOpenGrades}>اختيار الكلية والبحث</button>
        </div>
      </main>
    );
  }

  const g = gradeOf(total.avg, pass);
  const copy = async () => onToast((await copyText(selection.studentId)) ? 'تم نسخ الرقم الجامعي' : 'تعذّر النسخ');

  return (
    <main className="screen">
      <Hero onBack={onBack} title={student ? student.name : 'الملف الشخصي'} active={active} sig={selection.studentId + (student ? 1 : 0)}>
        <HeroText
          badge={`${selection.faculty.name} · ${selection.department}`}
          title={student ? student.name : 'طالب بدون علامات'}
          sub={student ? student.year : 'لم يتم العثور على علامات'}
          meta={
            <button onClick={copy} aria-label="نسخ الرقم الجامعي">
              الرقم الجامعي <bdi dir="ltr">{selection.studentId}</bdi> <Icon name="copy" size={15} />
            </button>
          }
        />
      </Hero>

      {student ? (
        <>
          <section className={'summary t-' + g.tone}>
            <div className="ring-wrap">
              <ScoreRing value={total.avg} tone={g.tone} />
              <div className="ring-num"><b>{total.avg == null ? '—' : fmt(total.avg)}</b><span>المعدل العام</span></div>
            </div>
            <ul className="kpis">
              <li><b>{g.label}</b><span>التقدير العام</span></li>
              <li><b>{total.passed}</b><span>مواد ناجحة</span></li>
              <li><b>{student.subjects.length}</b><span>المواد</span></li>
            </ul>
          </section>

          <div className="hl-grid">
            {best && (
              <div className="hl t-ex">
                <span>أفضل مادة</span>
                <b>{best.name}</b>
                <em>{best.total}</em>
              </div>
            )}
            {worst && (
              <div className={'hl ' + 't-' + gradeOf(worst.score, pass).tone}>
                <span>أضعف مادة</span>
                <b>{worst.name}</b>
                <em>{worst.total}</em>
              </div>
            )}
          </div>
        </>
      ) : null}

      {fetchedAt && <p className="updated" title={stamp(fetchedAt)}><i aria-hidden="true" />آخر تحديث: {ago(fetchedAt)} · <bdi>{stamp(fetchedAt)}</bdi></p>}

      <div className="stack">
        <button className="primary" onClick={onOpenGrades}>عرض العلامات</button>
        <button className="ghost danger" onClick={() => setConfirm(true)}><Icon name="logout" size={18} /> تغيير الطالب</button>
      </div>

      <ConfirmSheet
        open={confirm}
        title="تغيير الطالب؟"
        message="سيتم حذف الرقم الجامعي والنسخة المحفوظة من هذا الجهاز وتبدأ من اختيار الكلية. تنبيه: ارتباط الجهاز بهذا الطالب يبقى، فلن تستطيع عرض علامات طالب آخر إلا بعد الاشتراك."
        confirmLabel="نعم، غيّر الطالب"
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          onSignOut();
        }}
      />
    </main>
  );
}
