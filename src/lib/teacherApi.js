import { supabase } from './supabase.js';

export async function call(fn, args) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data;
}

const JOIN_ERRORS = { bad_code: 'الرمز غير صحيح.', limit: 'محاولات كثيرة. أعد المحاولة بعد ساعة.', is_teacher: 'حساب المعلم لا يرتبط بمعلم.' };
export const joinError = (k) => JOIN_ERRORS[k] || 'تعذّر تنفيذ الطلب.';
