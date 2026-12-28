import { Capacitor } from '@capacitor/core';

// في المتصفح: تنزيل عادي. داخل تطبيق أندرويد رابط التنزيل لا يعمل، فنكتب الملف مؤقتاً ونفتح نافذة المشاركة
export async function saveTextFile(name, text, type = 'application/json') {
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, files: [uri] });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
