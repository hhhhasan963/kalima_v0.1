// عرض المستخدمين للمعلم:  node --test tests/users.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ago, filterUsers, lastActivity, sortUsers, summary, userName } from '../src/lib/usersView.js';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const day = (n) => new Date(NOW - n * 864e5).toISOString();
const U = [
  { id: 'a', email: 'sara@x.com', name: 'سارة', isTeacher: false, lastSeen: day(1), lastAttempt: day(3), avg: 90, created_at: day(40) },
  { id: 'b', email: 'omar@x.com', name: null, isTeacher: false, lastSeen: day(20), lastAttempt: null, avg: 50, created_at: day(10) },
  { id: 'c', email: 'teacher@x.com', name: 'الأستاذ', isTeacher: true, lastSeen: day(0), lastAttempt: null, avg: null, created_at: day(100) },
];

test('البحث بالاسم أو البريد، والتصفية حسب الدور', () => {
  assert.deepEqual(filterUsers(U, { q: 'OMAR' }).map((u) => u.id), ['b']);
  assert.deepEqual(filterUsers(U, { q: 'سار' }).map((u) => u.id), ['a']);
  assert.deepEqual(filterUsers(U, { role: 'teachers' }).map((u) => u.id), ['c']);
  assert.deepEqual(filterUsers(U, { role: 'students' }).map((u) => u.id), ['a', 'b']);
});

test('الفرز: الأحدث نشاطاً (الأحدث بين آخر تمرين وآخر دخول) والأعلى متوسطاً', () => {
  assert.deepEqual(sortUsers(U, 'recent').map((u) => u.id), ['c', 'a', 'b']);
  assert.deepEqual(sortUsers(U, 'avg').map((u) => u.id), ['a', 'b', 'c']);
  assert.equal(lastActivity(U[0]), Date.parse(day(1)));
  assert.equal(lastActivity({}), 0);
});

test('ملخص الأعداد: النشطون في آخر 7 أيام', () => {
  assert.deepEqual(summary(U, NOW), { total: 3, teachers: 1, students: 2, active: 2 });
});

test('ago: «الآن» ثم دقائق وساعات وأيام ثم التاريخ، وبلا دخول', () => {
  assert.equal(ago(new Date(NOW - 20e3).toISOString(), NOW), 'الآن');
  assert.equal(ago(new Date(NOW - 2 * 60e3).toISOString(), NOW), 'قبل دقيقتين');
  assert.equal(ago(new Date(NOW - 5 * 3600e3).toISOString(), NOW), 'قبل 5 ساعات');
  assert.equal(ago(day(1), NOW), 'قبل يوم');
  assert.equal(ago(day(12), NOW), 'قبل 12 يوماً');
  assert.equal(ago(day(45), NOW), '2026-11-05');
  assert.equal(ago(null, NOW), 'لم يدخل بعد');
});

test('اسم المستخدم من الاسم أو البريد', () => {
  assert.equal(userName(U[0]), 'سارة');
  assert.equal(userName(U[1]), 'omar');
  assert.equal(userName({}), 'بدون اسم');
});
