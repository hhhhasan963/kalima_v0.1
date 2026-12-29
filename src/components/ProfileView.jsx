import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useMode } from '../hooks/useMode.jsx';
import { Stats } from './Home.jsx';
import WeekStreak from './WeekStreak.jsx';
import { useContext } from 'react';
import Hero, { HeroText, UiContext } from './Hero.jsx';
import { useInbox } from '../lib/inbox.js';
import { Ico } from './Icons.jsx';
import Achievements from './Achievements.jsx';

export default function ProfileView() {
  const { S, patch, saved } = useStore();
  const { user, guest, leaveGuest, preview } = useAuth();
  const { go } = useContext(UiContext);
  const { unread } = useInbox();
  const { exitPreview } = useMode();
  const lv = Math.floor(S.xp / 100) + 1;
  const pg = S.xp % 100;

  return (
    <div id="mv" className="vw">
      <Hero title="ملفي" sig={lv + ':' + S.xp + ':' + S.st + ':' + saved.length}>
        <HeroText
          badge="حسابك"
          title="ملفي"
          sub={'المستوى ' + lv}
          meta={[<><Ico n="star" /> {S.xp} XP</>, <><Ico n="fire" /> {S.st} يوم</>, <><Ico n="book" /> {saved.length} كلمة</>]}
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
      <div className="card pf">
        <div className="av"><Ico n="user" /></div>
        <input
          id="nm"
          maxLength={20}
          placeholder="اكتب اسمك"
          value={S.name || ''}
          onChange={(e) => patch({ name: e.target.value })}
        />
        <span className="lvl-badge">المستوى {lv}</span>
        <div className="bar"><i style={{ width: pg + '%' }} /></div>
        <div className="xp-row">
          <span><b>{pg}</b> / 100 XP</span>
          <span>{100 - pg} نقطة للمستوى التالي</span>
        </div>
      </div>
      <Stats />
      <WeekStreak />
      <Achievements />
      {user && !guest && !preview && (
        <button type="button" className="card pfn" id="pfn" onClick={() => go('inbox')}>
          <span aria-hidden="true">🔔</span>
          <b>الإشعارات</b>
          {unread > 0 && <i className="bdg">{unread > 9 ? '9+' : unread}</i>}
          <span className="go">عرض ›</span>
        </button>
      )}
    </div>
  );
}
