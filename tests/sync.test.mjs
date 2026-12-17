import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// progressApi يستورد عميل Supabase (يحتاج Vite)، فنختبر الدمج بعد إزالة ذلك الاستيراد
const src = fs
  .readFileSync(new URL('../src/lib/progressApi.js', import.meta.url), 'utf8')
  .replace("import { supabase } from './supabase.js';", '')
  .replace("'./streak.js'", `'${new URL('../src/lib/streak.js', import.meta.url)}'`);
const { mergeProgress } = await import('data:text/javascript,' + encodeURIComponent(src));

test('الكلمة المحذوفة لا ترجع من الجهاز الآخر', () => {
  const m = mergeProgress({ S: { wd: { cat: 20 } }, saved: [] }, { S: { wa: { cat: 10 } }, saved: ['cat', 'dog'] });
  assert.deepEqual(m.saved, ['dog']);
});

test('مسح التقدّم الأحدث يفوز', () => {
  const m = mergeProgress({ S: { rs: 50, xp: 0 }, saved: [] }, { S: { xp: 900 }, saved: ['cat'] });
  assert.equal(m.S.xp, 0);
  assert.deepEqual(m.saved, []);
});

test('تغيير الإعداد المحلي الأحدث يبقى', () => {
  const m = mergeProgress({ S: { theme: 'dark', pa: 2 }, saved: [] }, { S: { theme: 'light', pa: 1 }, saved: [] });
  assert.equal(m.S.theme, 'dark');
});
