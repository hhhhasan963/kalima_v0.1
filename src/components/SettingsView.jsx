import { restoreTips } from './DismissTip.jsx';
import { useInbox } from '../lib/inbox.js';
import { Choice, Switch } from './Controls.jsx';
import { useContext, useEffect, useState } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useSpeech } from '../hooks/useSpeech.jsx';
import Hero, { HeroText, UiContext } from './Hero.jsx';
import { APP_VERSION } from '../version.js';

export default function SettingsView() {
  const { S, patch, resetAll } = useStore();
  const { user, guest, preview } = useAuth();
  const { go } = useContext(UiContext);
  const { unread } = useInbox();
  const fx = useFx();
  const sp = useSpeech();
  const [confirm, setConfirm] = useState(false);

  // تأكيد «مسح كل التقدم» يتراجع تلقائياً بعد 3 ثوانٍ
  useEffect(() => {
    if (!confirm) return;
    const id = setTimeout(() => setConfirm(false), 3000);
    return () => clearTimeout(id);
  }, [confirm]);

  const pt = Math.min(10, S.pt === undefined ? 3 : S.pt);
  const rate = S.rate || (S.slow ? 0.65 : 0.85);
  const account = !!user && !guest && !preview;

  return (
    <div id="stv" className="vw">
      <Hero title="الإعدادات">
        <HeroText title="الإعدادات" />
      </Hero>

      {account && (
        <>
          <p className="sec">الإشعارات</p>
          <div className="card st-group">
            <button type="button" className="st-row" id="sti" onClick={() => go('inbox', { deep: true })}>
              <span className="st-main"><b>عرض الإشعارات</b>{unread > 0 && <small>{unread} غير مقروء</small>}</span>
              <span className="go">عرض ›</span>
            </button>
            <button type="button" className="st-row" id="stn" onClick={() => go('notifset', { deep: true })}>
              <span className="st-main"><b>التحكم بأنواع الإشعارات</b></span>
              <span className="go">عرض ›</span>
            </button>
          </div>
        </>
      )}

      <p className="sec">الصوت والعرض</p>
      <div className="card st-group">
        <Choice
          label="المظهر"
          value={S.theme === 'dark' || S.theme === 'light' ? S.theme : 'system'}
          options={[['system', 'افتراضي'], ['dark', 'مظلم'], ['light', 'فاتح']]}
          onChange={(theme) => patch({ theme })}
        />
        <Choice
          label="حجم الخط"
          value={S.ui || 'm'}
          options={[['s', 'صغير'], ['m', 'متوسط'], ['l', 'كبير']]}
          onChange={(ui) => patch({ ui })}
        />
        <Choice
          label="سرعة النطق"
          value={rate}
          options={[[0.65, 'بطيء'], [0.85, 'عادي'], [1.1, 'سريع']]}
          onChange={(r) => patch({ rate: r })}
          extra={<button type="button" className="nm-edit" onClick={() => sp.say('Good morning, class.')}>🔊 جرّب</button>}
        />
        <Switch id="s1" label="أصوات التأثيرات (صح وخطأ)" checked={!S.mute} onChange={(on) => { patch({ mute: !on }); if (on) fx.good(true); }} />
        <Switch id="s9" label="الاهتزاز عند الإجابات" checked={S.hap !== 0} onChange={(on) => patch({ hap: on ? 1 : 0 })} />
        <div className="st-row col">
          <span>إغلاق نافذة الكلمة تلقائياً: <b>{pt ? pt + ' ث' : 'لا تُغلق'}</b></span>
          <input type="range" id="pr" min="0" max="10" step="1" value={pt} aria-label="إغلاق نافذة الكلمة تلقائياً" onChange={(e) => patch({ pt: +e.target.value })} />
        </div>
        <Switch id="s4" label="شارة المراجعة (الرقم الأحمر)" checked={!S.nb} onChange={(on) => patch({ nb: !on })} />
      </div>

      <p className="sec">حول التطبيق</p>
      <div className="card st-group">
        <button type="button" className="st-row" id="tips" onClick={() => { restoreTips(); fx.toast('ظهرت التلميحات من جديد'); }}>
          <span className="st-main"><b>إظهار التلميحات المخفية</b></span>
          <span className="go">إظهار ›</span>
        </button>
        <button type="button" className="st-row" id="pfp" onClick={() => go('privacy', { deep: true })}>
          <span className="st-main"><b>سياسة الخصوصية</b></span>
          <span className="go">عرض ›</span>
        </button>
        <div className="st-row"><span className="st-main"><b>الإصدار</b></span><bdi>{APP_VERSION}</bdi></div>
      </div>

      {!account && (
        <button
          type="button"
          className="st-danger"
          id="rs"
          onClick={() => {
            if (confirm) {
              resetAll();
              setConfirm(false);
            } else setConfirm(true);
          }}
        >
          {confirm ? 'اضغط مرة ثانية للتأكيد' : 'مسح كل التقدم'}
        </button>
      )}
    </div>
  );
}
