import test from 'node:test';
import assert from 'node:assert/strict';
import { weakCsv, weakError } from '../src/lib/usersView.js';

test('تصدير أضعف الأسئلة: كلمة وسؤال مع حماية الصيغ', () => {
  const csv = weakCsv([
    { kind: 'word', label: 'U1', text: 'brave', meaning: 'شجاع', seen: 4, wrong: 3, pct: 75, lastAt: '2026-12-20T10:00:00Z' },
    { kind: 'question', label: 'U2', text: '=HYPERLINK("x")', meaning: null, seen: 2, wrong: 1, pct: 50, lastAt: null },
  ]);
  const lines = csv.replace('\uFEFF', '').trim().split('\r\n');
  assert.equal(lines[0], 'النوع,الدرس,النص,المعنى,مرات الظهور,الأخطاء,نسبة الخطأ %,آخر ظهور');
  assert.equal(lines[1], 'كلمة,U1,brave,شجاع,4,3,75,2026-12-20');
  assert.ok(lines[2].includes("'=HYPERLINK"));
});

test('رسالة الخطأ تدل على ملف SQL عند غياب الدالة', () => {
  assert.match(weakError({ code: 'PGRST202' }), /teacher-weak\.sql/);
});
