import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrivacy } from '../src/lib/privacy.js';
import { PRIVACY } from '../src/data/privacy.js';

// إعدادات كاملة للاختبار (لا تعتمد على ما كتبته في ملف الإعدادات الحقيقي)
const FULL = { ...PRIVACY, developer: 'جهة تجريبية', contactEmail: 'privacy@example.com', responseDays: 10 };
const flat = (doc) => JSON.stringify(doc);

test('الأقسام موجودة بالترتيب، وبند الحذف منها', () => {
  const ids = buildPrivacy(FULL).sections.map((s) => s.id);
  assert.deepEqual(ids, ['data', 'device', 'who', 'third', 'keep', 'rights', 'delete', 'kids', 'safe', 'changes', 'contact']);
});

test('لا يبقى أي قوس {..} غير مستبدَل في النص', () => {
  assert.doesNotMatch(flat(buildPrivacy(FULL)), /\{\w+\}/);
});

test('عدد أيام الرد يظهر في خطوات الحذف وفي الحقوق', () => {
  const doc = buildPrivacy(FULL);
  const del = doc.sections.find((s) => s.id === 'delete').blocks.find((b) => b.t === 'ol');
  assert.match(del.items[2], /10 يوماً/);
  assert.match(flat(doc.sections.find((s) => s.id === 'rights')), /10 يوماً/);
});

test('طلب الحذف: بريد جاهز فيه بريد الحساب، ورابط الويب يتقدّم عليه', () => {
  const a = buildPrivacy(FULL, { accountEmail: 'student@example.com' }).deleteAction;
  assert.equal(a.external, false);
  assert.ok(a.href.startsWith('mailto:privacy@example.com?subject='));
  assert.match(decodeURIComponent(a.href), /student@example\.com/);
  const w = buildPrivacy({ ...FULL, deletionUrl: 'https://example.com/delete' }).deleteAction;
  assert.deepEqual([w.href, w.external], ['https://example.com/delete', true]);
});

test('بيانات ناقصة: تُرصد، ولا زر حذف بلا بريد ولا رابط', () => {
  const doc = buildPrivacy({ ...FULL, developer: '', contactEmail: '' });
  assert.deepEqual(doc.missing, ['developer', 'contactEmail']);
  assert.equal(doc.deleteAction, null);
});

test('كل بند مما نجمعه له وصف وسبب، وكل جهة معالجة لها دور', () => {
  for (const c of PRIVACY.collects) assert.ok(c.term && c.desc && c.why, c.term);
  for (const p of PRIVACY.processors) assert.ok(p.name && p.role, p.name);
});

test('تاريخ آخر تحديث صيغته YYYY-MM-DD وصالح', () => {
  assert.match(PRIVACY.updated, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(!Number.isNaN(new Date(PRIVACY.updated).getTime()));
});

test('بيانات التواصل في الإعدادات الحقيقية مكتملة وصحيحة', () => {
  assert.deepEqual(buildPrivacy(PRIVACY).missing, []);
  assert.match(PRIVACY.contactEmail, /^[^@\s]+@[^@\s]+\.[^@\s]+$/);
  assert.ok(PRIVACY.developer.length > 2);
});

test('بلا رابط ويب للحذف: لا يُذكر أي رابط في بند الحذف، والزر بريد جاهز', () => {
  assert.equal(PRIVACY.deletionUrl, '');
  const doc = buildPrivacy(PRIVACY, { accountEmail: 'a@b.co' });
  assert.doesNotMatch(flat(doc.sections.find((s) => s.id === 'delete')), /https?:/);
  assert.ok(doc.deleteAction.href.startsWith('mailto:' + PRIVACY.contactEmail));
});

test('بلاغات المحتوى مذكورة في ما نجمعه وفي بند الحذف (تبقى دون ربطها بالحساب)', () => {
  const doc = buildPrivacy(PRIVACY);
  assert.match(flat(doc.sections.find((s) => s.id === 'data')), /بلاغاتك/);
  assert.match(flat(doc.sections.find((s) => s.id === 'delete')), /بلاغات المحتوى/);
});

test('بند الحذف: الطريقة داخل التطبيق أولاً، ثم عنوان «أو بالبريد» قبل خطوات البريد', () => {
  const kinds = buildPrivacy(PRIVACY).sections.find((s) => s.id === 'delete').blocks.map((b) => b.t);
  assert.deepEqual(kinds.slice(0, 3), ['p', 'h', 'ol']);
  const h = buildPrivacy(PRIVACY).sections.find((s) => s.id === 'delete').blocks[1];
  assert.match(h.text, /^أو بالبريد/);
});
