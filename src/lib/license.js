// تراخيص الاشتراك الموقّعة (ECDSA P-256 / SHA-256) — تُتحقَّق داخل التطبيق بدون أي سيرفر.
// المفتاح الخاص عندك وحدك (tools/license.mjs)، والمفتاح العام مدمج في التطبيق (licensePublic.js).
// صيغة الرمز:  AL1.<base64url(JSON)>.<base64url(التوقيع 64 بايت)>
// JSON = { v:1, d:"رمز الجهاز 16 حرفاً", m:عدد الطلاب المسموح, e:آخر يوم صلاحية, i:يوم الإصدار }  (الأيام = أيام منذ 1970-01-01 UTC)

const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;

export const DAY_MS = 86400000;
export const dayNumber = (ms = Date.now()) => Math.floor(ms / DAY_MS);
export const dayToDate = (d) => new Date(d * DAY_MS);

// ---------- base64url ----------
export function b64uEncode(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function b64uDecode(str) {
  const p = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const s = atob(p + '='.repeat((4 - (p.length % 4)) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// ---------- رمز الجهاز: SHA-256(salt:id) ← أول 10 بايت ← Base32 (Crockford) = 16 حرفاً ----------
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function base32(bytes) {
  let bits = 0;
  let val = 0;
  let out = '';
  for (const b of bytes) {
    val = (val << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(val >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
export const groupCode = (c) => c.match(/.{1,4}/g).join('-');

// يوحّد ما يكتبه المستخدم: أحرف كبيرة، بدون فواصل، وO→0 وI/L→1 (كما في Crockford). يرجع null إن لم يكن 16 حرفاً صالحاً
export function normalizeDeviceCode(s) {
  const t = String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return t.length === 16 && [...t].every((c) => B32.includes(c)) ? t : null;
}

export async function makeDeviceCode(rawId, salt = 'alamati-lite') {
  const h = new Uint8Array(await subtle().digest('SHA-256', enc.encode(`${salt}:${rawId}`)));
  return base32(h.slice(0, 10)); // 80 بت = 16 حرفاً
}

// ---------- التحقق ----------
export function parseLicense(token) {
  const t = String(token || '').replace(/\s+/g, '');
  const m = /^AL1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(t);
  if (!m) return null;
  try {
    const payloadBytes = b64uDecode(m[1]);
    const sig = b64uDecode(m[2]);
    const payload = JSON.parse(dec.decode(payloadBytes));
    if (sig.length !== 64 || payload.v !== 1 || !Number.isInteger(payload.m) || !Number.isInteger(payload.e) || typeof payload.d !== 'string') return null;
    return { payload, payloadBytes, sig, token: t };
  } catch {
    return null;
  }
}

// يرجع { ok:true, license:{max,exp,iss} } أو { ok:false, reason:'format'|'signature'|'device'|'expired' }
export async function verifyLicense(token, { publicJwk, deviceCode, today = dayNumber() }) {
  const p = parseLicense(token);
  if (!p) return { ok: false, reason: 'format' };
  let good = false;
  try {
    const key = await subtle().importKey('jwk', publicJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    good = await subtle().verify({ name: 'ECDSA', hash: 'SHA-256' }, key, p.sig, p.payloadBytes);
  } catch {
    good = false;
  }
  if (!good) return { ok: false, reason: 'signature' };
  if (p.payload.d !== deviceCode) return { ok: false, reason: 'device' };
  if (today > p.payload.e) return { ok: false, reason: 'expired', license: { max: p.payload.m, exp: p.payload.e, iss: p.payload.i, token: p.token } };
  return { ok: true, license: { max: p.payload.m, exp: p.payload.e, iss: p.payload.i, token: p.token } };
}
