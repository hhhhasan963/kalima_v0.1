// قراءة رمز QR داخل التطبيق (jsQR): دون خدمات Google ولا إنترنت
export const canScan = !!globalThis.navigator?.mediaDevices?.getUserMedia;

// يقرأ الرمز من فيديو أو صورة بعد تصغيرها إلى حد أقصى
export async function decodeFrom(source, width, height, max, canvas = document.createElement('canvas')) {
  const { default: jsQR } = await import('jsqr');
  const k = Math.min(1, max / Math.max(width, height));
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, canvas.width, canvas.height);
  const d = g.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' })?.data || null;
}

export async function decodeFile(file) {
  const img = await createImageBitmap(file);
  return decodeFrom(img, img.width, img.height, 1200);
}
