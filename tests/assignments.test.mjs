import test from 'node:test';
import assert from 'node:assert/strict';
import { announcement, defaultDue, dueInfo, pendingOf, reminder, unfinishedIds, validateAssignment } from '../src/lib/assignmentsView.js';

const NOW = Date.parse('2026-12-26T10:00:00Z');
const at = (h) => new Date(NOW + h * 36e5).toISOString();

test('نص الموعد ونبرته', () => {
  assert.deepEqual(dueInfo(at(-1), NOW), { text: 'فات الموعد', tone: 'late' });
  assert.equal(dueInfo(at(0.5), NOW).tone, 'soon');
  assert.equal(dueInfo(at(5), NOW).text, 'ينتهي بعد 5 ساعة');
  assert.equal(dueInfo(at(30), NOW).text, 'ينتهي غداً');
  assert.equal(dueInfo(at(24 * 4 + 2), NOW).text, 'ينتهي بعد 4 أيام');
  assert.equal(dueInfo(at(24 * 4 + 2), NOW).tone, 'ok');
});

test('المعلّق للطالب: غير المنجز بترتيب الموعد', () => {
  const l = [{ id: 'a', done: false, dueAt: at(50) }, { id: 'b', done: true, dueAt: at(1) }, { id: 'c', done: false, dueAt: at(10) }];
  assert.deepEqual(pendingOf(l).map((x) => x.id), ['c', 'a']);
  assert.deepEqual(pendingOf(null), []);
});

test('من يُذكَّر: المعلّق والفائت فقط', () => {
  const s = [{ id: 1, status: 'done' }, { id: 2, status: 'pending' }, { id: 3, status: 'late' }, { id: 4, status: 'overdue' }];
  assert.deepEqual(unfinishedIds(s), [2, 4]);
});

test('التحقق من نموذج الواجب', () => {
  const ok = { lessonId: 'g9-sb-1', due: new Date(NOW + 864e5).toISOString(), minPct: 70, note: '' };
  assert.deepEqual(validateAssignment(ok, NOW), []);
  assert.equal(validateAssignment({ ...ok, lessonId: '' }, NOW)[0], 'اختر الدرس');
  assert.match(validateAssignment({ ...ok, due: new Date(NOW + 60_000).toISOString() }, NOW)[0], /5 دقائق/);
  assert.match(validateAssignment({ ...ok, due: new Date(NOW + 200 * 864e5).toISOString() }, NOW)[0], /180/);
  assert.equal(validateAssignment({ ...ok, minPct: 33 }, NOW).length, 1);
  assert.equal(validateAssignment({ ...ok, note: 'x'.repeat(121) }, NOW).length, 1);
});

test('نصوص الإشعار ضمن حدود الدالة (60/200)', () => {
  const a = announcement({ label: 'U1', dueAt: at(24), note: 'ن'.repeat(300) });
  assert.ok(a.title.length <= 60 && a.body.length <= 200);
  assert.match(a.body, /U1/);
  const r = reminder({ label: 'U1', dueAt: at(5) }, NOW);
  assert.match(r.body, /ينتهي بعد 5 ساعة/);
  assert.ok(r.title.length <= 60);
});

test('الموعد الافتراضي: غداً 8 مساءً (صيغة datetime-local)', () => {
  const d = defaultDue(new Date(2026, 11, 26, 9, 0));
  assert.equal(d, '2026-12-27T20:00');
});
