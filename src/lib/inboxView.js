// دوال نقية لصندوق الإشعارات (قابلة للاختبار)
export const filterItems = (items, cat) => (cat && cat !== 'all' ? items.filter((n) => n.category === cat) : items);
// أحدث إشعار غير مقروء (القائمة مرتبة من الأحدث)
export const latestUnread = (items) => items.find((n) => !n.read) || null;
export const unreadCount = (items) => items.reduce((a, n) => a + (n.read ? 0 : 1), 0);
export const countsByCat = (items) => items.reduce((o, n) => ((o[n.category] = (o[n.category] || 0) + 1), o), {});
