import test from 'node:test';
import assert from 'node:assert/strict';
import { addDaily, dayKey, rollStreak } from '../src/lib/streak.js';

const at = (s) => Date.parse(s);

test('اليوم يُحسب بتوقيت دمشق', () => {
  assert.equal(dayKey(at('2026-12-17T22:00:00Z')), '2026-12-18');
});

test('السلسلة تزيد مرة واحدة عند بلوغ الهدف فقط', () => {
  const now = at('2026-12-18T10:00:00Z');
  let S = { st: 2, d: '2026-12-17' };
  S = { ...S, ...addDaily(S, 20, now) };
  assert.equal(S.st, 2);
  S = { ...S, ...addDaily(S, 10, now) };
  assert.equal(S.st, 3);
  S = { ...S, ...addDaily(S, 50, now) };
  assert.equal(S.st, 3);
});

test('تفويت يوم يصفّر السلسلة', () => {
  assert.equal(rollStreak({ st: 5, d: '2026-12-15' }, at('2026-12-18T10:00:00Z')).st, 0);
});
