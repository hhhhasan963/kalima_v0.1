import { useEffect } from 'react';

// سلوك النوافذ الحوارية لقارئات الشاشة ولوحة المفاتيح:
//  - تعطيل بقية الصفحة (inert + aria-hidden) أثناء فتح النافذة (عدّاد لأن النوافذ قد تتراكم)
//  - تركيز العنوان عند الفتح، وحبس Tab داخل النافذة، وإعادة التركيز للعنصر السابق عند الإغلاق
let depth = 0;
export function useModal(open, ref) {
  useEffect(() => {
    if (!open) return undefined;
    const root = document.getElementById('root');
    const prev = document.activeElement;
    depth++;
    root?.setAttribute('inert', '');
    root?.setAttribute('aria-hidden', 'true');

    const focusables = () =>
      [...(ref.current?.querySelectorAll('button:not([disabled]),input:not([disabled]),select,textarea,[href],[tabindex]:not([tabindex="-1"])') ?? [])].filter((el) => el.offsetParent !== null);
    const raf = requestAnimationFrame(() => (ref.current?.querySelector('[data-autofocus]') ?? focusables()[0] ?? ref.current)?.focus?.());

    const onKey = (e) => {
      if (e.key !== 'Tab' || !ref.current) return;
      const f = focusables();
      if (!f.length) return;
      const a = document.activeElement;
      const outside = !ref.current.contains(a);
      if (e.shiftKey && (a === f[0] || outside || a === ref.current.querySelector('[data-autofocus]'))) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && (a === f[f.length - 1] || outside)) {
        e.preventDefault();
        f[0].focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      depth--;
      if (depth <= 0) {
        depth = 0;
        root?.removeAttribute('inert');
        root?.removeAttribute('aria-hidden');
      }
      if (prev && prev.isConnected) prev.focus?.();
    };
  }, [open, ref]);
}
