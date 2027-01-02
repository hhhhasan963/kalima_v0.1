import { supabase } from './supabase.js';

export async function call(fn, args) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data;
}

const JOIN_ERRORS = { bad_code: 'الرمز غير صحيح.', limit: 'محاولات كثيرة. أعد المحاولة بعد ساعة.', is_teacher: 'حساب المعلم لا يرتبط بمعلم.', full: 'اكتمل عدد طلاب هذا المعلم', grade: 'هذا المعلم لا يدرّس صفك' };
// رسالة الخادم أولاً إن أرسلها، وإلا نص الرمز
export const joinError = (r) => r?.message || JOIN_ERRORS[r?.error] || 'تعذّر تنفيذ الطلب.';
