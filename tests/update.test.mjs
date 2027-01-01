import test from 'node:test';
import assert from 'node:assert/strict';
import { versionCode } from '../src/lib/versionCode.js';
import { checkUpdate, isSnoozed, parseUpdate, resetSnooze, safeLinks, snooze } from '../src/lib/update.js';

const mem = () => {
  const d = {};
  return { getItem: (k) => d[k] ?? null, setItem: (k, v) => (d[k] = v) };
};

test('versionCode: القيم الحدّية', () => {
  assert.equal(versionCode('V0.49'), 49);
  assert.equal(versionCode('V0.99'), 99);
  assert.equal(versionCode('V1.00'), 1000);
  assert.equal(versionCode('V1.001'), 1001);
  assert.equal(versionCode('V1.01'), 1010);
  assert.equal(versionCode('V1.02'), 1020);
  assert.equal(versionCode('abc'), 0);
  assert.equal(versionCode('V0.100'), 0);
});

test('روابط https فقط', () => {
  const l = safeLinks({ a: 'https://x.com/a.apk', b: 'http://x.com', c: 'javascript:alert(1)', d: '', e: 5 });
  assert.deepEqual(l, { a: 'https://x.com/a.apk' });
  assert.deepEqual(safeLinks(null), {});
  assert.deepEqual(safeLinks(['https://x.com']), {});
});

test('parseUpdate: حالة غير معروفة تُعامل ok', () => {
  assert.equal(parseUpdate({ status: 'weird' }).status, 'ok');
  assert.equal(parseUpdate(null).status, 'ok');
  const r = parseUpdate({ status: 'optional', latest_name: 'V0.50', latest_code: 50, links: { t: 'https://x.com' }, notes: 'n' });
  assert.deepEqual(r, { status: 'optional', name: 'V0.50', latest: 50, links: { t: 'https://x.com' }, notes: 'n' });
});

test('checkUpdate: يُرسل رقم النسخة ويحفظ الرد', async () => {
  let sent;
  const store = mem();
  const r = await checkUpdate({ rpc: async (c) => ((sent = c), { status: 'optional', latest_name: 'V0.50', latest_code: 50 }), store, code: 49 });
  assert.equal(sent, 49);
  assert.equal(r.status, 'optional');
  assert.ok(store.getItem('kalima.update.v1'));
});

test('بلا اتصال: يبقى المنع لنفس النسخة ولا يُفرض على غيرها أو على غير المحظور', async () => {
  const store = mem();
  await checkUpdate({ rpc: async () => ({ status: 'blocked', latest_name: 'V0.50' }), store, code: 49 });
  const off = async () => {
    throw new Error('network');
  };
  assert.equal((await checkUpdate({ rpc: off, store, code: 49 })).status, 'blocked');
  assert.equal(await checkUpdate({ rpc: off, store, code: 50 }), null);
  const s2 = mem();
  await checkUpdate({ rpc: async () => ({ status: 'optional' }), store: s2, code: 49 });
  assert.equal(await checkUpdate({ rpc: off, store: s2, code: 49 }), null);
});

test('لاحقاً: ساعة لنفس الإصدار الأحدث فقط', () => {
  resetSnooze();
  const t0 = 1_000_000;
  snooze(50, t0);
  assert.equal(isSnoozed(50, t0 + 59 * 60 * 1000), true);
  assert.equal(isSnoozed(50, t0 + 61 * 60 * 1000), false);
  assert.equal(isSnoozed(51, t0 + 1000), false);
});

import { makeGuardedFetch } from '../src/lib/guardFetch.js';

test('guardFetch: رد blocked_version يُبلَّغ عنه، وغيره لا', async () => {
  let n = 0;
  const mk = (status, body) => async () => new Response(body, { status });
  await makeGuardedFetch(mk(400, '{"message":"blocked_version"}'), () => n++)('x');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(n, 1);
  await makeGuardedFetch(mk(400, '{"message":"other"}'), () => n++)('x');
  await makeGuardedFetch(mk(200, 'blocked_version'), () => n++)('x');
  await makeGuardedFetch(mk(500, 'blocked_version'), () => n++)('x');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(n, 1);
});


test('الترقيم: تطوير ثم إصدار، ودرس منجز ورقم الواتساب', async () => {
  const { nextVersion } = await import('../tools/bump-version.mjs');
  assert.equal(nextVersion('V1.00', false), 'V1.001');
  assert.equal(nextVersion('V1.002', true), 'V1.01');
  assert.equal(nextVersion('V1.01', false), 'V1.011');
  assert.equal(nextVersion('V1.012', true), 'V1.02');
  assert.throws(() => nextVersion('V1.009', false));
  const { lessonFinished, cleanPhone } = await import('../src/lib/profile.js');
  assert.equal(lessonFinished(10, 15), true);
  assert.equal(lessonFinished(9, 15), false);
  assert.equal(lessonFinished(14, 14), false);
  assert.equal(cleanPhone('+963 944-123 456'), '+963944123456');
  assert.equal(cleanPhone(''), '');
  assert.equal(cleanPhone('abc'), null);
});

test('الترقيم قبل الإطلاق: 0.x ثم V1.00', async () => {
  const { nextVersion } = await import('../tools/bump-version.mjs');
  assert.equal(nextVersion('V0.80', false), 'V0.81');
  assert.equal(nextVersion('V0.85', true), 'V1.00');
});
