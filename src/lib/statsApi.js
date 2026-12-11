import { supabase } from './supabase.js';

// إحصاءات التمارين للمعلم (الدوال في supabase/teacher-quiz-stats.sql). days = عدد الأيام أو null لكل الفترة
export async function loadOverview(days) {
  const { data, error } = await supabase.rpc('teacher_quiz_overview', { p_days: days });
  if (error) throw error;
  return data;
}
export async function loadLessonStats(id, days) {
  const { data, error } = await supabase.rpc('teacher_quiz_lesson', { p_lesson: id, p_days: days });
  if (error) throw error;
  return data;
}
