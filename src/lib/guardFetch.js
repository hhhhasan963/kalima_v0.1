// يلفّ fetch: إن ردّ الخادم برسالة blocked_version (نسخة محظورة) نُبلّغ التطبيق ليعرض شاشة المنع فوراً.
export function makeGuardedFetch(fetchImpl, onBlocked) {
  return async (input, init) => {
    const res = await fetchImpl(input, init);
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
