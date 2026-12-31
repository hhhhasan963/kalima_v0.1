import logo from '../assets/logo.svg';
import { qrPayload } from './teacherQr.js';

const GREEN = '#1f4d45';
const YELLOW = '#f2c94c';

const loadImage = (src) =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

function box(g, x, y, w, h, r, color) {
  g.fillStyle = color;
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, Math.max(r, 0));
  else g.rect(x, y, w, h);
  g.fill();
}

// بطاقة الرمز: مربعات مدورة خضراء، وشعار كلمة في الوسط (تصحيح أخطاء 25٪)، واسم المعلم والرمز
export async function drawQrCard(code, name) {
  const { default: qrcode } = await import('qrcode-generator');
  const qr = qrcode(0, 'Q');
  qr.addData(qrPayload(code));
  qr.make();
  const n = qr.getModuleCount();
  const u = Math.floor(560 / (n + 6));
  const side = u * n;
  const W = 720;
  const H = 960;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  await document.fonts?.ready;
  const font = (size) => `700 ${size}px Cairo, sans-serif`;
  g.textAlign = 'center';

  g.fillStyle = GREEN;
  g.fillRect(0, 0, W, H);
  box(g, 40, 40, W - 80, 720, 40, '#fff');
  g.fillStyle = GREEN;
  g.direction = 'rtl';
  g.font = font(40);
  g.fillText(name || 'معلمك في كلمة', W / 2, 115, W - 140);

  const x0 = (W - side) / 2;
  const y0 = 160 + (560 - side) / 2;
  const inEye = (r, k) => (r < 7 && (k < 7 || k >= n - 7)) || (r >= n - 7 && k < 7);
  for (let r = 0; r < n; r++)
    for (let k = 0; k < n; k++) if (qr.isDark(r, k) && !inEye(r, k)) box(g, x0 + k * u, y0 + r * u, u, u, u / 3, GREEN);
  [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([r, k]) => {
    const x = x0 + k * u;
    const y = y0 + r * u;
    box(g, x, y, 7 * u, 7 * u, u * 1.8, GREEN);
    box(g, x + u, y + u, 5 * u, 5 * u, u * 0.8, '#fff');
    box(g, x + 2 * u, y + 2 * u, 3 * u, 3 * u, u * 0.5, GREEN);
  });

  const img = await loadImage(logo);
  if (img) {
    const w = side * 0.22;
    const p = (W - w) / 2;
    const q = y0 + (side - w) / 2;
    box(g, p - u / 2, q - u / 2, w + u, w + u, u, '#fff');
    g.drawImage(img, p, q, w, w);
  }

  g.fillStyle = YELLOW;
  g.direction = 'ltr';
  g.font = font(76);
  g.fillText(code.split('').join(' '), W / 2, 855);
  g.fillStyle = '#fff';
  g.direction = 'rtl';
  g.font = font(30);
  g.fillText('امسح الرمز من تطبيق كلمة: ملفي ← معلمي', W / 2, 920, W - 60);
  return c.toDataURL('image/png');
}
