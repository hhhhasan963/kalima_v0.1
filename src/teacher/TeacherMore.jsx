import { useContext, useEffect, useState } from 'react';
import { reportCount } from '../lib/reportsApi.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useStore } from '../hooks/useStore.jsx';
import Hero, { HeroText, UiContext } from '../components/Hero.jsx';
import { Ico } from '../components/Icons.jsx';
import { APP_VERSION } from '../version.js';
import PreviewCard from './PreviewCard.jsx';

const THEMES = [['', 'تلقائي'], ['light', 'فاتح'], ['dark', 'داكن']];

// «المزيد»: الملف الشخصي والإعدادات ومعاينة الطالب وتسجيل الخروج
export default function TeacherMore() {
  const { user, offline, signOut } = useAuth();
  const { S, patch, flush } = useStore();
  const [leaving, setLeaving] = useState(false);
  const { v, go } = useContext(UiContext);
  const [nRep, setNRep] = useState(0);
  useEffect(() => {
    if (v === 'me') reportCount().then((n) => setNRep(Number(n) || 0)).catch(() => {});
  }, [v]);

  return (
    <div id="tmv" className="vw">
      <Hero title="المزيد" sig="tmore">
        <HeroText badge="وضع المعلم" title="الملف الشخصي" sub="الحساب والإعدادات" />
      </Hero>

      <div className="card pf">
        <div className="av"><Ico n="user" /></div>
        <input id="nm" maxLength={20} placeholder="اكتب اسمك" value={S.name || ''} onChange={(e) => patch({ name: e.target.value })} />
        {user && <small dir="ltr" className="thm-n">{user.email}</small>}
      </div>

      <PreviewCard />

      <p className="sec">الإعدادات</p>
      <div className="card">
        <div className="thm-set">
          <span>المظهر</span>
          <div className="stc-chips" role="group" aria-label="المظهر">
            {THEMES.map(([k, t]) => (
              <button key={k} type="button" className={(S.theme || '') === k ? 'on' : ''} onClick={() => patch({ theme: k })}>{t}</button>
            ))}
          </div>
        </div>
      </div>

      <button type="button" className="card nbx-set" id="tasg" onClick={() => go('assignments')}>
        <span aria-hidden="true">📝</span>
        <b>الواجبات</b>
        <span className="go">فتح ›</span>
      </button>
      <button type="button" className="card nbx-set" id="trep" onClick={() => go('reports')}>
        <span aria-hidden="true">🚩</span>
        <b>بلاغات المحتوى</b>
        {nRep > 0 && <i className="bdg">{nRep > 9 ? '9+' : nRep}</i>}
        <span className="go">فتح ›</span>
      </button>
      <button type="button" className="card nbx-set" id="tvers" onClick={() => go('versions')}>
        <span aria-hidden="true">⬆️</span>
        <b>إدارة الإصدارات</b>
        <span className="go">فتح ›</span>
      </button>

      <div className="card acct">
        <div>
          <b>{user ? user.email : ''}</b>
          <small>{offline ? 'لا يوجد اتصال بالإنترنت' : 'متصل'}</small>
        </div>
        <button
          className="btn"
          id="signout"
          disabled={leaving}
          onClick={async () => {
            setLeaving(true);
            await flush();
            await signOut();
          }}
        >
          {leaving ? 'لحظة…' : 'تسجيل الخروج'}
        </button>
      </div>
      <p className="ver">الإصدار {APP_VERSION}</p>
    </div>
  );
}
