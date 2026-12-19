import WelcomeHero from '../components/WelcomeHero.jsx';
import OptionList from '../components/OptionList.jsx';
import FacultyIcon from '../components/FacultyIcon.jsx';
import { loadCatalog, useCatalog } from '../data/faculties.js';
import { APP_VERSION } from '../version.js';

// الشاشة الأولى: هيرو الترحيب (الشعار ينتقل إلى الشريط عند التمرير) + اختيار الكلية
export default function Faculty({ onPick, active }) {
  const { list, status } = useCatalog();
  const items = list.map((f) => ({ label: f.name, icon: <FacultyIcon id={f.id} /> }));
  return (
    <main className="screen">
      <WelcomeHero active={active} />
      <h2 className="ask">اختر الكلية</h2>
      <OptionList items={items} onPick={onPick} />
      {status === 'loading' && <p className="crumb" role="status">جاري تحميل الكليات...</p>}
      {status === 'error' && (
        <div className="retry">
          <p className="crumb">تعذّر تحميل الكليات، تأكد من الاتصال</p>
          <button className="primary" onClick={loadCatalog}>إعادة المحاولة</button>
        </div>
      )}
      <small className="ver">الإصدار <bdi dir="ltr">{APP_VERSION}</bdi></small>
    </main>
  );
}
