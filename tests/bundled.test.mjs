// الدروس المضمّنة في التطبيق (نسخة أول تشغيل بلا إنترنت):  node --test tests/bundled.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUNDLED } from '../src/data/bundled.js';
import { bundledLessonsFor } from '../src/lib/bundledLessons.js';

const guest = bundledLessonsFor(BUNDLED, 'guest', 'g9');
const user = bundledLessonsFor(BUNDLED, 'user', 'g9');

test('الزائر بلا إنترنت يرى كل دروس الصف: المفتوح كاملاً والباقي مقفلاً بعنوانه', () => {
  assert.equal(guest.length, BUNDLED.lessons.length + BUNDLED.stubs.length);
  assert.equal(new Set(guest.map((l) => l.id)).size, guest.length, 'درس مكرر');
  assert.ok(guest.some((l) => !l.locked && l.SS.length > 0), 'درس مفتوح واحد على الأقل');
  assert.ok(guest.every((l) => l.t && l.book && l.short), 'لكل درس عنوان وكتاب ورمز');
});

test('الدرس المقفل لا يحمل أي نص ولا أسئلة (لا تسريب لمحتوى المسجّلين)', () => {
  const locked = guest.filter((l) => l.locked);
  assert.ok(locked.length > 0);
  locked.forEach((l) => {
    assert.deepEqual([l.SS.length, l.Q.length, l.QB.length, l.K.length, Object.keys(l.W).length], [0, 0, 0, 0, 0], l.id);
    assert.equal(l.free, false);
  });
});

test('المسجّل: الدرس المضمّن كاملاً فقط، وبقية الدروس تُنزَّل بعد الاتصال', () => {
  assert.equal(user.length, BUNDLED.lessons.length);
  assert.ok(user.every((l) => !l.locked && l.SS.length > 0));
  assert.equal(new Set(user.map((l) => l.book)).size, user.length, 'درس واحد لكل كتاب');
});

test('لا يُضمَّن كاملاً إلا الدرس المفتوح للزائر (حتى لا يُقرأ نص المسجّلين بفكّ الحزمة)', () => {
  assert.ok(BUNDLED.lessons.length > 0);
  BUNDLED.lessons.forEach((l) => assert.equal(l.free, true, l.id));
  assert.ok(BUNDLED.stubs.every((l) => l.locked && l.SS.length === 0), 'عنوان بلا نص');
});

test('صف بلا دروس مضمّنة يعطي قائمة فارغة', () => {
  assert.deepEqual(bundledLessonsFor(BUNDLED, 'guest', 'g99'), []);
});
