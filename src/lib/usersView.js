// عرض المستخدمين والطلاب للمعلم: دوال نقية (بحث وفرز وملخصات ونصوص)

export const userName = (u) => (u && (u.name || (u.email ? u.email.split('@')[0] : ''))) || 'بدون اسم';

// آخر نشاط: الأحدث بين آخر تمرين وآخر دخول
export function lastActivity(u) {
  const t = [u.lastAttempt, u.lastSeen].filter(Boolean).map((x) => Date.parse(x)).filter((x) => !isNaN(x));
  return t.length ? Math.max(...t) : 0;
}

// role: all | teachers | students
export function filterUsers(list, { q = '', role = 'all' } = {}) {
  const s = q.trim().toLowerCase();
  return list.filter((u) => {
    if (role === 'teachers' && !u.isTeacher) return false;
    if (role === 'students' && u.isTeacher) return false;
    if (!s) return true;
    return (u.email || '').toLowerCase().includes(s) || (u.name || '').toLowerCase().includes(s);
  });
}

// by: recent (الأحدث نشاطاً أولاً) | name | joined (الأحدث تسجيلاً) | avg (الأعلى متوسطاً)
export function sortUsers(list, by = 'recent') {
  const c = {
    recent: (a, b) => lastActivity(b) - lastActivity(a),
    name: (a, b) => userName(a).localeCompare(userName(b), 'ar'),
    joined: (a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0),
    avg: (a, b) => (b.avg ?? -1) - (a.avg ?? -1),
  }[by];
  return [...list].sort(c);
}

// عدد المستخدمين: الكل · المعلمون · الطلاب · نشطون آخر 7 أيام
export function summary(list, now = Date.now()) {
  const week = now - 7 * 864e5;
  return {
    total: list.length,
    teachers: list.filter((u) => u.isTeacher).length,
    students: list.filter((u) => !u.isTeacher).length,
    active: list.filter((u) => lastActivity(u) >= week).length,
  };
}

const plural = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);

// «قبل 3 أيام» · «الآن» · وبعد شهر التاريخ نفسه
export function ago(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (!iso || isNaN(t)) return 'لم يدخل بعد';
  const s = Math.max(0, Math.floor((now - t) / 1000));
  if (s < 60) return 'الآن';
  const m = Math.floor(s / 60);
  if (m < 60) return 'قبل ' + plural(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة');
  const h = Math.floor(m / 60);
  if (h < 24) return 'قبل ' + plural(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
  const d = Math.floor(h / 24);
  if (d < 30) return 'قبل ' + plural(d, 'يوم', 'يومين', 'أيام', 'يوماً');
  return new Date(t).toISOString().slice(0, 10);
}

export function usersError(e) {
  const msg = (e && e.message) || '';
  if (e && e.code === '42501') return 'هذه الميزة للمعلمين فقط.';
  if (e && (e.code === '42883' || e.code === 'PGRST202' || /could not find the function|does not exist/i.test(msg)))
    return 'دوال المستخدمين غير موجودة في القاعدة بعد. شغّل ملف supabase/teacher-users.sql مرة واحدة.';
  if (/fetch|network/i.test(msg)) return 'تعذّر الاتصال بالإنترنت.';
  return msg || 'حدث خطأ غير متوقع.';
}
