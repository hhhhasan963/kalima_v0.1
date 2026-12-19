// رسم صورة النتيجة على Canvas (للمشاركة كصورة أو PDF). دائماً بألوان فاتحة ليسهل طباعتها.
import { current, fmt, gradeOf, isPass, passMarkFor, stats } from './grades.js';
import { yearName } from './api.js';
import { APP_VERSION } from '../version.js';
import logoUrl from '../assets/logo.png';

const W = 1080;
const M = 40;
const FONT = 'Cairo, "Segoe UI", Tahoma, sans-serif';
const C = {
  bg: '#F4F9FF', card: '#FFFFFF', line: '#DBE9F8', ink: '#17407F', muted: '#6B7A90', failTint: '#FFF6F6',
  tone: { ex: ['#0E9F6E', '#DCF5EA'], vg: ['#0AA0E0', '#DFF2FC'], gd: ['#3B6FD4', '#E3EBFA'], ok: ['#D9890B', '#FDF0D8'], fail: ['#DC3C3C', '#FDE3E3'], na: ['#64748B', '#E8EDF5'] },
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) return ctx.roundRect(x, y, w, h, r);
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// نص مع اختصار بنقاط إذا زاد عن العرض. align: right | left | center
function text(ctx, str, x, y, { size = 28, weight = 600, color = C.ink, align = 'right', maxW } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.direction = 'rtl';
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  let s = String(str);
  if (maxW && ctx.measureText(s).width > maxW) {
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    s += '…';
  }
  ctx.fillText(s, x, y);
}

const loadImage = (src) =>
  new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });

const ROW_H = 84, ROW_GAP = 12, HEAD_H = 210, SUM_H = 190, TITLE_H = 76, FOOT_H = 96;

