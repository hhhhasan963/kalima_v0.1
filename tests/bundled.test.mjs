// الدروس المضمّنة في التطبيق (نسخة أول تشغيل بلا إنترنت):  node --test tests/bundled.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUNDLED } from '../src/data/bundled.js';
import { bundledLessonsFor } from '../src/lib/bundledLessons.js';
import { compareLessons } from '../src/lib/lessonFile.js';

const guest = bundledLessonsFor(BUNDLED, 'guest', 'g9');
const user = bundledLessonsFor(BUNDLED, 'user', 'g9');
const booksOf = (ls) => [...new Set(ls.map((l) => l.book))];

test('الزائر بلا إنترنت: في كل كتاب الدرس الأول مفتوح، ومكان الوحدتين التاليتين مقفلان', () => {
  assert.ok(booksOf(guest).length > 0);
  booksOf(guest).forEach((b) => {
    const ls = guest.filter((l) => l.book === b).sort(compareLessons);
    assert.equal(ls.length, 3, b);
    assert.ok(!ls[0].locked && ls[0].SS.length > 0, 'الدرس الأول مفتوح بنصه');
    assert.deepEqual(ls.slice(1).map((l) => [l.locked, l.unit]), [[true, ls[0].unit + 1], [true, ls[0].unit + 2]]);
  });
});

test('الصفّان المقفلان باسم الوحدة فقط: بلا عنوان درس ولا نص ولا أسئلة ولا كلمات', () => {
  const locked = guest.filter((l) => l.locked);
  assert.ok(locked.length > 0);
  locked.forEach((l) => {
    assert.equal(l.t, l.label, l.id + ': العنوان هو اسم الوحدة (Unit 2)');
    assert.equal(l.a, '');
    assert.deepEqual([l.SS.length, l.Q.length, l.QB.length, l.K.length, Object.keys(l.W).length], [0, 0, 0, 0, 0], l.id);
    assert.equal(l.free, false);
  });
});

test('المسجّل: الدرس الأول من كل كتاب فقط، وبقية الدروس تُنزَّل بعد الاتصال', () => {
  assert.equal(user.length, BUNDLED.lessons.filter((l) => l.grade === 'g9').length);
  for (const g of ['g7', 'g8']) assert.equal(bundledLessonsFor(BUNDLED, 'user', g).length, 2, g);
  assert.ok(user.every((l) => !l.locked && l.SS.length > 0));
  assert.equal(booksOf(user).length, user.length, 'درس واحد لكل كتاب');
});

test('لا يُضمَّن كاملاً إلا الدرس المفتوح للزائر (حتى لا يُقرأ نص المسجّلين بفكّ الحزمة)', () => {
  assert.ok(BUNDLED.lessons.length > 0);
  BUNDLED.lessons.forEach((l) => assert.equal(l.free, true, l.id));
});

test('صف بلا دروس مضمّنة يعطي قائمة فارغة', () => {
  assert.deepEqual(bundledLessonsFor(BUNDLED, 'guest', 'g99'), []);
});
