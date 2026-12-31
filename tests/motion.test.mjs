import test from 'node:test';
import assert from 'node:assert/strict';
import { countMs, countValue, easeOut, shouldCelebrate } from '../src/lib/motion.js';

test('easeOut: يبدأ من 0 وينتهي عند 1 ويتزايد دون تجاوز', () => {
  assert.equal(easeOut(0), 0);
  assert.equal(easeOut(1), 1);
  assert.equal(easeOut(-3), 0);
  assert.equal(easeOut(9), 1);
  let prev = -1;
  for (let k = 0; k <= 1; k += 0.05) {
    const v = easeOut(k);
    assert.ok(v >= prev && v <= 1);
    prev = v;
  }
});

test('countValue: أعداد صحيحة من البداية إلى النهاية بلا تجاوز', () => {
  assert.equal(countValue(100, 160, 0), 100);
  assert.equal(countValue(100, 160, 1), 160);
  assert.equal(countValue(100, 160, 1.4), 160);
  for (let k = 0; k <= 1; k += 0.1) {
    const v = countValue(100, 160, k);
    assert.ok(Number.isInteger(v) && v >= 100 && v <= 160);
  }
  assert.ok(countValue(0, 100, 0.5) > 50); // سريع في البداية
});

test('countMs: بين 350 و900 ملّي ثانية ويكبر مع الفرق', () => {
  assert.equal(countMs(10, 11), 353);
  assert.equal(countMs(0, 100000), 900);
  assert.ok(countMs(0, 50) < countMs(0, 150));
});

test('shouldCelebrate: ارتقاء المستوى بنقاط هذا الجهاز فقط، وليس أول مرة', () => {
  assert.equal(shouldCelebrate(null, { lv: 3, mine: 10 }), false); // أول عرض
  assert.equal(shouldCelebrate({ lv: 2, mine: 100 }, { lv: 3, mine: 110 }), true); // كسب محلي
  assert.equal(shouldCelebrate({ lv: 2, mine: 100 }, { lv: 3, mine: 100 }), false); // دمج جهاز آخر
  assert.equal(shouldCelebrate({ lv: 2, mine: 100 }, { lv: 2, mine: 150 }), false); // نفس المستوى
  assert.equal(shouldCelebrate({ lv: 3, mine: 100 }, { lv: 2, mine: 100 }), false); // نزول بعد المسح
});
