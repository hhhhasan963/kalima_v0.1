// تصنيفات الإشعارات (المعرّفات نفسها في قاعدة البيانات push-v3.sql ودالة send-push)
export const CATS = [
  { id: 'announce', label: 'إعلان', emoji: '📢', color: '#1c8fd6', mutable: true, importance: 3, hint: 'أخبار عامة عن التطبيق' },
  { id: 'reminder', label: 'تذكير', emoji: '⏰', color: '#e07a1f', mutable: true, importance: 4, hint: 'متابعة الدراسة والهدف اليومي' },
  { id: 'lessons', label: 'دروس جديدة', emoji: '📚', color: '#1f8a5b', mutable: true, importance: 3, hint: 'محتوى أُضيف أو تغيّر' },
  { id: 'cheer', label: 'تشجيع', emoji: '🏆', color: '#d89b00', mutable: true, importance: 3, hint: 'تهنئة وإنجازات' },
  { id: 'urgent', label: 'عاجل', emoji: '⚠️', color: '#b3261e', mutable: false, importance: 5, hint: 'تنبيه مهم يظهر دائماً' },
];
export const catOf = (id) => CATS.find((c) => c.id === id) || CATS[0];
// اسم قناة أندرويد لكل تصنيف (نفسه في send-push)
export const channelId = (id) => 'kalima_' + id;
