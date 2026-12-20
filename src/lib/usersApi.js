import { supabase } from './supabase.js';

// إدارة المستخدمين وتقدّم الطلاب للمعلم (الدوال في supabase/teacher-users.sql)
async function call(fn, args) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data;
}
export const listUsers = () => call('teacher_list_users');
export const setTeacher = (id, on) => call('teacher_set_teacher', { p_user: id, p_on: on });
export const deleteUser = (id) => call('teacher_delete_user', { p_user: id });
export const studentOverview = (id) => call('teacher_student_overview', { p_user: id });
