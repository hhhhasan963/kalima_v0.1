import { useState } from 'react';
import { askReminderPermission, isNativeApp } from '../lib/notify.js';
import { goalOf, GOALS, todayPoints, VIP_DAYS, VIP_POINTS } from '../lib/streak.js';
import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { Switch } from './Controls.jsx';
import Modal from './Modal.jsx';

const LEVELS = {
  100: ['خفيف', 'نحو 10 دقائق دراسة أو 10 أسئلة صحيحة.'],
  200: ['منتظم', 'درس قصير مع تمرينه.'],
  300: ['مجتهد', 'درس وتمرين ومراجعة كلمات.'],
  500: ['متميز', `حقّقه ${VIP_DAYS} أيام متتالية (${VIP_POINTS} نقطة كل يوم) لتُضاف إلى الطلاب المتميزين في التطبيق.`],
};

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

export default function GoalCard() {
  const { S, patch } = useStore();
  const { preview } = useAuth();
  const fx = useFx();
  const [open, setOpen] = useState(false);
  const goal = goalOf(S);
  const done = todayPoints(S);
  return (
    <div className="card pcard" id="goal">
      <div className="pc-head">
        <b>هدف اليوم</b>
        <button type="button" className="nm-edit" id="goaledit" onClick={() => setOpen(true)}>تعديل ✏️</button>
      </div>
      <div className="bar"><i style={{ width: Math.min(100, (done / goal) * 100) + '%' }} /></div>
      <small>
        <bdi dir="ltr">{done} / {goal}</bdi> · {done >= goal ? 'حققت هدف اليوم 🎉' : `بقي ${goal - done} نقطة`}
      </small>
      {open && (
        <Modal title="الهدف اليومي" onClose={() => setOpen(false)}>
          {GOALS.map((g) => (
            <button type="button" key={g} className={'goal-o' + (g === goal ? ' on' : '')} aria-pressed={g === goal} onClick={() => patch({ g })}>
              <b>{g} نقطة · {LEVELS[g][0]}</b>
              <small>{LEVELS[g][1]}</small>
            </button>
          ))}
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
              {S.rm && <TimeButton value={S.rh || '19:00'} onChange={(rh) => patch({ rh })} />}
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
