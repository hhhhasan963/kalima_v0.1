import { Capacitor } from '@capacitor/core';

export const canScan = Capacitor.getPlatform() === 'android';

// ماسح Google الجاهز: شاشة كاملة دون إذن كاميرا. يحتاج خدمات Google Play
// يعيد النص المقروء، أو null إن ألغى المستخدم
export async function scanQr() {
  const { BarcodeScanner, BarcodeFormat } = await import('@capacitor-mlkit/barcode-scanning');
  const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
  if (!available) {
    await BarcodeScanner.installGoogleBarcodeScannerModule().catch(() => {});
    throw new Error('installing');
  }
  try {
    const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.QrCode], autoZoom: true });
    return barcodes[0]?.rawValue || null;
  } catch (e) {
    if (/cancel/i.test(String(e?.message))) return null;
    throw e;
  }
}
