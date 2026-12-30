// يلفّ fetch: إن ردّ الخادم برسالة blocked_version (نسخة محظورة) نُبلّغ التطبيق ليعرض شاشة المنع فوراً.
// طلبات القاعدة تعرّف نفسها أنها من التطبيق، فيُعامل المدير فيه كمعلم عادي (رؤية المدير للوحة فقط)
export function markApp(input, init) {
  const url = String(input?.url || input);
  if (!url.includes('/rest/v1/')) return init; // دوال الحافة لا تقبل رؤوساً إضافية (CORS)
  const headers = new Headers(init?.headers || input?.headers);
  headers.set('x-kalima-app', 'main');
  return { ...init, headers };
}

export function makeGuardedFetch(fetchImpl, onBlocked) {
  return async (input, init) => {
    const res = await fetchImpl(input, markApp(input, init));
    if (res.status >= 400 && res.status < 500) {
      res
        .clone()
        .text()
        .then((t) => t.includes('blocked_version') && onBlocked())
        .catch(() => {});
    }
    return res;
  };
}
