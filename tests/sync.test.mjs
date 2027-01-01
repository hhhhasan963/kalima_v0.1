import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// progressApi يستورد عميل Supabase (يحتاج Vite)، فنختبر الدمج بعد إزالة ذلك الاستيراد
const src = fs
  .readFileSync(new URL('../src/lib/progressApi.js', import.meta.url), 'utf8')
  .replace("import { supabase } from './supabase.js';", '')
  .replace("'./streak.js'", `'${new URL('../src/lib/streak.js', import.meta.url)}'`);
const { mergeProgress, adoptGuest, trackXp, sanitizeRemote } = await import('data:text/javascript,' + encodeURIComponent(src));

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

// ===== زائر يدخل حساباً موجوداً =====
const SERVER = { S: { xp: 1500, st: 12, d: '2026-12-20', bp: { 'g9-sb-1': 90 } }, saved: ['school', 'class'] };
const FRESH_ACCOUNT = { S: { xp: 0, st: 0, d: '', mute: false }, saved: [] }; // نسخة الحساب المحلية على جهاز جديد

test('زائر مسح تقدّمه ثم دخل حساباً موجوداً: لا يُمسح الحساب', () => {
  const adopted = adoptGuest(FRESH_ACCOUNT, { xp: 0, rs: Date.now() }, [], 'T');
  const m = mergeProgress(adopted, SERVER); // ما يحدث عند أول مزامنة
  assert.equal(m.S.xp, 1500);
  assert.deepEqual([...m.saved].sort(), ['class', 'school']);
  assert.equal(m.S.bp['g9-sb-1'], 90);
});

test('نقاط الزائر تُضاف إلى نقاط الحساب (لا الأكبر)، وتكرار الدمج لا يضاعفها', () => {
  const adopted = adoptGuest(FRESH_ACCOUNT, { xp: 40 }, ['cat'], 'T');
  const m = mergeProgress(adopted, SERVER);
  assert.equal(m.S.xp, 1540);
  assert.ok(m.saved.includes('cat'));
  assert.equal(mergeProgress(m, SERVER).S.xp, 1540);
});

test('مسح سابق للحساب نفسه (rs) لا يُلغي تقدّم الزائر الجديد عند دمجه', () => {
  const m = adoptGuest({ S: { xp: 0, rs: 50 }, saved: [] }, { xp: 30, rs: 10 }, ['cat'], 'T');
  assert.equal(m.S.rs, 50);
  assert.equal(m.S.xp, 30);
  assert.deepEqual(m.saved, ['cat']);
});

// ===== نقاط جهازين =====
const withXp = (base, xp, dev) => ({ ...base, ...trackXp(base, { xp }, dev) });
const wrap = (S) => ({ S, saved: [] });

test('جهازان بدآ من 500: +100 و+50 دون اتصال → 650 بأي ترتيب وعند تكرار الدمج', () => {
  const base = { xp: 500 };
  const A = withXp(base, 600, 'A');
  const B = withXp(base, 550, 'B');
  const ab = mergeProgress(wrap(A), wrap(B)).S;
  const ba = mergeProgress(wrap(B), wrap(A)).S;
  assert.equal(ab.xp, 650);
  assert.equal(ba.xp, 650);
  assert.equal(mergeProgress(wrap(ab), wrap(B)).S.xp, 650);
  assert.equal(mergeProgress(wrap(ab), wrap(ab)).S.xp, 650);
});

test('trackXp: الجهاز نفسه يراكم، والتصفير أو عدم الزيادة لا يُسجَّل', () => {
  let S = { xp: 500 };
  S = withXp(S, 600, 'A');
  S = withXp(S, 630, 'A');
  assert.deepEqual([S.xb, S.xd, S.xp], [500, { A: 130 }, 630]);
  const same = trackXp(S, { xp: S.xp, theme: 'dark' }, 'A');
  assert.equal(same.xd, undefined);
});

test('خادم بحالة قديمة (بلا عدّادات) يُدمج مع جهاز محدَّث دون خسارة', () => {
  const upgraded = withXp({ xp: 500 }, 600, 'A'); // xb=500, xd={A:100}
  assert.equal(mergeProgress(wrap(upgraded), wrap({ xp: 500 })).S.xp, 600);
  assert.equal(mergeProgress(wrap(upgraded), wrap({ xp: 520 })).S.xp, 620); // الخادم أحدث قليلاً
});

test('sanitizeRemote ينظّف عدّادات النقاط الغريبة ويحسب المجموع، ويترك الحالة القديمة', () => {
  const row = { state: { xp: 9999, xb: 'abc', xd: { A: 'x', B: -5, C: 1e12, ['k'.repeat(30)]: 5, D: 7 } }, saved: [] };
  const { S } = sanitizeRemote(row);
  assert.deepEqual(S.xd, { C: 1e7, D: 7 });
  assert.equal(S.xb, 0);
  assert.equal(S.xp, 1e7 + 7);
  const legacy = sanitizeRemote({ state: { xp: 123 }, saved: [] }).S;
  assert.equal(legacy.xp, 123);
  assert.equal(legacy.xd, undefined);
});

test('جهاز قديم (يكتب xp فقط) بجانب جهاز محدَّث: نقاطه لا تضيع', () => {
  const upgraded = withXp({ xp: 500 }, 600, 'A'); // xb=500, xd={A:100}
  const oldClient = { ...upgraded, xp: 610 }; // نسخة قديمة كسبت 10 ورفعت xp فقط
  const B = withXp({ xp: 500 }, 550, 'B');
  assert.equal(mergeProgress(wrap(oldClient), wrap(B)).S.xp, 660);
});

test('رقم الهاتف لا يشارك اسم «wa» (أوقات حفظ الكلمات)', async () => {
  const { readFileSync } = await import('node:fs');
  const card = readFileSync(new URL('../src/components/InfoCard.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(card, /S\.wa\b|wa:/);
  const m = mergeProgress({ S: { wa: { son: 5 }, phone: '+963944123456', pa: 2 }, saved: ['son'] }, { S: { wa: { book: 3 } }, saved: ['book'] });
  assert.deepEqual(m.S.wa, { son: 5, book: 3 });
  assert.equal(m.S.phone, '+963944123456');
});