// يرجع Canvas جاهزاً: المواد مجمّعة حسب سنة المادة، بآخر علامة لكل مادة
export async function renderResultCanvas({ student, fetchedAt }) {
  try {
    await document.fonts.load(`700 40px Cairo`);
    await document.fonts.load(`500 28px Cairo`);
  } catch {}
  const logo = await loadImage(logoUrl).catch(() => null);

  const pass = passMarkFor(student.faculty);
  const all = current(student);
  const years = [...new Set(all.map((c) => c.year))].sort((a, b) => a - b);
  const total = stats(all, pass);
  const g = gradeOf(total.avg, pass);

  let H = M + HEAD_H + 20 + SUM_H + 10;
  H += TITLE_H * years.length + all.length * (ROW_H + ROW_GAP);
  H += FOOT_H;

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);

  // ---- بطاقة الطالب
  let y = M;
  const grad = ctx.createLinearGradient(W - M, y, M, y + HEAD_H);
  grad.addColorStop(0, '#17407F');
  grad.addColorStop(1, '#1F5AA8');
  ctx.fillStyle = grad;
  rr(ctx, M, y, W - 2 * M, HEAD_H, 36);
  ctx.fill();
  const xr = W - M - 34;
  text(ctx, student.name, xr, y + 82, { size: 48, weight: 800, color: '#fff', maxW: 640 });
  text(ctx, `${student.faculty} · ${student.department}`, xr, y + 132, { size: 30, weight: 500, color: '#ffffffe6', maxW: 640 });
  text(ctx, `${student.year} · الرقم الجامعي ${student.id}`, xr, y + 176, { size: 28, weight: 500, color: '#ffffffcc', maxW: 640 });
  if (logo) {
    const lh = 150, lw = (logo.width / logo.height) * lh;
    ctx.drawImage(logo, M + 34, y + (HEAD_H - lh) / 2, lw, lh);
  }

  // ---- ملخص المعدل
  y += HEAD_H + 20;
  ctx.fillStyle = C.card;
  rr(ctx, M, y, W - 2 * M, SUM_H, 32);
  ctx.fill();
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 3;
  ctx.stroke();
  const [tc, tbg] = C.tone[g.tone];
  const cx = W - M - 24 - 92, cy = y + SUM_H / 2, R = 74;
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.strokeStyle = tbg;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = tc;
  ctx.beginPath();
  // يبدأ من الأعلى مع عقارب الساعة (مثل الحلقة على الشاشة)
  ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.max(0, Math.min(100, total.avg ?? 0))) / 100, false);
  ctx.stroke();
  text(ctx, (total.avg == null ? '—' : fmt(total.avg)), cx, cy + 6, { size: 46, weight: 800, color: tc, align: 'center' });
  text(ctx, 'المعدل العام', cx, cy + 36, { size: 18, weight: 500, color: C.muted, align: 'center' });
  const kx = cx - R - 40;
  const rows = [['التقدير العام', g.label], ['مواد غير ناجحة', `${total.failed}`], ['مواد ناجحة', `${total.passed}`]];
  rows.forEach(([k, v], i) => {
    const ry = y + 62 + i * 52;
    text(ctx, k, kx, ry, { size: 26, weight: 500, color: C.muted });
    text(ctx, v, M + 44, ry, { size: 30, weight: 800, color: i === 1 && total.failed ? C.tone.fail[0] : C.ink, align: 'left' });
  });
  y += SUM_H + 10;

  // ---- السنوات
  for (const yr of years) {
    const courses = all.filter((c) => c.year === yr);
    const ss = stats(courses, pass);
    const ytone = ss.avg != null && ss.avg >= pass ? C.tone.vg : C.tone.fail;
    y += 14;
    text(ctx, yearName(yr), W - M - 6, y + 40, { size: 34, weight: 800, color: C.ink });
    const pill = `المعدل ${ss.avg == null ? '—' : fmt(ss.avg)}`;
    ctx.font = `800 26px ${FONT}`;
    const pw = ctx.measureText(pill).width + 40;
    ctx.fillStyle = ytone[1];
    rr(ctx, M + 6, y + 8, pw, 48, 24);
    ctx.fill();
    text(ctx, pill, M + 6 + pw / 2, y + 41, { size: 26, weight: 800, color: ytone[0], align: 'center' });
    y += TITLE_H - 14;

    for (const c of courses) {
      const ok = isPass(c, pass);
      const [col, bg] = ok ? C.tone.vg : C.tone.fail;
      ctx.fillStyle = ok ? C.card : C.failTint;
      rr(ctx, M, y, W - 2 * M, ROW_H, 24);
      ctx.fill();
      ctx.strokeStyle = ok ? C.line : '#F6CACA';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = col;
      rr(ctx, W - M - 10, y + 16, 10, ROW_H - 32, 5);
      ctx.fill();
      text(ctx, c.name, W - M - 34, y + ROW_H / 2 + 11, { size: 32, weight: 700, color: C.ink, maxW: 660 });
      ctx.font = `800 36px ${FONT}`;
      const tw = Math.max(90, ctx.measureText(c.total).width + 36);
      ctx.fillStyle = bg;
      rr(ctx, M + 24, y + 14, tw, ROW_H - 28, 20);
      ctx.fill();
      text(ctx, c.total, M + 24 + tw / 2, y + ROW_H / 2 + 12, { size: 36, weight: 800, color: col, align: 'center' });
      y += ROW_H + ROW_GAP;
    }
  }

  // ---- التذييل
  const when = new Date(fetchedAt || Date.now());
  const d = `${when.getFullYear()}/${String(when.getMonth() + 1).padStart(2, '0')}/${String(when.getDate()).padStart(2, '0')}`;
  text(ctx, `علاماتي لايت ${APP_VERSION} · آخر تحديث ${d}`, W / 2, H - 52, { size: 24, weight: 500, color: C.muted, align: 'center' });
  return cv;
}

export const canvasToBlob = (cv, type = 'image/png', q = 0.92) =>
  new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), type, q));
