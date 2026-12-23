import { useContext, useEffect, useRef, useState } from 'react';
import Hero, { HeroText, UiContext } from './Hero.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { getMuted, markRead, refreshInbox, setMuted, useInbox } from '../lib/inbox.js';
import { countsByCat, filterItems } from '../lib/inboxView.js';
import { CATS, catOf } from '../lib/pushCats.js';
import { ago } from '../lib/usersView.js';

// صندوق إشعارات الطالب: القائمة مع فلترة بالتصنيف، وكتم التصنيفات
export default function InboxView() {
  const { v } = useContext(UiContext);
  const { user, guest, preview } = useAuth();
  const { toast } = useFx();
  const { items, unread, loaded, error } = useInbox();
  const active = v === 'inbox';
  const [cat, setCat] = useState('all');
  const [muted, setMutedState] = useState(null);
  const unreadIds = useRef([]);
  const canUse = !!user && !guest && !preview;

  unreadIds.current = items.filter((n) => !n.read).map((n) => n.id);

  // عند فتح الصفحة نحدّث القائمة، وعند مغادرتها نعلّم ما ظهر فيها مقروءاً
  useEffect(() => {
    if (!active || !canUse) return;
    refreshInbox();
    getMuted()
      .then(setMutedState)
      .catch(() => setMutedState(null));
    return () => {
      if (unreadIds.current.length) markRead(unreadIds.current);
    };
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

  const counts = countsByCat(items);
  const shown = filterItems(items, cat);

  return (
    <div id="inb" className="vw">
      <Hero title="الإشعارات" sig="inbox">
        <HeroText badge="صندوق الإشعارات" title="الإشعارات" sub={unread ? `${unread} غير مقروء` : 'لا يوجد غير مقروء'} />
      </Hero>

      {!canUse && <div className="card">سجّل الدخول بحساب لتصلك الإشعارات وتراها هنا.</div>}

      {canUse && (
        <>
          <div className="nbx-chips" role="tablist" aria-label="تصنيف الإشعارات">
            <button type="button" role="tab" aria-selected={cat === 'all'} onClick={() => setCat('all')}>الكل ({items.length})</button>
            {CATS.map((c) => (
              <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)}>
                {c.emoji} {c.label}{counts[c.id] ? ` (${counts[c.id]})` : ''}
              </button>
            ))}
          </div>

          {!loaded && <div className="card">جارٍ التحميل…</div>}
          {loaded && error && !items.length && <div className="card stc-err">تعذّر تحميل الإشعارات. تأكد من الاتصال ثم أعد فتح الصفحة.</div>}
          {loaded && !error && !items.length && <div className="card">لا توجد إشعارات بعد. ستظهر هنا رسائل معلّمك.</div>}
          {loaded && items.length > 0 && !shown.length && <div className="card">لا توجد إشعارات في هذا التصنيف.</div>}

          <div className="nbx-list">
            {shown.map((n) => {
              const c = catOf(n.category);
              return (
                <div key={n.id} className={'card nbx-item' + (n.read ? '' : ' new')} style={{ '--c': c.color }}>
                  <span className="nbx-e" aria-hidden="true">{c.emoji}</span>
                  <div className="nbx-t">
                    <small>
                      <span className="nbx-cat">{c.label}</span> · {ago(n.at)}
                      {!n.read && <i className="nbx-dot" aria-label="غير مقروء" />}
                    </small>
                    <b>{n.title}</b>
                    <span>{n.body}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="sec">التحكم بالإشعارات</p>
          <div className="card">
            {CATS.map((c) => (
              <label key={c.id} className="sw">
                <span>
                  {c.emoji} {c.label}
                  <small className="nbx-h">{c.mutable ? c.hint : 'لا يمكن كتمه'}</small>
                </span>
                <input
                  type="checkbox"
                  checked={c.mutable ? !!muted && !muted.includes(c.id) : true}
                  disabled={!c.mutable || !muted}
                  onChange={() => toggle(c.id)}
                  aria-label={'استقبال إشعارات ' + c.label}
                />
              </label>
            ))}
            <small className="nbx-h">عند إيقاف تصنيف لا تصلك إشعاراته ولا تُحفظ في هذا الصندوق. وتستطيع ضبط صوت كل تصنيف من إعدادات الهاتف ← التطبيقات ← كلمة ← الإشعارات.</small>
          </div>
        </>
      )}
    </div>
  );
}
