import { useCallback, useEffect, useRef, useState } from 'react';

export function useToast(ms = 2200) {
  const [msg, setMsg] = useState('');
  const t = useRef(0);
  const show = useCallback(
    (m) => {
      clearTimeout(t.current);
      setMsg(m);
      t.current = setTimeout(() => setMsg(''), ms);
    },
    [ms]
  );
  useEffect(() => () => clearTimeout(t.current), []);
  return [msg, show];
}
