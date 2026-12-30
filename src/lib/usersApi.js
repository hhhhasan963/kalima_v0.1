import { supabase } from './supabase.js';

// طلاب المعلم وتقدّمهم
async function call(fn, args) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data;
}
// المعلم لا يرى بريد الطالب ولا حسابات المعلمين
const asStudent = (u) => u && { ...u, email: '', name: u.name || 'طالب ' + String(u.id).slice(0, 4) };
export const listUsers = async () => ((await call('teacher_list_users')) || []).filter((u) => !u.isTeacher).map(asStudent);
export const removeStudent = (id) => call('teacher_remove_student', { p_user: id });
export const studentWeak = (id, limit = 15) => call('teacher_student_weak', { p_user: id, p_limit: limit });
export const studentOverview = async (id) => {
  const d = await call('teacher_student_overview', { p_user: id });
  return d && d.email ? { ...asStudent({ ...d, id }) } : d;
};
