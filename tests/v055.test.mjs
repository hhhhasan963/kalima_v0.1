import test from 'node:test';
import assert from 'node:assert/strict';
import { weakList } from '../src/lib/mistakes.js';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = String(v)), removeItem: (k) => delete mem[k] };
const q = await import('../src/lib/quizStats.js');

test('محاولة محظورة النسخة تبقى في الطابور', async () => {
  q.recordAttempt('u1', { id: '1', lesson: 'L', at: new Date().toISOString(), answers: [] });
  await q.syncQuiz({ rpc: async () => ({ status: 400, error: { code: 'P0001', message: 'blocked_version' } }) }, 'u1');
  assert.equal(q.pendingCount('u1'), 1);
});

test('سؤال أُتقن يخرج من «راجع أخطائي»', () => {
  const L = { id: 'a', QB: [{ id: 'g1', c: 'x', v: [] }] };
  const count = (s) => weakList({ a: { g1: s } }, [L]).length;
  assert.equal(count({ n: 20, w: 1, l: 1 }), 0);
  assert.equal(count({ n: 20, w: 1, l: 0 }), 1);
  assert.equal(count({ n: 5, w: 3, l: 1 }), 1);
});

test('طلبات القاعدة تحمل x-kalima-app دون أن تفقد رؤوسها، ودوال الحافة لا', async () => {
  const { markApp } = await import('../src/lib/guardFetch.js');
  const h = markApp('https://x.co/rest/v1/rpc/f', { headers: { apikey: 'k' } }).headers;
  assert.equal(h.get('x-kalima-app'), 'main');
  assert.equal(h.get('apikey'), 'k');
  assert.equal(markApp('https://x.co/functions/v1/send-push', { headers: {} }).headers['x-kalima-app'], undefined);
});

test('رمز QR: يُقرأ رمز كلمة فقط', async () => {
  const { qrPayload, parseQr } = await import('../src/lib/teacherQr.js');
  assert.equal(parseQr(qrPayload('K7MPQ2')), 'K7MPQ2');
  assert.equal(parseQr(' kalima:k7mpq2 '), 'K7MPQ2');
  assert.equal(parseQr('https://example.com'), null);
  assert.equal(parseQr('KALIMA:123'), null);
});

test('حدود المعلمين: رسالة النقل إلى المعلم الأساسي بعد تغيّر الصف فقط', async () => {
  const { movedNote } = await import('../src/lib/movedNote.js');
  const last = { name: 'أ. سمر', grade: 'g9' };
  assert.match(movedNote(last, { chosen: false }, 'g8'), /أ. سمر/);
  assert.equal(movedNote(last, { chosen: false }, 'g9'), '');
  assert.equal(movedNote(last, { chosen: true }, 'g8'), '');
  assert.equal(movedNote(null, { chosen: false }, 'g8'), '');
});
