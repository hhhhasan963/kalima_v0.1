// يولّد صفحة ويب مستقلة لسياسة الخصوصية من الإعدادات نفسها (src/data/privacy.js)، فتبقى نسخة التطبيق ونسخة الويب متطابقتين.
// الناتج: docs/privacy/index.html ← انشره (مثلاً GitHub Pages) وضع رابطه في deletionUrl وفي Play Console.
// الاستعمال: npm run privacy:html          (يرفض إن كانت بيانات التواصل ناقصة)
//            npm run privacy:html -- --force   (معاينة فقط)
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildPrivacy, MISSING_LABELS } from '../src/lib/privacy.js';
import { PRIVACY } from '../src/data/privacy.js';

const doc = buildPrivacy(PRIVACY);
if (doc.missing.length && !process.argv.includes('--force')) {
  console.error('بيانات ناقصة في src/data/privacy.js: ' + doc.missing.map((k) => MISSING_LABELS[k]).join(' + '));
  process.exit(1);
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const block = (b) => {
  if (b.t === 'p') return `<p>${esc(b.text)}</p>`;
  if (b.t === 'h') return `<h3>${esc(b.text)}</h3>`;
  if (b.t === 'ul') return `<ul>${b.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  if (b.t === 'ol') return `<ol>${b.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`;
  if (b.t === 'defs') return `<dl>${b.items.map((d) => `<div><dt>${esc(d.term)}</dt><dd>${esc(d.desc)}</dd>${d.why ? `<dd class="why">${esc(d.why)}</dd>` : ''}</div>`).join('')}</dl>`;
  if (b.t === 'contact') return `<p>${esc(b.developer)}<br><a href="mailto:${esc(b.email)}">${esc(b.email)}</a></p>`;
  return '';
};
const act = doc.deleteAction;
const sections = doc.sections
  .map((s) => `<section id="${s.id}"><h2>${esc(s.title)}</h2>${s.blocks.map(block).join('')}${s.id === 'delete' && act ? `<p><a class="btn" href="${esc(act.href)}">${esc(act.label)}</a></p>` : ''}</section>`)
  .join('\n');

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(doc.title)} — ${esc(doc.appName)}</title>
<style>
:root{--bg:#eef3f1;--card:#fff;--ink:#17302b;--mut:#5b716b;--line:#cfdcd8;--ok:#1f8a5b;--board:#1f4d45;--chalk:#f2c94c}
@media (prefers-color-scheme:dark){:root{--bg:#101a18;--card:#182623;--ink:#e6f0ed;--mut:#9fb5af;--line:#2c403c}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.9 Cairo,system-ui,"Segoe UI",Tahoma,sans-serif}
main{max-width:680px;margin:0 auto;padding:24px 16px 56px}
h1{margin:0 0 4px;font-size:26px}
h2{margin:0 0 8px;font-size:18px}
h3{margin:14px 0 4px;font-size:14px;color:var(--mut)}
.meta{color:var(--mut);font-size:14px;margin:0 0 16px}
.sum,section{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:0 0 14px}
.sum{border-inline-start:4px solid var(--chalk)}
.jump{display:inline-block;margin:0 0 16px;font-weight:700;color:var(--ok)}
p{margin:0 0 8px}ul,ol{margin:6px 0 8px;padding-inline-start:22px}
dl{margin:0;display:grid;gap:14px}dt{font-weight:700}dd{margin:2px 0 0}dd.why{font-size:14px;color:var(--mut)}
a{color:var(--ok);font-weight:700}
.btn{display:inline-block;padding:10px 20px;border-radius:12px;background:var(--board);color:#fff;text-decoration:none}
:focus-visible{outline:3px solid #1c8fd6;outline-offset:2px}
</style>
</head>
<body>
<main>
<h1>${esc(doc.title)}</h1>
<p class="meta">تطبيق «${esc(doc.appName)}» · آخر تحديث: ${esc(doc.updatedLabel)}</p>
<a class="jump" href="#delete">طلب حذف الحساب والبيانات ↓</a>
<div class="sum"><p><b>${esc(doc.lead)}</b></p><ul>${doc.summary.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
${sections}
</main>
</body>
</html>
`;

mkdirSync(new URL('../docs/privacy/', import.meta.url), { recursive: true });
writeFileSync(new URL('../docs/privacy/index.html', import.meta.url), html);
console.log('تم: docs/privacy/index.html' + (doc.missing.length ? ' (معاينة: بيانات ناقصة)' : ''));
