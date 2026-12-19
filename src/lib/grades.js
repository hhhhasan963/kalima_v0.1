// قواعد العلامات (قابلة للتعديل): العلامة من 100.
// حدّ النجاح يختلف حسب الكلية: 50 في الآداب و60 في بقية الكليات.
export const DEFAULT_PASS = 60;
export const PASS_MARKS = { 'الآداب': 50 };

export const passMarkFor = (faculty) => PASS_MARKS[faculty] ?? DEFAULT_PASS;

// tone تُستعمل لتلوين الشارات والحلقات في CSS (.t-ex .t-vg .t-gd .t-ok .t-fail)
export function gradeOf(score, pass = DEFAULT_PASS) {
  if (score == null) return { label: '—', tone: 'na' };
  if (score >= 90) return { label: 'ممتاز', tone: 'ex' };
  if (score >= 80) return { label: 'جيد جداً', tone: 'vg' };
  if (score >= 70) return { label: 'جيد', tone: 'gd' };
  if (score >= pass) return { label: 'مقبول', tone: 'ok' };
  return { label: 'راسب', tone: 'fail' };
}

// المادة بآخر محاولة: { id, name, year, ...آخر محاولة, prev: المحاولات السابقة (الأحدث أولاً) }
export const current = (student) =>
  student.subjects.map((s) => {
    const last = s.attempts[s.attempts.length - 1];
    return { id: s.id, name: s.name, year: s.year, ...last, prev: s.attempts.slice(0, -1).reverse() };
  });

export const isPass = (c, pass) => c.score != null && c.score >= pass;

// معدل بسيط للمواد التي لها علامة رقمية. غير الناجح = راسب أو غائب أو محروم...
export function stats(courses, pass = DEFAULT_PASS) {
  const scored = courses.filter((c) => c.score != null);
  const passed = courses.filter((c) => isPass(c, pass)).length;
  return {
    avg: scored.length ? scored.reduce((s, c) => s + c.score, 0) / scored.length : null,
    count: courses.length,
    passed,
    failed: courses.length - passed,
  };
}

export const fmt = (n) => (Math.round(n * 10) / 10).toFixed(1);
