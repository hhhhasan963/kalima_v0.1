import { supabase } from './supabase.js';

// بلاغات الطلاب عن المحتوى (للمعلم) — supabase/content-reports.sql
async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}
const hideEmail = (r) => (String(r.who || '').includes('@') ? { ...r, who: 'طالب' } : r);
export const listReports = (status = 'open') => call('teacher_content_reports', { p_status: status }).then((d) => (d || []).map(hideEmail));
export const reportCount = () => call('teacher_report_count');
export const setReportStatus = (id, status) => call('teacher_set_report_status', { p_id: id, p_status: status });

export const KIND_LABEL = { question: 'سؤال', translation: 'ترجمة', text: 'نص', other: 'أخرى' };

export function reportsError(e) {
  const msg = (e && e.message) || '';
  if (e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function/i.test(msg)))
    return 'دوال البلاغات غير موجودة في القاعدة. شغّل supabase/content-reports.sql.';
  return 'تعذّر تحميل البلاغات. تأكد من الاتصال وأنك معلّم.';
}
export const deleteReport = (id) => call('teacher_delete_report', { p_id: id });
