import { useContext } from 'react';
import { askReminderPermission, isNativeApp } from '../lib/notify.js';
import { goalOf, GOALS } from '../lib/streak.js';
import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useLessons } from '../hooks/useLessons.jsx';
import { UiContext } from './Hero.jsx';
import { Choice, Switch } from './Controls.jsx';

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

// قسم «الدراسة» في «ملفي»: الصف والهدف اليومي والتذكير
export default function StudySection() {
  const { S, patch } = useStore();
  const { preview } = useAuth();
  const { go } = useContext(UiContext);
  const { gradeInfo } = useLessons();
  const fx = useFx();
  return (
    <>
      <p className="sec">الدراسة</p>
      <div className="card st-group">
        <button type="button" className="st-row" id="stg" onClick={() => { patch({ grade: null }); go('home'); }}>
          <span className="st-main"><b>الصف</b><small>{gradeInfo ? gradeInfo.title : 'لم يُختر'}</small></span>
          <span className="go">تغيير ›</span>
        </button>
        <Choice label="الهدف اليومي (نقطة)" value={goalOf(S)} options={GOALS.map((g) => [g, g])} onChange={(g) => patch({ g })} />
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
    </>
  );
}
