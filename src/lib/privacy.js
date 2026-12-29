// بناء نص سياسة الخصوصية من ملف الإعدادات (src/data/privacy.js).
// دالة نقية بلا واجهة: تُستعمل في الصفحة داخل التطبيق، وفي صفحة الويب (tools/build-privacy-html.mjs)، وتُختبر دون متصفح.
// أنواع الكتل: p فقرة · h عنوان فرعي · ul نقاط · ol خطوات · defs بند + وصف + سبب · contact بيانات التواصل

const BLANK = '[…]';
const fill = (s, v) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => (v[k] === undefined || v[k] === '' ? BLANK : String(v[k])));

// القيم الناقصة التي يجب أن يكملها صاحب التطبيق قبل النشر
export const MISSING_LABELS = { developer: 'اسم المسؤول عن التطبيق', contactEmail: 'بريد التواصل' };

const formatDate = (iso) => {
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('ar-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
};

// رابط طلب الحذف: صفحة ويب إن وُجدت، وإلا رسالة بريد جاهزة (فيها بريد الحساب إن عُرف)
function deleteAction(cfg, ctx) {
  if (cfg.deletionUrl) return { href: cfg.deletionUrl, external: true, label: 'افتح صفحة طلب الحذف' };
  if (!cfg.contactEmail) return null;
  const subject = `طلب حذف حساب ${cfg.appName}`;
  const body = [`أرغب في حذف حسابي وبياناتي في تطبيق ${cfg.appName}.`, ctx.accountEmail ? `البريد المسجّل: ${ctx.accountEmail}` : ''].filter(Boolean).join('\n');
  return { href: `mailto:${cfg.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, external: false, label: 'أرسل طلب حذف حسابي' };
}

export function buildPrivacy(cfg, ctx = {}) {
  const v = { app: cfg.appName, dev: cfg.developer, email: cfg.contactEmail, days: cfg.responseDays, region: cfg.serverRegion };
  const F = (s) => fill(s, v);
  const missing = ['developer', 'contactEmail'].filter((k) => !cfg[k]);
  const sections = [];
  const add = (id, title, blocks) => sections.push({ id, title, blocks: blocks.filter(Boolean) });
  const p = (text) => (text ? { t: 'p', text: F(text) } : null);

  add('data', 'ما الذي نجمعه؟', [
    { t: 'defs', items: cfg.collects.map((c) => ({ term: F(c.term), desc: F(c.desc), why: c.why ? F(c.why) : '' })) },
    p(cfg.guestNote),
  ]);

  add('device', 'ما يبقى على جهازك وما لا نجمعه', [
    { t: 'h', text: 'يبقى على جهازك فقط' },
    { t: 'ul', items: cfg.onDevice.map(F) },
    { t: 'h', text: 'لا نجمعه أبداً' },
    { t: 'ul', items: cfg.notCollected.map(F) },
  ]);

  add('who', 'من يرى بياناتك؟', [p(cfg.staffSees), p(cfg.othersSee)]);

  add('third', 'الجهات التي تعالج البيانات معنا', [
    { t: 'defs', items: cfg.processors.map((x) => ({ term: F(x.name), desc: F(x.role), why: x.data ? F(x.data) : '' })) },
    cfg.serverRegion ? p('موقع خادم التخزين: {region}.') : null,
    p(cfg.deviceEngineNote),
  ]);

  add('keep', 'كم نحتفظ بها؟', [p(cfg.retention)]);

  add('rights', 'حقوقك', [{ t: 'ul', items: cfg.rights.map(F) }]);

  add('delete', 'كيف أحذف حسابي؟', [
    p('أسرع طريقة من داخل التطبيق: «ملفي» ثم «حذف الحساب»، ويُطلب بريدك وكلمة السر ورمز يصلك على البريد.'),
    { t: 'h', text: 'أو بالبريد (إن حذفتَ التطبيق من هاتفك):' },
    {
      t: 'ol',
      items: [
        F('أرسل رسالة إلى {email} من البريد المسجّل في حسابك، بعنوان «طلب حذف حساب {app}».'),
        'نتأكد أن الطلب من صاحب الحساب.',
        F('نحذف الحساب وبياناته خلال {days} يوماً، ونؤكد لك بالرد.'),
      ],
    },
    p(cfg.deletes),
    cfg.deletionUrl ? p('يمكنك أيضاً تقديم الطلب من الرابط: ' + cfg.deletionUrl) : null,
  ]);

  add('kids', 'الأطفال والقاصرون', [p(cfg.kids)]);
  add('safe', 'حماية البيانات', [p(cfg.security)]);
  add('changes', 'تعديل هذه الصفحة', [p(cfg.changes)]);
  add('contact', 'التواصل', [{ t: 'contact', developer: cfg.developer || BLANK, email: cfg.contactEmail || BLANK }]);

  return {
    title: 'سياسة الخصوصية',
    appName: cfg.appName,
    updated: cfg.updated,
    updatedLabel: formatDate(cfg.updated),
    lead: F(cfg.lead),
    summary: cfg.summary.map(F),
    sections,
    deleteAction: deleteAction(cfg, ctx),
    missing,
  };
}
