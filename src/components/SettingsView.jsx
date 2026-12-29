import { askReminderPermission, isNativeApp } from '../lib/notify.js';
import { useLessons } from '../hooks/useLessons.jsx';
import { DEFAULT_GOAL, GOALS } from '../lib/streak.js';
import { useContext, useEffect, useState } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useSpeech } from '../hooks/useSpeech.jsx';
import Hero, { HeroText, UiContext } from './Hero.jsx';
import { APP_VERSION } from '../version.js';

// زر واضح يعرض وقت التذكير، وحقل الوقت الأصلي شفاف فوقه فيفتح منتقي الجهاز
function TimeButton({ value, onChange }) {
  const [h, m] = value.split(':').map(Number);
  const text = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'صباحاً' : 'مساءً'}`;
  return (
    <span className="rmbtn btn">
      <span>⏰ وقت التذكير: <b>{text}</b></span>
      <span className="rmbtn-c">تغيير</span>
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

// أزرار اختيار بدل شريط التمرير حتى لا تتغيّر القيمة بالخطأ أثناء تمرير الصفحة
function Choice({ label, value, options, onChange, extra }) {
  return (
    <div className="st-row col">
      <span>{label} {extra}</span>
      <div className="seg" role="group" aria-label={label}>
        {options.map(([v, text]) => (
          <button type="button" key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

function Switch({ id, label, checked, onChange }) {
  return (
    <label className="sw st-row">
      <span>{label}</span>
      <input type="checkbox" id={id} checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export default function SettingsView() {
  const { S, patch, resetAll } = useStore();
  const { user, guest, preview } = useAuth();
  const { go } = useContext(UiContext);
  const { gradeInfo } = useLessons();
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

      <p className="sec">الدراسة</p>
      <div className="card st-group">
        <button type="button" className="st-row" id="stg" onClick={() => { patch({ grade: null }); go('home'); }}>
          <span className="st-main"><b>الصف</b><small>{gradeInfo ? gradeInfo.title : 'لم يُختر'}</small></span>
          <span className="go">تغيير ›</span>
        </button>
        <Choice label="الهدف اليومي (نقطة)" value={S.g || DEFAULT_GOAL} options={GOALS.map((g) => [g, g])} onChange={(g) => patch({ g })} />
        {isNativeApp && !preview && (
          <>
            <Switch
              label="تذكير يومي إن لم أحقق هدفي"
              checked={!!S.rm}
              onChange={async (on) => {
                if (!on) return patch({ rm: false });
                if (await askReminderPermission()) patch({ rm: true });
                else fx.toast('فعّل الإشعارات للتطبيق من إعدادات الجهاز');
              }}
            />
            {S.rm && <div className="st-row"><TimeButton value={S.rh || '19:00'} onChange={(rh) => patch({ rh })} /></div>}
          </>
        )}
      </div>

      {account && (
        <>
          <p className="sec">الإشعارات</p>
          <div className="card st-group">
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
