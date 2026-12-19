import { useEffect, useState } from 'react';
import { pushBack } from '../lib/backStack.js';
import { checkUpdate, snooze } from '../lib/update.js';
import Sheet from './Sheet.jsx';

function Notes({ info }) {
  return info.notes ? <p className="sheet-msg" style={{ whiteSpace: 'pre-line' }}>{info.notes}</p> : null;
}

// زر لكل رابط: links = { "اسم الزر": "الرابط" }
function DownloadButtons({ info }) {
  const links = Object.entries(info.links && typeof info.links === 'object' ? info.links : {}).filter(([, u]) => typeof u === 'string' && u);
  if (!links.length) return <p className="sheet-msg">تواصل مع المطوّر للحصول على النسخة الجديدة.</p>;
  return links.map(([name, url]) => (
    <a key={name} className="primary" href={url} target="_blank" rel="noopener noreferrer" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }}>
      {name}
    </a>
  ));
}

// فحص الإصدار بعد انتهاء شاشة البداية: إجباري (شاشة لا تُغلق) أو اختياري (نافذة تُغلق)
export default function UpdateGate({ ready }) {
  const [info, setInfo] = useState(null);
  const [closed, setClosed] = useState(false);

  // يفحص عند الفتح، وعند العودة من الخلفية بحدّ أدنى دقيقة بين فحصين (دون مؤقت أثناء الاستعمال)
  useEffect(() => {
    if (!ready) return undefined;
    let dead = false;
    let last = 0;
    const run = () => {
      last = Date.now();
      checkUpdate().then((r) => {
        if (dead) return;
        setClosed(false);
        setInfo(r);
      });
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - last >= 60000) run();
    };
    run();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      dead = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ready]);

  const blocked = info?.status === 'blocked';
  useEffect(() => {
    if (!blocked) return undefined;
    let off;
    const hold = () => {
      off = pushBack(hold);
    };
    off = pushBack(hold);
    return () => off();
  }, [blocked]);

  if (blocked) {
    return (
      <div role="alertdialog" aria-modal="true" aria-labelledby="upd-t" dir="rtl" className="update-block">
        <div className="update-card">
          <h1 id="upd-t">يلزم تحديث التطبيق</h1>
          <p className="sheet-msg">هذه النسخة لم تعد مدعومة. حدّث التطبيق إلى {info.name || 'النسخة الأحدث'} لتتابع.</p>
          <Notes info={info} />
          <DownloadButtons info={info} />
        </div>
      </div>
    );
  }

  const later = () => {
    snooze(info.latest);
    setClosed(true);
  };
  return (
    <Sheet open={info?.status === 'optional' && !closed} onClose={later} title="يتوفر تحديث جديد">
      {info && (
        <>
          <p className="sheet-msg">النسخة {info.name} متاحة الآن.</p>
          <Notes info={info} />
          <div className="sheet-actions">
            <DownloadButtons info={info} />
            <button className="ghost" onClick={later}>لاحقاً</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
