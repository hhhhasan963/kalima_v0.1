import { useEffect, useRef, useState } from 'react';
import { APP_VERSION } from '../version.js';
import { supabase } from '../lib/supabase.js';
import { checkUpdate, isSnoozed, setUpdateBlocked, snooze } from '../lib/update.js';

const FIRST_DELAY = 2500; // بعد انتهاء شاشة البداية
const MIN_GAP = 60 * 1000; // أقل فاصل بين فحصين عند العودة من الخلفية

function Links({ links }) {
  const list = Object.entries(links);
  if (!list.length) return <p className="upd-none">لا يوجد رابط تنزيل بعد. تواصل مع المعلّم أو المطوّر للحصول على التحديث.</p>;
  return (
    <div className="upd-links">
      {list.map(([title, url], i) => (
        <a key={title} className={'btn' + (i === 0 ? ' p' : '')} href={url} target="_blank" rel="noopener noreferrer">
          {title}
        </a>
      ))}
    </div>
  );
}

// يفحص الإصدار عند الفتح وعند العودة من الخلفية، ويعرض نافذة التحديث الاختياري أو شاشة المنع.
export default function UpdateGate({ enabled = true }) {
  const [info, setInfo] = useState(null);
  const last = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const run = async () => {
      last.current = Date.now();
      const r = await checkUpdate();
      if (!alive) return;
      setUpdateBlocked(r?.status === 'blocked');
      setInfo(r && r.status !== 'ok' ? r : null);
    };
    // رفض الخادم لطلب بسبب نسخة محظورة: نفحص فوراً، وإن لم يؤكد الفحص (بلا اتصال مثلاً) نعرض المنع على كل حال
    const onBlocked = async () => {
      last.current = Date.now();
      const r = await checkUpdate();
      if (!alive) return;
      setUpdateBlocked(true);
      setInfo(r && r.status === 'blocked' ? r : { status: 'blocked', name: '', links: {}, notes: '', latest: 0 });
    };
    window.addEventListener('kalima:blocked-version', onBlocked);
    const t = setTimeout(run, FIRST_DELAY);
    // الإجباري يختلف بين المعلم والطالب، فنعيد الفحص عند تبدّل الحساب
    let who;
    const auth = supabase?.auth.onAuthStateChange((_e, session) => {
      const id = session?.user?.id || '';
      if (who !== undefined && id !== who) setTimeout(run, 0); // خارج معالج الجلسة حتى لا يتعلّق
      who = id;
    });
    const onVis = () => document.visibilityState === 'visible' && Date.now() - last.current >= MIN_GAP && run();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive = false;
      clearTimeout(t);
      auth?.data.subscription.unsubscribe();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('kalima:blocked-version', onBlocked);
    };
  }, [enabled]);

  if (!info) return null;

  if (info.status === 'blocked')
    return (
      <div className="upd upd-block" role="alertdialog" aria-modal="true" aria-labelledby="upd-t">
        <div className="card upd-box">
          <span className="upd-e" aria-hidden="true">⬆️</span>
          <h2 id="upd-t">يلزم تحديث التطبيق</h2>
          <p>هذه النسخة ({APP_VERSION}) لم تعد مدعومة. حدّث التطبيق إلى {info.name || 'النسخة الأحدث'} للمتابعة.</p>
          {info.notes && <pre className="upd-notes">{info.notes}</pre>}
          <Links links={info.links} />
        </div>
      </div>
    );

  if (info.status === 'optional' && !isSnoozed(info.latest))
    return (
      <div className="upd" role="dialog" aria-modal="true" aria-labelledby="upd-t">
        <div className="card upd-box">
          <span className="upd-e" aria-hidden="true">🎉</span>
          <h2 id="upd-t">يتوفر تحديث جديد</h2>
          <p>الإصدار {info.name || 'الأحدث'} متوفر (نسختك {APP_VERSION}).</p>
          {info.notes && <pre className="upd-notes">{info.notes}</pre>}
          <Links links={info.links} />
          <button
            type="button"
            className="btn"
            onClick={() => {
              snooze(info.latest);
              setInfo(null);
            }}
          >
            لاحقاً
          </button>
        </div>
      </div>
    );

  return null;
}
