import { supabase } from './supabase.js';
import { linksObject } from './versionsView.js';

// دوال المعلمين لإدارة الإصدارات (supabase/app-versions-v2.sql)
async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}
export const listVersions = () => call('teacher_app_versions');
export const saveVersion = (form) =>
  call('teacher_save_app_version', { p_name: form.name.trim(), p_links: linksObject(form.links), p_notes: form.notes.trim() });
// allowed = false ← حظر · mandatory = true ← إجباري (القيمة null تُبقي الحالية)
export const setFlags = (code, { allowed = null, mandatory = null }) =>
  call('teacher_set_app_flags', { p_code: code, p_allowed: allowed, p_mandatory: mandatory });
export const deleteVersion = (code) => call('teacher_delete_app_version', { p_code: code });
