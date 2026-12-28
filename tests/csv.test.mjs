// تصدير CSV وطلاب يحتاجون متابعة:  node --test tests/csv.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { toCsv } from '../src/lib/csv.js';
import { attention, csvName, filterUsers, needsAttention, reasonTexts, studentCsv, usersCsv } from '../src/lib/usersView.js';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const day = (n) => new Date(NOW - n * 864e5).toISOString();
const S = (o) => ({ id: o.id, email: o.id + '@x.com', name: o.id, isTeacher: false, lastSeen: null, lastAttempt: null, attempts: 0, avg: null, created_at: day(30), ...o });

test('CSV: BOM للعربية، وتهريب الفاصلة والاقتباس والسطر الجديد، وخلايا فارغة للقيم المفقودة', () => {
  const csv = toCsv([{ title: 'الاسم', get: (r) => r.n }, { title: 'ملاحظة', get: (r) => r.m }], [{ n: 'سارة', m: 'قال: "مرحباً", ثم\nذهب' }, { n: 'عمر', m: null }]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.equal(csv, '\uFEFFالاسم,ملاحظة\r\nسارة,"قال: ""مرحباً"", ثم\nذهب"\r\nعمر,\r\n');
});

test('CSV: حماية من حقن الصيغ (الاسم أو البريد يبدأ بـ = + - @)، والأرقام السالبة تبقى أرقاماً', () => {
  const csv = toCsv([{ title: 'x', get: (r) => r }], ['=HYPERLINK("http://e.com")', '+1+1', '@SUM(A1)', '-5', '-cmd', 'عادي']);
  const lines = csv.split('\r\n');
  assert.equal(lines[1], '"\'=HYPERLINK(""http://e.com"")"');
  assert.equal(lines[2], "'+1+1");
  assert.equal(lines[3], "'@SUM(A1)");
  assert.equal(lines[4], '-5');
  assert.equal(lines[5], "'-cmd");
  assert.equal(lines[6], 'عادي');
});

test('طلاب يحتاجون متابعة: انقطاع أسبوع، ولم يبدأ منذ 3 أيام من التسجيل، ومتوسط دون 60% بعد 3 محاولات', () => {
  assert.deepEqual(attention(S({ id: 'a', lastSeen: day(10) }), NOW), ['inactive']);
  assert.deepEqual(attention(S({ id: 'b', lastSeen: day(2) }), NOW), []);
  assert.deepEqual(attention(S({ id: 'c', created_at: day(5) }), NOW), ['never']);
  assert.deepEqual(attention(S({ id: 'd', created_at: day(1) }), NOW), [], 'سجّل أمس: ليس بعد');
  assert.deepEqual(attention(S({ id: 'e', lastSeen: day(1), attempts: 4, avg: 45 }), NOW), ['weak']);
  assert.deepEqual(attention(S({ id: 'f', lastSeen: day(1), attempts: 2, avg: 30 }), NOW), [], 'محاولتان فقط: لا حكم');
  assert.deepEqual(attention(S({ id: 'g', lastSeen: day(9), attempts: 5, avg: 50 }), NOW), ['inactive', 'weak']);
  assert.deepEqual(attention({ ...S({ id: 'h', lastSeen: day(30) }), isTeacher: true }, NOW), [], 'المعلم لا يُحسب');
});

test('ترتيب من يحتاجون متابعة: الأكثر أسباباً ثم الأقدم نشاطاً، والتصفية والنصوص', () => {
  const list = [S({ id: 'a', lastSeen: day(10) }), S({ id: 'g', lastSeen: day(9), attempts: 5, avg: 50 }), S({ id: 'z', lastSeen: day(20) }), S({ id: 'ok', lastSeen: day(1) })];
  const r = needsAttention(list, NOW);
  assert.deepEqual(r.map((x) => x.user.id), ['g', 'z', 'a']);
  assert.deepEqual(reasonTexts(r[0].user, r[0].reasons, NOW), ['غير نشط منذ 9 أيام', 'متوسطه 50%']);
  assert.deepEqual(reasonTexts(S({ id: 'n' }), ['never'], NOW), ['لم يبدأ بعد']);
  assert.deepEqual(filterUsers(list, { role: 'attention', now: NOW }).map((u) => u.id), ['a', 'g', 'z']);
});

test('تصدير المستخدمين والطالب: العناوين والصفوف، واسم الملف الآمن', () => {
  const u = [S({ id: 'sara', name: 'سارة', xp: 340, streak: 4, lessonsDone: 3, attempts: 9, avg: 82, lastSeen: day(1), lastAttempt: day(3), created_at: '2026-02-01T00:00:00Z' })];
  const lines = usersCsv(u).split('\r\n');
  assert.equal(lines[0], '\uFEFFالاسم,البريد,الدور,النقاط,أيام متتالية,دروس منجزة,محاولات,المتوسط %,آخر نشاط,تاريخ التسجيل');
  assert.equal(lines[1], 'سارة,sara@x.com,طالب,340,4,3,9,82,2026-12-19,2026-02-01');
  const st = studentCsv([{ label: 'Unit 1', title: 'A Different Class', attempts: 3, avg: 80, best: 90, last: '2026-12-18T10:00:00Z' }]).split('\r\n');
  assert.equal(st[1], 'Unit 1,A Different Class,3,80,90,2026-12-18');
  assert.equal(csvName('سارة أحمد / 3', new Date('2026-12-20T00:00:00Z')), 'kalima-سارة-أحمد-3-2026-12-20.csv');
  assert.equal(csvName('', new Date('2026-12-20T00:00:00Z')), 'kalima-export-2026-12-20.csv');
});
