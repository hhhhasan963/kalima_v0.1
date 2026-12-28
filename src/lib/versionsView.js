// دوال نقية لصفحة إدارة الإصدارات (المعلم)
export const NAME_RE = /^V(\d+)\.(\d{1,2})$/;

export const codeFromName = (name) => {
  const m = NAME_RE.exec(String(name || '').trim());
  return m ? +m[1] * 1000 + +m[2] : 0;
};

// الأحدث = أعلى إصدار مسموح (كما تفعل الدالة في الخادم)
export const latestOf = (list) => list.filter((v) => v.allowed).sort((a, b) => b.code - a.code)[0] || null;

// أخطاء النموذج (قائمة نصوص؛ فارغة = صالح)
export function validateForm({ name, links, notes }) {
  const errs = [];
  if (!NAME_RE.test(String(name || '').trim())) errs.push('اسم الإصدار يجب أن يكون مثل V0.50');
  const used = (links || []).filter((l) => (l.url || '').trim());
  for (const l of used) if (!/^https:\/\/\S+$/i.test(l.url.trim())) errs.push('الرابط يجب أن يبدأ بـ https:// ولا يحوي مسافات');
  if (String(notes || '').length > 2000) errs.push('الملاحظات أطول من 2000 حرف');
  return errs;
}

// {عنوان: رابط} من حقول النموذج (الفارغ يُهمل، والعنوان الفارغ يصير «تنزيل مباشر»)
export function linksObject(links) {
  const out = {};
  (links || []).forEach((l, i) => {
    const url = (l.url || '').trim();
    if (url) out[(l.title || '').trim() || (i ? 'رابط ' + (i + 1) : 'تنزيل مباشر')] = url;
  });
  return out;
}

export const formFrom = (v) => ({
  name: v ? v.name : '',
  notes: v ? v.notes || '' : '',
  links: Array.from({ length: 2 }, (_, i) => {
    const e = v ? Object.entries(v.links || {})[i] : null;
    return { title: e ? e[0] : '', url: e ? e[1] : '' };
  }),
});

// أرقام تُقترح للإصدار التالي: V0.49 ← V0.50 (و V0.99 ← V1.00)
export function nextName(list) {
  const top = list.reduce((a, v) => Math.max(a, v.code), 0);
  if (!top) return '';
  const major = Math.floor(top / 1000);
  const minor = (top % 1000) + 1;
  return minor > 99 ? `V${major + 1}.00` : `V${major}.${String(minor).padStart(2, '0')}`;
}

export const versionsError = (e) => {
  const msg = (e && e.message) || '';
  if (e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function/i.test(msg)))
    return 'دوال الإصدارات غير موجودة في القاعدة. شغّل supabase/app-versions.sql ثم app-versions-v2.sql.';
  if (/روابط|إجباري|اسم الإصدار|حظر الإصدار|https|رابط|الحد الأقصى|غير موجود/.test(msg)) return msg;
  return 'تعذّر تنفيذ الطلب. تأكد من الاتصال وأنك معلّم.';
};
