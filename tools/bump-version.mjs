#!/usr/bin/env node
// npm run bump    ← نسخة تطوير: V1.00 → V1.001 → … → V1.009 (لا تُنشر للطلاب)
// npm run release ← نسخة طلاب: V1.003 → V1.01
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function nextVersion(v, release) {
  const m = /^V(\d+)\.(\d{2,3})$/.exec(v);
  if (!m) throw new Error('رقم إصدار غير صالح: ' + v);
  let major = +m[1];
  // ما قبل الإطلاق (0.x): رقم بعد رقم، و«release» يعني نسخة الإطلاق
  if (major === 0) {
    if (release) return 'V1.00';
    if (+m[2] >= 99) throw new Error('انتهت أرقام 0.x، استعمل npm run release');
    return 'V0.' + String(+m[2] + 1).padStart(2, '0');
  }
  let n = +m[2].padEnd(3, '0'); // أجزاء من ألف
  if (release) n = (Math.floor(n / 10) + 1) * 10;
  else {
    if (n % 10 === 9) throw new Error('الحد 9 نسخ تطوير بين إصدارين. استعمل npm run release');
    n += 1;
  }
  if (n >= 1000) {
    major++;
    n = 0;
  }
  const s = String(n).padStart(3, '0');
  return `V${major}.${n % 10 ? s : s.slice(0, 2)}`;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const file = 'src/version.js';
  const src = readFileSync(file, 'utf8');
  const cur = /V\d+\.\d{2,3}/.exec(src)?.[0];
  const next = nextVersion(cur, process.argv.includes('--release'));
  writeFileSync(file, src.replace(cur, next));
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const [, a, b] = /V(\d+)\.(\d+)/.exec(next);
  pkg.version = `${a}.0.${a === '0' ? +b : +b.padEnd(3, '0')}`;
  writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
  console.log(`${cur} → ${next}  (أضف سطراً في CHANGELOG.md)`);
}
