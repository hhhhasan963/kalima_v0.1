import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useMode } from '../hooks/useMode.jsx';
import WeekStreak from './WeekStreak.jsx';
import Hero, { HeroText } from './Hero.jsx';
import { Ico } from './Icons.jsx';
import Achievements from './Achievements.jsx';
import AccountSection from './AccountSection.jsx';
import GoalCard from './GoalCard.jsx';
import InfoCard from './InfoCard.jsx';
import { levelOf } from '../lib/level.js';
import { isDistinguished } from '../lib/streak.js';

export default function ProfileView() {
  const { S, saved } = useStore();
  const { guest, leaveGuest, preview } = useAuth();
  const { exitPreview } = useMode();
  const { lv, into, need } = levelOf(S.xp);
  const name = S.name || 'ملفي';
  const lessonsDone = Object.keys(S.ld || {}).length;
  const stats = [
    ['fire', S.st || 0, 'أيام متتالية'],
    ['star', S.xp || 0, 'نقطة XP'],
    ['book', saved.length, 'كلمة محفوظة'],
    ['ok', lessonsDone, 'درس منجز'],
  ];

  return (
    <div id="mv" className="vw">
      <Hero title={name} sig={name + ':' + lv}>
        <HeroText badge="ملفي" title={name} sub={'المستوى ' + lv} />
      </Hero>
      {preview && (
        <div className="card acct pvw-back">
          <div>
            <b style={{ direction: 'rtl', textAlign: 'right' }}>
              <Ico n="eye" /> أنت تعاين التطبيق كـ{preview === 'guest' ? 'زائر بدون تسجيل' : preview === 'all' ? 'طالب يرى كل الدروس' : 'طالب مسجّل'}
            </b>
            <small>ما تفعله هنا لا يُحفظ ولا يظهر في إحصاءات الطلاب.</small>
          </div>
          <button className="btn p" id="pvexit" onClick={exitPreview}>العودة لوضع المعلم</button>
        </div>
      )}
      {guest && !preview && (
        <div className="card acct">
          <div>
            <b style={{ direction: 'rtl', textAlign: 'right' }}>أنت تتصفح كزائر</b>
            <small>تقدّمك محفوظ على هذا الجهاز فقط. أنشئ حساباً لفتح كل الدروس ومزامنة تقدّمك.</small>
          </div>
          <button className="btn p" onClick={leaveGuest}>إنشاء حساب / دخول</button>
        </div>
      )}
      <p className="sec">هذا الأسبوع</p>
      <WeekStreak />
      <div className="card pcard" id="level">
        <div className="pc-head">
          <b>المستوى {lv}</b>
          {isDistinguished(S) && <span className="lvl-badge vip">⭐ طالب متميز</span>}
        </div>
        <div className="bar"><i style={{ width: (into / need) * 100 + '%' }} /></div>
        <small>{need - into} نقطة للمستوى التالي</small>
      </div>
      <GoalCard />
      <div className="st4">
        {stats.map(([icon, n, label]) => (
          <div className="card" key={label}>
            <b><Ico n={icon} /> {n}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <InfoCard />
      <Achievements />
      <AccountSection />
    </div>
  );
}
