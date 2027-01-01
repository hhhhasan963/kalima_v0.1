import { supabase } from './supabase.js';

// واجبات المعلم (supabase/assignments.sql)
async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}
export const listAssignments = () => call('teacher_assignments');
export const assignmentDetail = (id) => call('teacher_assignment_detail', { p_id: id });
export const createAssignment = ({ lessonId, note, dueIso, minPct, userIds }) =>
  call('teacher_create_assignment', { p_lesson: lessonId, p_title: note || null, p_due: dueIso, p_min_pct: Number(minPct) || 0, p_user_ids: userIds });
export const cancelAssignment = (id) => call('teacher_cancel_assignment', { p_id: id });
export const listLessonsForAssign = () => call('teacher_list_lessons');

export function assignmentsError(e) {
  const msg = (e && e.message) || '';
  if (e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function/i.test(msg)))
    return 'دوال الواجبات غير موجودة في القاعدة. شغّل supabase/assignments.sql.';
  if (/الدرس|الموعد|الملاحظة|قائمة الطلاب|غير موجود/.test(msg)) return msg;
  return 'تعذّر تنفيذ الطلب. تأكد من الاتصال وأنك معلّم.';
}
export const deleteAssignment = (id) => call('teacher_delete_assignment', { p_id: id });
