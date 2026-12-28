import { useEffect, useRef } from 'react';
import { listenBack } from '../lib/native.js';

// زر الرجوع في أندرويد (Capacitor): يتحكم به التطبيق بدل خروج المتصفح.
// handle() تعيد true إن عالجت الرجوع، وإلا يُطلب «رجوع مرة أخرى للإغلاق» (onFirstExit).
// listenBack دالة async: لا يجوز إرجاع وعدها من useEffect (React يعامل ما يُعاد كدالة تنظيف فينهار التطبيق).
export function useBackButton(handle, onFirstExit) {
  const handleRef = useRef(handle);
  const exitRef = useRef(onFirstExit);
  handleRef.current = handle;
  exitRef.current = onFirstExit;
  useEffect(() => {
    let off = () => {};
    let dead = false;
    listenBack(
      () => handleRef.current(),
      () => exitRef.current && exitRef.current()
    ).then((f) => (dead ? f() : (off = f)));
    return () => {
      dead = true;
      off();
    };
  }, []);
}
