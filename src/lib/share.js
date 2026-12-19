// مشاركة ملف (صورة/PDF): على أندرويد عبر نافذة المشاركة الأصلية، وعلى الويب Web Share أو تنزيل مباشر.
import { isNative } from './native.js';

const blobToBase64 = (blob) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });

const isCancel = (e) => e?.name === 'AbortError' || /cancel/i.test(String(e?.message || e));

// يرجع: 'shared' | 'downloaded' | 'cancelled'
export async function shareBlob(blob, filename, title) {
  try {
    if (isNative) {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      const { Share } = await import('@capacitor/share');
      const { uri } = await Filesystem.writeFile({ path: filename, data: await blobToBase64(blob), directory: Directory.Cache });
      await Share.share({ title, files: [uri], dialogTitle: title });
      return 'shared';
    }
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return 'shared';
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return 'downloaded';
  } catch (e) {
    if (isCancel(e)) return 'cancelled';
    throw e;
  }
}
