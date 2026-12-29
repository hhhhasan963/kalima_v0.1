import { useState } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import DeleteAccount from './DeleteAccount.jsx';

const SYNC_TEXT = {
  loading: 'جارٍ تحميل تقدّمك…',
  synced: '✓ تقدّمك محفوظ على حسابك',
  saving: 'جارٍ الحفظ…',
  offline: 'غير متصل — سيُحفظ تقدّمك عند عودة الاتصال',
  error: 'تعذّر الحفظ، سنعيد المحاولة تلقائياً',
  off: '',
};

// قسم «الحساب» في «ملفي»: البريد والمزامنة وتسجيل الخروج وحذف الحساب
export default function AccountSection() {
  const { sync, cloud, flush } = useStore();
  const { user, offline, signOut, guest, preview } = useAuth();
  const [leaving, setLeaving] = useState(false);
  if (!cloud || !user) return null;
  return (
    <>
      <p className="sec">الحساب</p>
      <div className="card acct">
        <div>
          <b dir="auto">{user.email}</b>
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
      {!guest && !preview && <DeleteAccount />}
    </>
  );
}
