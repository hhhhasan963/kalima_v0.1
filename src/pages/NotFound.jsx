import Hero, { HeroText } from '../components/Hero.jsx';

// لا علامات لهذا الرقم، أو تعذّر الاتصال (kind="offline")
export default function NotFound({ kind, faculty, department, studentId, onBack, onEditId, onRetry, onRestart, active }) {
  const offline = kind === 'offline';
  return (
    <main className="screen">
      <Hero title="النتيجة" onBack={onBack} active={active} sig={String(kind)}>
        <HeroText badge={`${faculty.name} · ${department}`} title="النتيجة" sub={offline ? 'تعذّر الاتصال' : 'لا توجد علامات'} />
      </Hero>
      <div className="center-msg" role="status">
        <div className="empty-ico" aria-hidden="true">
          {offline ? (
            <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 1l22 22M16.7 11.1A10.9 10.9 0 0 1 19 12.6M5 12.6a10.9 10.9 0 0 1 5.2-2.4M8.5 16.1a6 6 0 0 1 7 0M12 20h.01M10.7 5.1A16 16 0 0 1 22.6 9M1.4 9a16 16 0 0 1 4.7-2.9" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.3-4.3M8.5 8.5l5 5M13.5 8.5l-5 5" />
            </svg>
          )}
        </div>
        <p className="big">{offline ? 'تعذّر الاتصال بالإنترنت' : 'لم يتم العثور على أي علامات لك'}</p>
        {offline && <p className="crumb">تأكد من الاتصال ثم أعد المحاولة</p>}
        <p className="crumb">
          {faculty.name} · {department}
          <br />
          الرقم الجامعي: <bdi dir="ltr">{studentId}</bdi>
        </p>
        {offline ? (
          <button className="primary" onClick={onRetry}>إعادة المحاولة</button>
        ) : (
          <button className="primary" onClick={onEditId}>تعديل الرقم الجامعي</button>
        )}
        <button className="ghost" onClick={onRestart}>بحث جديد</button>
      </div>
    </main>
  );
}
