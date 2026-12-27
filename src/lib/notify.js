// التذكير اليومي (إشعار محلي) وإشعارات المعلم (Firebase). كلاهما داخل تطبيق أندرويد فقط.
import { Capacitor } from '@capacitor/core';
import { supabase } from './supabase.js';
import { dayKey } from './streak.js';
import { CATS, channelId } from './pushCats.js';
import { REMINDER_IDS, reminderPlan } from './reminderPlan.js';

export const isNativeApp = Capacitor.isNativePlatform();
// لا يُفعَّل إلا بعد إضافة google-services.json: استدعاء register بدونه يُغلق التطبيق
const pushEnabled = isNativeApp && import.meta.env.VITE_PUSH_ENABLED === '1';


// قناة إشعارات أندرويد لكل تصنيف (يتحكم الطالب بصوت كل قناة من إعدادات الهاتف). فشل الإنشاء لا يوقف شيئاً
let channelsOk = null;
export async function ensureChannels() {
  if (!isNativeApp) return false;
  if (channelsOk !== null) return channelsOk;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    for (const c of CATS)
      await LocalNotifications.createChannel({ id: channelId(c.id), name: c.label, description: c.hint, importance: c.importance, visibility: 1, vibration: true });
    channelsOk = true;
  } catch {
    channelsOk = false;
  }
  return channelsOk;
}

// يفتح شاشة إشعارات التطبيق في إعدادات الهاتف (الصوت والقنوات والإيقاف). يُرجع false إن تعذّر
export async function openPhoneNotificationSettings() {
  if (!isNativeApp) return false;
  try {
    const { NativeSettings, AndroidSettings } = await import('capacitor-native-settings');
    await NativeSettings.openAndroid({ option: AndroidSettings.AppNotification });
    return true;
  } catch {
    return false;
  }
}

export async function askReminderPermission() {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  return (await LocalNotifications.requestPermissions()).display === 'granted';
}

const ids = () => REMINDER_IDS.map((id) => ({ id }));

// يجدول التذكيرات (أسبوع ثم تباعد)، ويتخطى اليوم إن تحقق هدفه. يُعاد عند كل تغيير
export async function scheduleReminders({ on, time, doneToday }) {
  if (!isNativeApp) return;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.cancel({ notifications: ids() });
  const channel = (await ensureChannels()) ? { channelId: channelId('reminder') } : {};
  if (!on || (await LocalNotifications.checkPermissions()).display !== 'granted') return;
  const notifications = reminderPlan({ time, doneToday }).map((r) => ({
    id: r.id,
    title: r.late ? 'اشتقنا لك 👋' : 'كلمة 🔥',
    body: r.late ? 'درس قصير يكفي للعودة. نحن بانتظارك!' : 'لم تحقق هدف اليوم بعد. دقائق قليلة تحافظ على سلسلتك!',
    schedule: { at: r.at, allowWhileIdle: true },
    ...channel,
  }));
  if (notifications.length) await LocalNotifications.schedule({ notifications });
}

// عند تسجيل الخروج: لا يستمر التذكير بعد خروج صاحب الحساب
export async function cancelReminders() {
  if (!isNativeApp) return;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.cancel({ notifications: ids() });
}

let token = null;

export async function registerPush() {
  if (!pushEnabled || !supabase) return;
  const { PushNotifications } = await import('@capacitor/push-notifications');
  if ((await PushNotifications.requestPermissions()).receive !== 'granted') return;
  await PushNotifications.removeAllListeners();
  // وصول إشعار والتطبيق مفتوح: نحدّث الصندوق. الضغط على الإشعار: نفتح الصندوق
  await PushNotifications.addListener('pushNotificationReceived', () => window.dispatchEvent(new Event('kalima:push')));
  await PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
    window.dispatchEvent(new Event('kalima:push'));
    // إشعارات المعلم تحمل data.target (مثلاً reports)، وإشعارات الطالب تفتح الصندوق
    const target = a && a.notification && a.notification.data && a.notification.data.target;
    window.dispatchEvent(target ? new CustomEvent('kalima:open-target', { detail: target }) : new Event('kalima:open-inbox'));
  });
  await PushNotifications.addListener('registration', async (t) => {
    token = t.value;
    const { error } = await supabase.rpc('register_push_token', { p_token: token });
    if (error) console.warn('[kalima] تعذّر تسجيل الإشعارات', error.message);
  });
  await PushNotifications.register();
}

// قبل تسجيل الخروج: حتى لا تصل إشعارات الحساب إلى من يستخدم الجهاز بعده
export async function unregisterPush() {
  if (!token || !supabase) return;
  await supabase.from('push_tokens').delete().eq('token', token);
  token = null;
}

const call = async (body) => {
  const { data, error } = await supabase.functions.invoke('send-push', { body });
  if (error) throw error;
  return data;
};

// userIds = null ← جميع الطلاب. scheduledFor (ISO) ← جدولة بدل الإرسال الفوري
export const sendPush = ({ title, body, userIds, scheduledFor, category = 'announce' }) =>
  call({ action: scheduledFor ? 'schedule' : 'send', title, body, category, userIds, scheduledFor });
export const cancelPush = (id) => call({ action: 'cancel', id });

async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}
// { devices, users, students }: كم جهازاً سيصله الإشعار (ids = null ← كل الطلاب)
export const pushStats = (ids, category = null) => rpc('teacher_push_stats', { p_user_ids: ids, p_category: category });
export const pushLog = () => rpc('teacher_push_log', { p_limit: 50 });
