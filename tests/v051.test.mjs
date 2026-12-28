import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ACHS, bestStreak, isUnlocked, newAchievements } from '../src/lib/achievements.js';
import { OFFSETS, reminderPlan } from '../src/lib/reminderPlan.js';

// progressApi يستورد عميل Supabase (يحتاج Vite)، فنختبر الدمج بعد إزالة ذلك الاستيراد (كما في sync.test.mjs)
const src = fs
  .readFileSync(new URL('../src/lib/progressApi.js', import.meta.url), 'utf8')
  .replace("import { supabase } from './supabase.js';", '')
  .replace("'./streak.js'", `'${new URL('../src/lib/streak.js', import.meta.url)}'`);
const { mergeProgress } = await import('data:text/javascript,' + encodeURIComponent(src));

test('أطول سلسلة من سجل الأيام، أو الحالية إن كانت أكبر', () => {
  assert.equal(bestStreak({ days: ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-20'], st: 1 }), 3);
  assert.equal(bestStreak({ days: ['2026-12-10', '2026-12-12'], st: 0 }), 1);
  assert.equal(bestStreak({ days: [], st: 4 }), 4);
  assert.equal(bestStreak({}), 0);
});

test('الإنجاز المسجَّل لا يُسحب بعد انقطاع السلسلة', () => {
  const st3 = ACHS.find((a) => a.id === 'st3');
  const S = { st: 0, days: [], ach: { st3: '2026-12-01T00:00:00.000Z' } };
  assert.equal(st3.test(S, []), false);
  assert.equal(isUnlocked(st3, S, []), true);
});

test('newAchievements: الجديد فقط، وبلا تكرار', () => {
  const S = { xp: 120, st: 0, bp: {}, days: [] };
  const a = newAchievements(S, ['w'], new Date('2026-12-25T10:00:00Z'));
  assert.deepEqual(Object.keys(a).sort(), ['word1', 'xp100']);
  assert.equal(newAchievements({ ...S, ach: a }, ['w']), null);
});

test('دمج الإنجازات: اتحاد والتاريخ الأقدم', () => {
  const m = mergeProgress(
    { S: { ach: { xp100: '2026-12-20T00:00:00Z', word1: '2026-12-25T00:00:00Z' } }, saved: [] },
    { S: { ach: { xp100: '2026-12-10T00:00:00Z', st3: '2026-12-11T00:00:00Z' } }, saved: [] }
  );
  assert.deepEqual(m.S.ach, { xp100: '2026-12-10T00:00:00Z', st3: '2026-12-11T00:00:00Z', word1: '2026-12-25T00:00:00Z' });
});

test('خطة التذكير: أسبوع ثم تباعد، وتتخطى اليوم المنجز والفائت', () => {
  const now = new Date(2026, 11, 25, 12, 0, 0); // وقت محلي
  const full = reminderPlan({ time: '19:00', doneToday: false, now });
  assert.equal(full.length, OFFSETS.length);
  assert.deepEqual(full.map((r) => r.late), [false, false, false, false, false, false, false, true, true, true, true]);
  assert.equal(reminderPlan({ time: '19:00', doneToday: true, now }).length, OFFSETS.length - 1);
  assert.equal(reminderPlan({ time: '08:00', doneToday: false, now }).length, OFFSETS.length - 1); // 8 صباحاً اليوم فات
  assert.equal(reminderPlan({ time: 'xx', doneToday: false, now }).length, OFFSETS.length); // وقت تالف ← 19:00
  assert.equal(full[7].at.getDate(), new Date(2027, 0, 3).getDate()); // +9 أيام
});

import { composeNote, reportError, REASONS, NOTE_MAX } from '../src/lib/reports.js';

test('دمج معاني الكلمات: اتحاد والمحلي يغلب', () => {
  const m = mergeProgress({ S: { wm: { brave: 'شجاع (محلي)' } }, saved: [] }, { S: { wm: { brave: 'قديم', calm: 'هادئ' } }, saved: [] });
  assert.deepEqual(m.S.wm, { brave: 'شجاع (محلي)', calm: 'هادئ' });
});

test('البلاغ: تركيب الملاحظة ورسائل الخطأ', () => {
  assert.equal(composeNote(REASONS[0], ' مثال '), REASONS[0] + ' — مثال');
  assert.equal(composeNote('', ''), '');
  assert.equal(composeNote('', 'x'.repeat(500)).length, NOTE_MAX);
  assert.match(reportError({ message: 'limit' }), /الحد اليومي/);
  assert.match(reportError({ message: 'blocked_version' }), /حدّث التطبيق/);
  assert.match(reportError(new Error('net')), /تعذّر/);
});

import { meaningOf, missingMeanings } from '../src/lib/wordMeanings.js';

test('معاني الكلمات: ملء المفقود فقط، والمحفوظ يغلب', () => {
  const dict = { teacher: 'معلم', brave: 'شجاع' };
  const mean = (k) => dict[k] || '';
  assert.deepEqual(missingMeanings(['teacher', 'brave', 'zzz'], { brave: 'قديم' }, mean), { teacher: 'معلم' });
  assert.deepEqual(missingMeanings([], {}, mean), {});
  assert.equal(meaningOf('brave', { brave: 'قديم' }, mean), 'قديم');
  assert.equal(meaningOf('teacher', undefined, mean), 'معلم');
  assert.equal(meaningOf('zzz', {}, mean), '');
});
