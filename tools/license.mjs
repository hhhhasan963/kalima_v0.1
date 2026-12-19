#!/usr/bin/env node
// أداة التراخيص (تعمل على جهازك أنت فقط، بدون سيرفر)
//   npm run license -- init                                  ينشئ زوج مفاتيح جديداً (الخاص في license-private.jwk — لا ترفعه ولا تشاركه!)
//   npm run license -- issue --device XXXX-XXXX-XXXX-XXXX --max 3 --days 90
//   npm run license -- verify <الرمز> --device XXXX-XXXX-XXXX-XXXX
import { webcrypto } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { b64uEncode, dayNumber, groupCode, normalizeDeviceCode, verifyLicense, dayToDate } from '../src/lib/license.js';

const subtle = webcrypto.subtle;
const PRIVATE = 'license-private.jwk';
const DEMO_PRIVATE = 'tools/demo-license-private.jwk';
const PUBLIC_FILE = 'src/lib/licensePublic.js';

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name, def) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : def;
};

function publicFileText(jwk, demo) {
  return `// المفتاح العام للتراخيص (ECDSA P-256). ${demo ? 'هذا مفتاح تجريبي! شغّل: npm run license -- init  قبل نشر التطبيق.' : 'مولَّد بواسطة: npm run license -- init'}
export const IS_DEMO_KEY = ${demo};
export const PUBLIC_JWK = ${JSON.stringify(jwk, null, 2)};
`;
}

async function init() {
  if (existsSync(PRIVATE) && !args.includes('--force')) {
    console.error(`الملف ${PRIVATE} موجود. لإنشاء مفاتيح جديدة (وإبطال كل التراخيص السابقة) أضف --force`);
    process.exit(1);
  }
  const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const priv = await subtle.exportKey('jwk', kp.privateKey);
  const pub = await subtle.exportKey('jwk', kp.publicKey);
  writeFileSync(PRIVATE, JSON.stringify(priv));
  writeFileSync(PUBLIC_FILE, publicFileText({ kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y }, false));
  console.log(`تم. المفتاح الخاص: ${PRIVATE} (احفظ نسخة آمنة منه ولا ترفعه إلى git).\nالمفتاح العام كُتب في ${PUBLIC_FILE} — أعد بناء التطبيق.`);
}

async function loadPrivate() {
  const file = existsSync(PRIVATE) ? PRIVATE : DEMO_PRIVATE;
  if (file === DEMO_PRIVATE) console.error('⚠ تنبيه: أستعمل المفتاح التجريبي. شغّل "npm run license -- init" لمفتاحك الخاص قبل النشر.');
  return subtle.importKey('jwk', JSON.parse(readFileSync(file, 'utf8')), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
}

async function publicJwk() {
  const m = await import('../' + PUBLIC_FILE + '?t=' + Date.now());
  return m.PUBLIC_JWK;
}

async function issue() {
  const device = normalizeDeviceCode(opt('device'));
  if (!device) throw new Error('--device مطلوب: رمز الجهاز من التطبيق (16 حرفاً مثل ABCD-EFGH-JKMN-PQRS)');
  const max = parseInt(opt('max', '2'), 10);
  const days = parseInt(opt('days', '90'), 10);
  if (!(max >= 1 && max <= 100) || !(days >= 1 && days <= 3650)) throw new Error('--max بين 1 و100، و--days بين 1 و3650');
  const today = dayNumber();
  const payload = JSON.stringify({ v: 1, d: device, m: max, e: today + days, i: today });
  const bytes = new TextEncoder().encode(payload);
  const sig = new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await loadPrivate(), bytes));
  const token = `AL1.${b64uEncode(bytes)}.${b64uEncode(sig)}`;
  console.log(`\nالجهاز: ${groupCode(device)}\nعدد الطلاب: ${max}\nينتهي: ${dayToDate(today + days).toISOString().slice(0, 10)}\n\n${token}\n`);
}

async function verify() {
  const token = args[1];
  const device = normalizeDeviceCode(opt('device'));
  if (!token || !device) throw new Error('الاستعمال: verify <الرمز> --device XXXX-XXXX-XXXX-XXXX');
  console.log(JSON.stringify(await verifyLicense(token, { publicJwk: await publicJwk(), deviceCode: device }), null, 2));
}

const run = { init, issue, verify }[cmd];
if (!run) {
  console.log('الأوامر: init | issue --device ... --max N --days N | verify <الرمز> --device ...');
  process.exit(1);
}
run().catch((e) => {
  console.error('خطأ:', e.message);
  process.exit(1);
});
