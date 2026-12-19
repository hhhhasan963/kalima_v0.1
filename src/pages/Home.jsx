import WelcomeHero from '../components/WelcomeHero.jsx';
import { APP_VERSION } from '../version.js';

// الصفحة الرئيسية بعد تسجيل الطالب
export default function Home({ student, onOpenGrades, active }) {
  return (
    <main className="screen">
      <WelcomeHero active={active} />
      <section className="student big">
        <div className="avatar" aria-hidden="true">{student.name.trim()[0]}</div>
        <div>
          <h2>{student.name}</h2>
          <p>{student.faculty} · {student.department}</p>
        </div>
      </section>
      <button className="primary" onClick={onOpenGrades}>عرض علاماتي</button>
      <small className="ver">الإصدار <bdi dir="ltr">{APP_VERSION}</bdi></small>
    </main>
  );
}
