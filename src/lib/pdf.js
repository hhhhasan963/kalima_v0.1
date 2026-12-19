// ملف PDF بسيط من صفحة واحدة تحتوي صورة النتيجة (JPEG) — بدون أي مكتبة.
// الصفحة بعرض 595pt (A4) وطول يناسب الصورة، فتبقى القراءة سهلة حتى لو كانت النتيجة طويلة.
import { canvasToBlob } from './render.js';

const enc = new TextEncoder();

export async function canvasToPdf(cv) {
  const jpg = new Uint8Array(await (await canvasToBlob(cv, 'image/jpeg', 0.92)).arrayBuffer());
  const pw = 595;
  const ph = Math.round((pw * cv.height) / cv.width);
  const content = enc.encode(`q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`);

  const parts = [];
  const offsets = [];
  let len = 0;
  const push = (u8) => {
    parts.push(u8);
    len += u8.length;
  };
  const str = (s) => push(enc.encode(s));
  const obj = (n, body) => {
    offsets[n] = len;
    str(`${n} 0 obj\n`);
    if (typeof body === 'string') str(body);
    else body();
    str('\nendobj\n');
  };

  str('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  obj(4, () => {
    str(`<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
    push(jpg);
    str('\nendstream');
  });
  obj(5, () => {
    str(`<< /Length ${content.length} >>\nstream\n`);
    push(content);
    str('\nendstream');
  });
  const xref = len;
  str('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) str(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
  str(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return new Blob([out], { type: 'application/pdf' });
}
