import { useEffect, useRef } from 'react';
import { listenBack } from '../lib/native.js';

// يربط زر الرجوع في أندرويد بالتطبيق.
// handle(): ارجع true إذا عالجت الرجوع (مثلاً أغلقت نافذة)، وإلا يُعدّ خروجاً من الرئيسية.
// onFirstExit(): يُستدعى عند أول ضغطة في الرئيسية (اعرض «اضغط مرة أخرى للخروج»).
export function useAndroidBack(handle, onFirstExit) {
  const h = useRef(handle);
  const f = useRef(onFirstExit);
  h.current = handle;
  f.current = onFirstExit;
  useEffect(() => {
    let off = () => {};
    let dead = false;
    listenBack(
      () => h.current?.() === true,
      () => f.current?.()
    ).then((u) => (dead ? u() : (off = u)));
    return () => {
      dead = true;
      off();
    };
  }, []);
}
