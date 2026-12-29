import { askReminderPermission, isNativeApp } from '../lib/notify.js';
import { DEFAULT_GOAL, GOALS } from '../lib/streak.js';
import { useContext, useEffect, useState } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useSpeech } from '../hooks/useSpeech.jsx';
import Hero, { HeroText, UiContext } from './Hero.jsx';
import { APP_VERSION } from '../version.js';
import DeleteAccount from './DeleteAccount.jsx';

const SYNC_TEXT = {
  loading: 'جارٍ تحميل تقدّمك…',
  synced: '✓ تقدّمك محفوظ على حسابك',
  saving: 'جارٍ الحفظ…',
  offline: 'غير متصل — سيُحفظ تقدّمك عند عودة الاتصال',
  error: 'تعذّر الحفظ، سنعيد المحاولة تلقائياً',
  off: '',
};

// زر واضح يعرض وقت التذكير، وحقل الوقت الأصلي شفاف فوقه فيفتح منتقي الجهاز
function TimeButton({ value, onChange }) {
  const [h, m] = value.split(':').map(Number);
  const text = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'صباحاً' : 'مساءً'}`;
  return (
    <span className="tbtn btn">
      <span>⏰ وقت التذكير: <b>{text}</b></span>
      <span className="tbtn-c">تغيير</span>
      <input
        type="time"
        value={value}
        aria-label="تغيير وقت التذكير"
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {
            /* المتصفح يفتح المنتقي بنفسه */
          }
        }}
        onChange={(e) => e.target.value && onChange(e.target.value)}
      />
    </span>
  );
}

export default function SettingsView() {
  const { S, patch, resetAll, sync, cloud, flush } = useStore();
  const { user, offline, signOut, guest, preview } = useAuth();
  const { go } = useContext(UiContext);
  const [leaving, setLeaving] = useState(false);
  const fx = useFx();
  const sp = useSpeech();
  const [confirm, setConfirm] = useState(false);

  // تأكيد «مسح كل التقدم» يتراجع تلقائياً بعد 3 ثوانٍ
  useEffect(() => {
    if (!confirm) return;
    const id = setTimeout(() => setConfirm(false), 3000);
    return () => clearTimeout(id);
  }, [confirm]);

  const pt = S.pt === undefined ? 5 : S.pt;
  const rate = S.rate || (S.slow ? 0.65 : 0.85);

  return (
    <div id="stv" className="vw">
      <Hero title="الإعدادات">
        <HeroText badge="تطبيقك" title="الإعدادات" sub="الدراسة والصوت والحساب" />
      </Hero>
      <p className="sec">الدراسة</p>
      <div className="card">
        <div className="sw col">
          <span>الهدف اليومي: <b>{S.g || DEFAULT_GOAL} نقطة</b></span>
          <input type="range" id="gr" min="0" max={GOALS.length - 1} step="1" value={Math.max(0, GOALS.indexOf(S.g || DEFAULT_GOAL))} onChange={(e) => patch({ g: GOALS[+e.target.value] })} />
        </div>
        {isNativeApp && !preview && (
          <div className="sw col">
            <label>
              <input
                type="checkbox"
                checked={!!S.rm}
                onChange={async (e) => {
                  if (!e.target.checked) return patch({ rm: false });
                  if (await askReminderPermission()) patch({ rm: true });
                  else fx.toast('فعّل الإشعارات للتطبيق من إعدادات الجهاز');
                }}
              />{' '}
              تذكير يومي إن لم أحقق هدفي
            </label>
            {S.rm && <TimeButton value={S.rh || '19:00'} onChange={(rh) => patch({ rh })} />}
          </div>
        )}
      </div>
      <p className="sec">الصوت والعرض</p>
      <div className="card">
        <div className="sw col">
          <span>سرعة النطق: <b>×{+rate.toFixed(2)}</b></span>
          <input
            type="range"
            id="rr"
            min="0.25"
            max="1.5"
            step="0.05"
            value={rate}
            onChange={(e) => patch({ rate: +e.target.value })}
            onPointerUp={() => sp.say('Good morning, class.')}
            onKeyUp={() => sp.say('Good morning, class.')}
          />
        </div>
        <label className="sw">
          <span>أصوات التأثيرات (صح وخطأ)</span>
          <input
            type="checkbox"
            id="s1"
            checked={!S.mute}
            onChange={(e) => {
              patch({ mute: !e.target.checked });
              if (e.target.checked) fx.good(true);
            }}
          />
        </label>
        <label className="sw">
          <span>الاهتزاز عند الإجابات</span>
          <input type="checkbox" id="s9" checked={S.hap !== 0} onChange={(e) => patch({ hap: e.target.checked ? 1 : 0 })} />
        </label>
        <label className="sw">
          <span>شارة المراجعة (الرقم الأحمر)</span>
          <input type="checkbox" id="s4" checked={!S.nb} onChange={(e) => patch({ nb: !e.target.checked })} />
        </label>
        <div className="sw col">
          <span>إغلاق نافذة الكلمة تلقائياً: <b>{pt ? pt + ' ث' : 'بدون'}</b></span>
          <input type="range" id="pr" min="0" max="15" step="1" value={pt} onChange={(e) => patch({ pt: +e.target.value })} />
        </div>
      </div>
      <p className="sec">الحساب</p>
      {cloud && user && (
        <div className="card acct">
          <div>
            <b>{user.email}</b>
            <small>{SYNC_TEXT[offline ? 'offline' : sync]}</small>
          </div>
          <button
            className="btn"
            id="signout"
            disabled={leaving}
            onClick={async () => {
              setLeaving(true);
              await flush(); // نرفع آخر تغييراتك قبل الخروج
              await signOut();
            }}
          >
            {leaving ? 'لحظة…' : 'تسجيل الخروج'}
          </button>
        </div>
      )}
      <button type="button" className="card pfn" id="pfp" onClick={() => go('privacy', { deep: true })}>
        <span aria-hidden="true">🔒</span>
        <b>{user && !guest && !preview ? 'الخصوصية وحذف الحساب' : 'سياسة الخصوصية'}</b>
        <span className="go">عرض ›</span>
      </button>
      {user && !guest && !preview ? (
        <DeleteAccount />
      ) : (
        <button
          className="btn"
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
      <p className="ver">الإصدار {APP_VERSION}</p>
    </div>
  );
}
