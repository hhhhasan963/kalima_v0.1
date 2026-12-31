import MyTeacher from './MyTeacher.jsx';
import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useMode } from '../hooks/useMode.jsx';
import { Stats } from './Home.jsx';
import WeekStreak from './WeekStreak.jsx';
import Hero, { HeroText } from './Hero.jsx';
import { Ico } from './Icons.jsx';
import Achievements from './Achievements.jsx';
import StudySection from './StudySection.jsx';
import AccountSection from './AccountSection.jsx';
import { levelOf } from '../lib/level.js';
import { isDistinguished } from '../lib/streak.js';
import NameField from './NameField.jsx';

export default function ProfileView() {
  const { S, saved } = useStore();
  const { guest, leaveGuest, preview } = useAuth();
  const { exitPreview } = useMode();
  const { lv, into, need } = levelOf(S.xp);

  return (
    <div id="mv" className="vw">
      <Hero title="ملفي" sig={lv + ':' + S.xp + ':' + S.st + ':' + saved.length}>
        <HeroText
          badge="حسابك"
          title="ملفي"
          sub={'المستوى ' + lv}
        />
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
      <div className="card idc">
        <div className="av"><Ico n="user" /></div>
        <div className="idc-t">
          <NameField />
          <span className="lvl-badge">المستوى {lv}</span>
          {isDistinguished(S) && <span className="lvl-badge vip">⭐ طالب متميز</span>}
          <div className="bar"><i style={{ width: (into / need) * 100 + '%' }} /></div>
          <small>{need - into} نقطة للمستوى التالي</small>
        </div>
      </div>
      <Stats view="me" />
      <p className="sec">هذا الأسبوع</p>
      <WeekStreak />
      <MyTeacher />
      <StudySection />
      <Achievements />
      <AccountSection />
    </div>
  );
}
