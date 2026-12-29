import { useContext, useEffect, useState } from 'react';
import Hero, { HeroText, UiContext } from './Hero.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { deleteNotes, markRead, refreshInbox, useInbox } from '../lib/inbox.js';
import { countsByCat, filterItems } from '../lib/inboxView.js';
import { CATS, catOf } from '../lib/pushCats.js';
import { ago } from '../lib/usersView.js';

// صندوق إشعارات الطالب: قائمة مع فلترة، وتمييز المقروء عن غير المقروء، و«مقروء» و«حذف» لكل إشعار
export default function InboxView() {
  const { v, go } = useContext(UiContext);
  const { user, guest, preview } = useAuth();
  const { toast } = useFx();
  const { items, unread, loaded, error } = useInbox();
  const active = v === 'inbox';
  const [cat, setCat] = useState('all');
  const [sure, setSure] = useState(null); // إشعار ينتظر تأكيد الحذف
  const canUse = !!user && !guest && !preview;

  useEffect(() => {
    if (active && canUse) refreshInbox();
    if (!active) setSure(null);
  }, [active, canUse]);

  const counts = countsByCat(items);
  const shown = filterItems(items, cat);

  const remove = async (id) => {
    if (sure !== id) return setSure(id); // الضغطة الأولى تطلب التأكيد
    setSure(null);
    await deleteNotes([id]);
    toast('حُذف الإشعار');
  };

  return (
    <div id="inb" className="vw">
      <Hero title="الإشعارات" sig="inbox">
        <HeroText badge="صندوق الإشعارات" title="الإشعارات" sub={unread ? `${unread} غير مقروء` : 'لا يوجد غير مقروء'} />
      </Hero>

      {!canUse && <div className="card">سجّل الدخول بحساب لتصلك الإشعارات وتراها هنا.</div>}

      {canUse && (
        <>
          <button type="button" className="card nbx-set" id="nbset" onClick={() => go('notifset', { deep: true })}>
            <span aria-hidden="true">⚙️</span>
            <b>التحكم بالإشعارات</b>
            <span className="go">فتح ›</span>
          </button>

          <div className="nbx-chips" role="tablist" aria-label="تصنيف الإشعارات">
            <button type="button" role="tab" aria-selected={cat === 'all'} onClick={() => setCat('all')}>الكل ({items.length})</button>
            {CATS.map((c) => (
              <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)}>
                {c.emoji} {c.label}{counts[c.id] ? ` (${counts[c.id]})` : ''}
              </button>
            ))}
          </div>

          {unread > 0 && (
            <button type="button" className="btn nbx-all" onClick={() => markRead(null)}>
              ✓ تعليم الكل كمقروء ({unread})
            </button>
          )}

          {!loaded && <div className="card">جارٍ التحميل…</div>}
          {loaded && error && !items.length && <div className="card stc-err">تعذّر تحميل الإشعارات. تأكد من الاتصال ثم أعد فتح الصفحة.</div>}
          {loaded && !error && !items.length && <div className="card">لا توجد إشعارات بعد. ستظهر هنا رسائل معلّمك.</div>}
          {loaded && items.length > 0 && !shown.length && <div className="card">لا توجد إشعارات في هذا التصنيف.</div>}

          <div className="nbx-list">
            {shown.map((n) => {
              const c = catOf(n.category);
              return (
                <div key={n.id} className={'card nbx-item ' + (n.read ? 'read' : 'new')} style={{ '--c': c.color }}>
                  <span className="nbx-e" aria-hidden="true">{c.emoji}</span>
                  <div className="nbx-t">
                    <small>
                      {ago(n.at)}
                      {n.read ? <span className="nbx-st">مقروء</span> : <span className="nbx-st new">جديد</span>}
                    </small>
                    <b>{n.title}</b>
                    <span>{n.body}</span>
                    <div className="nbx-btns">
                      {!n.read && (
                        <button type="button" className="btn" onClick={() => markRead([n.id])}>✓ مقروء</button>
                      )}
                      <button type="button" className={'btn' + (sure === n.id ? ' del' : '')} onClick={() => remove(n.id)}>
                        {sure === n.id ? 'تأكيد الحذف' : '🗑 حذف'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
