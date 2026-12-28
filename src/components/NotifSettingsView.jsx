import { useContext, useEffect, useState } from 'react';
import Hero, { HeroText, UiContext } from './Hero.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { getMuted, setMuted } from '../lib/inbox.js';
import { isNativeApp, openPhoneNotificationSettings } from '../lib/notify.js';
import { CATS } from '../lib/pushCats.js';

// صفحة التحكم بالإشعارات: تفعيل/إيقاف كل نوع، وزر إلى إعدادات إشعارات التطبيق في الهاتف.
// الأنواع القابلة للكتم فقط (التنبيهات المهمة لا تظهر هنا لأنها تصل دائماً)
export default function NotifSettingsView() {
  const { v } = useContext(UiContext);
  const { user, guest, preview } = useAuth();
  const { toast } = useFx();
  const active = v === 'notifset';
  const canUse = !!user && !guest && !preview;
  const [muted, setMutedState] = useState(null);

  useEffect(() => {
    if (!active || !canUse) return;
    getMuted()
      .then(setMutedState)
      .catch(() => setMutedState(null));
  }, [active, canUse]);

  const toggle = async (id) => {
    if (!muted) return;
    const next = muted.includes(id) ? muted.filter((x) => x !== id) : [...muted, id];
    setMutedState(next);
    try {
      await setMuted(next);
    } catch {
      setMutedState(muted);
      toast('تعذّر حفظ الإعداد. تأكد من الاتصال.');
    }
  };

  const openPhone = async () => {
    if (!(await openPhoneNotificationSettings())) toast('تعذّر فتح إعدادات الهاتف. افتحها من الإعدادات ← التطبيقات ← كلمة ← الإشعارات.');
  };

  return (
    <div id="nst" className="vw">
      <Hero title="التحكم بالإشعارات" sig="notifset">
        <HeroText badge="الإشعارات" title="التحكم بالإشعارات" sub="اختر ما تريد أن يصلك" />
      </Hero>

      {!canUse && <div className="card">سجّل الدخول بحساب للتحكم بالإشعارات.</div>}

      {canUse && (
        <>
          <p className="sec">أنواع الإشعارات</p>
          <div className="card">
            {CATS.filter((c) => c.mutable).map((c) => (
              <label key={c.id} className="sw">
                <span>
                  {c.emoji} {c.label}
                  <small className="nbx-h">{c.hint}</small>
                </span>
                <input type="checkbox" checked={!!muted && !muted.includes(c.id)} disabled={!muted} onChange={() => toggle(c.id)} aria-label={'استقبال إشعارات ' + c.label} />
              </label>
            ))}
            <small className="nbx-h">عند إيقاف نوع لا تصلك إشعاراته ولا تُحفظ في الصندوق. وتصلك دائماً التنبيهات المهمة من معلّمك.</small>
          </div>

          {isNativeApp && (
            <>
              <p className="sec">إعدادات الهاتف</p>
              <button type="button" className="card nbx-set" id="nbphone" onClick={openPhone}>
                <span aria-hidden="true">📱</span>
                <b>فتح إعدادات إشعارات التطبيق في الهاتف</b>
                <span className="go">فتح ›</span>
              </button>
              <small className="nbx-h">من هناك تستطيع ضبط الصوت والاهتزاز لكل نوع، أو إيقاف إشعارات التطبيق كلها.</small>
            </>
          )}
        </>
      )}
    </div>
  );
}
