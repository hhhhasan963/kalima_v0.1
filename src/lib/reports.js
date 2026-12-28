// «أبلغ عن خطأ»: بلاغ الطالب إلى المعلم (supabase/content-reports.sql). 10 بلاغات يومياً، والملاحظة 300 حرف
export const NOTE_MAX = 300;
export const REASONS = ['الإجابة الصحيحة غير صحيحة', 'خطأ إملائي', 'الترجمة غير دقيقة', 'السؤال غير واضح'];

export async function sendReport({ lessonId, kind, ref, ctx, note }) {
  const { supabase } = await import('./supabase.js'); // كسول: يبقى الملف قابلاً للاختبار في Node
  const { data: id, error } = await supabase.rpc('report_content', {
    p_lesson: lessonId,
    p_kind: kind,
    p_ref: String(ref ?? ''),
    p_ctx: String(ctx ?? '').slice(0, 300),
    p_note: String(note ?? '').trim().slice(0, NOTE_MAX),
  });
  if (error) throw error;
  // تنبيه المعلمين (إشعار)؛ فشله لا يؤثر على البلاغ نفسه
  if (id) supabase.functions.invoke('send-push', { body: { action: 'report_alert', id } }).catch(() => {});
}

export function reportError(e) {
  const msg = (e && e.message) || '';
  if (/report_blocked/.test(msg)) return 'أوقف المعلّم إرسال البلاغات من حسابك.';
  if (/limit/.test(msg)) return 'وصلت الحد اليومي للبلاغات (10). جرّب غداً، وشكراً لمساعدتك.';
  if (/blocked_version/.test(msg)) return 'حدّث التطبيق لإرسال البلاغ.';
  return 'تعذّر إرسال البلاغ. تأكد من الاتصال وحاول مرة ثانية.';
}

// رسالة المعلم الجاهزة من سبب مختار وملاحظة
export const composeNote = (reason, text) => [reason, String(text || '').trim()].filter(Boolean).join(' — ').slice(0, NOTE_MAX);
