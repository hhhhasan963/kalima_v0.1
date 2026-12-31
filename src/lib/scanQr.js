import { Capacitor, registerPlugin } from '@capacitor/core';

export const canScan = Capacitor.getPlatform() === 'android';

// إضافتنا الصغيرة (KalimaScanPlugin.java): ماسح Google الجاهز، دون إذن كاميرا
const KalimaScan = registerPlugin('KalimaScan');

// يعيد النص المقروء، أو null إن ألغى المستخدم. يرمي 'installing' إن كانت وحدة الماسح تُنزَّل
export async function scanQr() {
  const { value } = await KalimaScan.scan();
  return value || null;
}
